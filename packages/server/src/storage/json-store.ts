import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ModelRoutingPolicy,
  ProjectRecord,
  RosterEmployee,
  StudioFunStats,
  StudioSettings,
  StudioTask,
  TimelineEntry,
} from '@studio/shared';
import {
  createDefaultFunStats,
  createDefaultRoster,
  mergeFunStats,
  redactText,
  sanitizeRecord,
} from '@studio/shared';

export interface PersistedStudioData {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  roster: RosterEmployee[];
  tasks: StudioTask[];
  settings: StudioSettings;
  modelRouting: ModelRoutingPolicy;
  timeline: TimelineEntry[];
  funStats: StudioFunStats;
  recoveryWarnings: string[];
}

const HISTORY_COMPACT_MAX_BYTES = 2 * 1024 * 1024;
const HISTORY_KEEP_LINES = 800;

export class JsonStore {
  private readonly dataDir: string;
  private appendCount = 0;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  getDataDir(): string {
    return this.dataDir;
  }

  private renameAtomicWithRetry(tmp: string, target: string): void {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        fs.renameSync(tmp, target);
        return;
      } catch (err) {
        lastErr = err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          break;
        }
        if (attempt < 3) {
          const delayMs = 20 * (attempt + 1);
          try {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
          } catch {
            // ignore if SharedArrayBuffer is unavailable
          }
        }
      }
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup failure
    }
    throw lastErr;
  }

  private compactHistoryIfNeeded(): void {
    const target = this.filePath('history.jsonl');
    let tmp = '';
    try {
      if (!fs.existsSync(target)) return;
      const stat = fs.statSync(target);
      if (stat.size <= HISTORY_COMPACT_MAX_BYTES) return;
      const raw = fs.readFileSync(target, 'utf8').trim();
      if (!raw) return;
      const lines = raw.split('\n').slice(-HISTORY_KEEP_LINES);
      tmp = `${target}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmp, `${lines.join('\n')}\n`, 'utf8');
      this.renameAtomicWithRetry(tmp, target);
    } catch {
      if (tmp) {
        try {
          fs.unlinkSync(tmp);
        } catch {
          // ignore
        }
      }
      // non-fatal compaction guard
    }
  }

  private filePath(name: string): string {
    return path.join(this.dataDir, name);
  }

  private readJson<T>(name: string, fallback: T, warnings?: string[]): T {
    const target = this.filePath(name);
    if (!fs.existsSync(target)) return fallback;
    try {
      const raw = fs.readFileSync(target, 'utf8');
      if (!raw.trim()) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      const ext = path.extname(name) || '.json';
      const stem = path.basename(name, ext);
      const corruptName = `${stem}.corrupt-${Date.now()}${ext}`;
      const corruptPath = this.filePath(corruptName);
      try {
        fs.renameSync(target, corruptPath);
      } catch {
        try {
          fs.copyFileSync(target, corruptPath);
        } catch {
          // best-effort preserve corrupt file
        }
      }

      const bakPath = `${target}.bak`;
      if (fs.existsSync(bakPath)) {
        try {
          const bakRaw = fs.readFileSync(bakPath, 'utf8');
          if (bakRaw.trim()) {
            const restored = JSON.parse(bakRaw) as T;
            warnings?.push(
              `检测到 ${name} 损坏，已备份原文件至 ${corruptName} 并从 ${name}.bak 自动恢复。`,
            );
            return restored;
          }
        } catch {
          // .bak also unreadable; fall back to default
        }
      }

      warnings?.push(
        `检测到 ${name} 损坏，已保留原文件至 ${corruptName} 并临时回退默认配置。`,
      );
      return fallback;
    }
  }

  private writeJsonAtomic(name: string, value: unknown): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const target = this.filePath(name);
    if (fs.existsSync(target)) {
      const bakPath = `${target}.bak`;
      const bakTmp = `${bakPath}.${process.pid}.${Date.now()}.tmp`;
      try {
        const prev = fs.readFileSync(target, 'utf8');
        if (prev.trim()) {
          JSON.parse(prev);
          fs.writeFileSync(bakTmp, prev, 'utf8');
          this.renameAtomicWithRetry(bakTmp, bakPath);
        }
      } catch {
        try {
          fs.unlinkSync(bakTmp);
        } catch {
          // ignore backup failure — never block primary save
        }
      }
    }
    const tmp = `${target}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sanitizeRecord(value), null, 2), 'utf8');
    this.renameAtomicWithRetry(tmp, target);
  }

  loadAll(defaultSettings: StudioSettings, defaultRouting: ModelRoutingPolicy): PersistedStudioData {
    const recoveryWarnings: string[] = [];
    const projectsRaw = this.readJson<Partial<{ projects: ProjectRecord[]; activeProjectId: string | null }>>(
      'projects.json',
      { projects: [], activeProjectId: null },
      recoveryWarnings,
    );
    const projectsState = {
      projects: Array.isArray(projectsRaw?.projects) ? projectsRaw.projects : [],
      activeProjectId: typeof projectsRaw?.activeProjectId === 'string' ? projectsRaw.activeProjectId : null,
    };
    const rosterRaw = this.readJson<unknown>('roster.json', createDefaultRoster(), recoveryWarnings);
    const roster = Array.isArray(rosterRaw) ? (rosterRaw as RosterEmployee[]) : createDefaultRoster();
    const tasksRaw = this.readJson<unknown>('tasks.json', [], recoveryWarnings);
    const tasks = Array.isArray(tasksRaw) ? (tasksRaw as StudioTask[]) : [];
    const settingsRaw = this.readJson<unknown>('settings.json', {}, recoveryWarnings);
    const settings = {
      ...defaultSettings,
      ...(settingsRaw && typeof settingsRaw === 'object' && !Array.isArray(settingsRaw)
        ? (settingsRaw as Partial<StudioSettings>)
        : {}),
    };
    const routingRaw = this.readJson<unknown>('model-routing.json', {}, recoveryWarnings);
    const routingPartial =
      routingRaw && typeof routingRaw === 'object' && !Array.isArray(routingRaw)
        ? (routingRaw as Partial<ModelRoutingPolicy>)
        : {};
    const modelRouting: ModelRoutingPolicy = {
      ...defaultRouting,
      ...routingPartial,
      tiers: {
        ...defaultRouting.tiers,
        ...(routingPartial.tiers && typeof routingPartial.tiers === 'object' ? routingPartial.tiers : {}),
      },
      escalationPolicy: {
        ...defaultRouting.escalationPolicy,
        ...(routingPartial.escalationPolicy && typeof routingPartial.escalationPolicy === 'object'
          ? routingPartial.escalationPolicy
          : {}),
      },
    };
    const timeline = this.readHistory(400);
    this.compactHistoryIfNeeded();
    const funStatsRaw = this.readJson<unknown>('fun-stats.json', {}, recoveryWarnings);
    const funStats = mergeFunStats(createDefaultFunStats(), funStatsRaw);

    const defaultRoster = createDefaultRoster();
    const defaultById = new Map(defaultRoster.map((d) => [d.id, d]));
    const legacyNames = new Set([
      '小岚 (Lan)',
      '墨白 (Mobai)',
      '阿码 (A-Ma)',
      '可乐 (Kele)',
      '知夏 (Zhixia)',
      '挑刺君 (Tiaoci)',
      '守门喵 (Gatekeeper)',
      '桃子 (Taozi)',
      '书签 (Bookmark)',
      '扳手 (Wrench)',
    ]);

    // Ensure roster resets runtime agent bindings and upgrades pre-Artificial-Analysis rosters cleanly
    const cleanRoster: RosterEmployee[] = roster.map((emp) => {
      const def = defaultById.get(emp.id);
      const isLegacyDefault = legacyNames.has(emp.name);
      const needsCapabilityUpgrade = !emp.capabilityBasis && Boolean(def?.capabilityBasis);
      const shouldResetIdentity = isLegacyDefault || needsCapabilityUpgrade;
      return {
        ...emp,
        name: shouldResetIdentity && def ? def.name : emp.name,
        roleTitle: shouldResetIdentity && def ? def.roleTitle : emp.roleTitle,
        rankBadge: shouldResetIdentity && def ? def.rankBadge : (emp.rankBadge ?? def?.rankBadge),
        reportsTo: shouldResetIdentity && def ? def.reportsTo : (emp.reportsTo ?? def?.reportsTo),
        capabilityBasis: emp.capabilityBasis ?? def?.capabilityBasis,
        responsibilities: shouldResetIdentity && def ? def.responsibilities : emp.responsibilities,
        personalityTag: shouldResetIdentity && def ? def.personalityTag : emp.personalityTag,
        appearance: {
          ...emp.appearance,
          crosspetId: shouldResetIdentity && def ? def.appearance.crosspetId : (emp.appearance?.crosspetId ?? def?.appearance.crosspetId ?? 'doubao'),
        },
        boundAgentId: null,
      };
    });

    // Append newly introduced default permanent employees (e.g. Hunyuan) without altering existing staff
    const existingRosterIds = new Set(cleanRoster.map((emp) => emp.id));
    for (const def of defaultRoster) {
      if (def.isPermanent && !existingRosterIds.has(def.id)) {
        cleanRoster.push({ ...def, boundAgentId: null });
        existingRosterIds.add(def.id);
      }
    }

    const liveProjects = projectsState.projects.filter((p) => !p.isDemo);
    const validActiveProjectId =
      projectsState.activeProjectId && liveProjects.some((p) => p.id === projectsState.activeProjectId)
        ? projectsState.activeProjectId
        : (liveProjects.find((p) => !p.archived)?.id ?? null);

    return {
      projects: liveProjects,
      activeProjectId: validActiveProjectId,
      roster: cleanRoster.length > 0 ? cleanRoster : createDefaultRoster(),
      tasks,
      settings,
      modelRouting,
      timeline: timeline.filter((t) => !t.isDemo),
      funStats,
      recoveryWarnings,
    };
  }

  saveProjects(projects: ProjectRecord[], activeProjectId: string | null): void {
    this.writeJsonAtomic('projects.json', {
      projects: projects.filter((p) => !p.isDemo),
      activeProjectId,
    });
  }

  saveRoster(roster: RosterEmployee[]): void {
    this.writeJsonAtomic('roster.json', roster);
  }

  saveTasks(tasks: StudioTask[]): void {
    this.writeJsonAtomic('tasks.json', tasks);
  }

  saveSettings(settings: StudioSettings): void {
    this.writeJsonAtomic('settings.json', settings);
  }

  saveModelRouting(routing: ModelRoutingPolicy): void {
    this.writeJsonAtomic('model-routing.json', routing);
  }

  saveFunStats(funStats: StudioFunStats): void {
    this.writeJsonAtomic('fun-stats.json', mergeFunStats(createDefaultFunStats(), funStats));
  }

  appendHistory(entry: TimelineEntry): void {
    if (entry.isDemo) return;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const target = this.filePath('history.jsonl');
    const safeEntry = sanitizeRecord({
      ...entry,
      summary: redactText(entry.summary, 400),
    });
    fs.appendFileSync(target, `${JSON.stringify(safeEntry)}\n`, 'utf8');
    this.appendCount += 1;
    if (this.appendCount % 200 === 0) {
      this.compactHistoryIfNeeded();
    }
  }

  readHistory(limit = 400): TimelineEntry[] {
    const target = this.filePath('history.jsonl');
    try {
      if (!fs.existsSync(target)) return [];
      const raw = fs.readFileSync(target, 'utf8').trim();
      if (!raw) return [];
      const lines = raw.split('\n').slice(-limit);
      const out: TimelineEntry[] = [];
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line) as TimelineEntry;
          if (!parsed.isDemo) out.push(parsed);
        } catch {
          // ignore malformed line
        }
      }
      return out;
    } catch {
      return [];
    }
  }
}
