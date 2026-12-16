import fs from 'node:fs';
import path from 'node:path';
import type {
  ModelRoutingPolicy,
  ProjectRecord,
  RosterEmployee,
  StudioSettings,
  StudioTask,
  TimelineEntry,
} from '@studio/shared';
import { createDefaultRoster, redactText, sanitizeRecord } from '@studio/shared';

export interface PersistedStudioData {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  roster: RosterEmployee[];
  tasks: StudioTask[];
  settings: StudioSettings;
  modelRouting: ModelRoutingPolicy;
  timeline: TimelineEntry[];
}

export class JsonStore {
  private readonly dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  private filePath(name: string): string {
    return path.join(this.dataDir, name);
  }

  private readJson<T>(name: string, fallback: T): T {
    const target = this.filePath(name);
    try {
      if (!fs.existsSync(target)) return fallback;
      const raw = fs.readFileSync(target, 'utf8');
      if (!raw.trim()) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJsonAtomic(name: string, value: unknown): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const target = this.filePath(name);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sanitizeRecord(value), null, 2), 'utf8');
    fs.renameSync(tmp, target);
  }

  loadAll(defaultSettings: StudioSettings, defaultRouting: ModelRoutingPolicy): PersistedStudioData {
    const projectsState = this.readJson<{ projects: ProjectRecord[]; activeProjectId: string | null }>(
      'projects.json',
      { projects: [], activeProjectId: null },
    );
    const roster = this.readJson<RosterEmployee[]>('roster.json', createDefaultRoster());
    const tasks = this.readJson<StudioTask[]>('tasks.json', []);
    const settings = {
      ...defaultSettings,
      ...this.readJson<Partial<StudioSettings>>('settings.json', {}),
    };
    const modelRouting = {
      ...defaultRouting,
      ...this.readJson<Partial<ModelRoutingPolicy>>('model-routing.json', {}),
    };
    const timeline = this.readHistory(400);

    const defaultById = new Map(createDefaultRoster().map((d) => [d.id, d]));

    // Ensure roster resets runtime agent bindings and backfills missing CrossPet IDs on upgrade
    const cleanRoster = roster.map((emp) => {
      const def = defaultById.get(emp.id);
      return {
        ...emp,
        appearance: {
          ...emp.appearance,
          crosspetId: emp.appearance?.crosspetId ?? def?.appearance.crosspetId ?? 'doubao',
        },
        boundAgentId: null,
      };
    });

    return {
      projects: projectsState.projects.filter((p) => !p.isDemo),
      activeProjectId: projectsState.activeProjectId,
      roster: cleanRoster.length > 0 ? cleanRoster : createDefaultRoster(),
      tasks,
      settings,
      modelRouting,
      timeline: timeline.filter((t) => !t.isDemo),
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

  appendHistory(entry: TimelineEntry): void {
    if (entry.isDemo) return;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const target = this.filePath('history.jsonl');
    const safeEntry = sanitizeRecord({
      ...entry,
      summary: redactText(entry.summary, 400),
    });
    fs.appendFileSync(target, `${JSON.stringify(safeEntry)}\n`, 'utf8');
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
