import crypto from 'node:crypto';
import path from 'node:path';
import type {
  AgentInstance,
  AgentWorkState,
  ApprovalAlert,
  DepartmentId,
  JobRole,
  LoungeStatKind,
  ModelRoutingPolicy,
  ProjectMonitorMetrics,
  ProjectRecord,
  RosterEmployee,
  StudioCapabilities,
  StudioEvent,
  StudioFunStats,
  StudioSettings,
  StudioSnapshot,
  StudioSouvenirId,
  StudioTask,
  TimelineEntry,
} from '@studio/shared';
import {
  DEFAULT_MODEL_ROUTING_POLICY,
  VALID_DEPARTMENT_IDS,
  WORK_STATE_LABELS,
  applyFunStatAction,
  calculateLevelFromXp,
  computeAchievements,
  createDefaultFunStats,
  createDefaultRoster,
  inferDepartmentFromContext,
  mapToolToWorkState,
  mergeFunStats,
  parseModelInfo,
  recommendModelForTask,
  redactText,
  sanitizeAppearancePatch,
  sanitizeRecord,
} from '@studio/shared';
import type { JsonStore } from '../storage/json-store.js';

interface EngineStateContainer {
  activeProjectId: string | null;
  projects: ProjectRecord[];
  roster: RosterEmployee[];
  agents: Map<string, AgentInstance>;
  tasks: StudioTask[];
  approvals: ApprovalAlert[];
  timeline: TimelineEntry[];
  celebrationTrigger: number;
  seenUsageSteps: Map<string, Set<string>>;
  reportedFileConflicts: Set<string>;
  funStats: StudioFunStats;
}

const ROLE_TO_PREF_DEPT: Record<JobRole, DepartmentId> = {
  general_manager: 'hq',
  architect: 'architecture',
  developer: 'engineering',
  researcher: 'research',
  qa_engineer: 'qa',
  reviewer: 'security_review',
  designer: 'design',
  writer: 'docs',
  devops: 'devops',
};

export class StudioEngine {
  private readonly store: JsonStore;
  private readonly historyLimit: number;
  private settings: StudioSettings;
  private modelRouting: ModelRoutingPolicy;
  private capabilities: StudioCapabilities;

  private readonly live: EngineStateContainer;
  private demo: EngineStateContainer;
  private mode: 'live' | 'demo' = 'live';
  private readonly listeners = new Set<(snapshot: StudioSnapshot) => void>();
  private readonly seenHistoryIds = new Set<string>();
  private readonly recentToolEventWindow = new Map<string, number>();
  private notifyTimer: NodeJS.Timeout | null = null;

  constructor(opts: {
    store: JsonStore;
    defaultSettings: StudioSettings;
    defaultRouting: ModelRoutingPolicy;
    capabilities: StudioCapabilities;
    historyLimit?: number;
  }) {
    this.store = opts.store;
    this.historyLimit = opts.historyLimit ?? 400;
    this.capabilities = opts.capabilities;

    const loaded = this.store.loadAll(opts.defaultSettings, opts.defaultRouting);
    this.settings = loaded.settings;
    this.modelRouting = loaded.modelRouting;
    for (const entry of loaded.timeline) {
      this.seenHistoryIds.add(entry.id);
    }

    this.live = {
      activeProjectId: loaded.activeProjectId,
      projects: loaded.projects,
      roster: loaded.roster,
      agents: new Map(),
      tasks: loaded.tasks,
      approvals: [],
      timeline: loaded.timeline,
      celebrationTrigger: 0,
      seenUsageSteps: new Map(),
      reportedFileConflicts: new Set(),
      funStats: loaded.funStats,
    };

    if (this.live.projects.length === 0) {
      const now = new Date().toISOString();
      const defaultProj: ProjectRecord = {
        id: 'proj-default',
        name: '默认工作室空间 (Antigravity)',
        workspacePath: null,
        description: '自动汇集未指定工作区目录的 Antigravity 会话与任务',
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      this.live.projects.push(defaultProj);
      this.live.activeProjectId = defaultProj.id;
      this.store.saveProjects(this.live.projects, this.live.activeProjectId);
    }

    for (const warning of loaded.recoveryWarnings ?? []) {
      console.warn(`[ai-agent-studio] ${warning}`);
      const warnEntry: TimelineEntry = {
        id: `warn-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        timestamp: new Date().toISOString(),
        type: 'state.unknown',
        projectId: this.live.activeProjectId,
        agentId: null,
        agentName: 'Studio Storage',
        department: null,
        summary: warning,
        severity: 'warning',
        isDemo: false,
      };
      this.live.timeline.push(warnEntry);
      this.seenHistoryIds.add(warnEntry.id);
    }

    this.demo = this.createEmptyDemoContainer();
  }

  private createEmptyDemoContainer(): EngineStateContainer {
    const now = new Date().toISOString();
    return {
      activeProjectId: 'demo-proj-1',
      projects: [
        {
          id: 'demo-proj-1',
          name: '【演示项目】Cozy Weather Mini-App',
          workspacePath: 'D:\\Demo\\cozy-weather-app',
          description: '仅用于本地动画与布局预览的演示项目，与真实数据完全隔离',
          archived: false,
          createdAt: now,
          updatedAt: now,
          isDemo: true,
        },
      ],
      roster: this.live.roster.map((r) => ({
        ...r,
        appearance: { ...r.appearance },
        boundAgentId: null,
      })),
      agents: new Map(),
      tasks: [],
      approvals: [],
      timeline: [],
      celebrationTrigger: 0,
      seenUsageSteps: new Map(),
      reportedFileConflicts: new Set(),
      funStats: createDefaultFunStats(),
    };
  }

  subscribe(listener: (snapshot: StudioSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private scheduleNotify(): void {
    if (this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      const snap = this.getSnapshot(this.mode);
      for (const fn of this.listeners) {
        try {
          fn(snap);
        } catch {
          // ignore subscriber errors
        }
      }
    }, 60);
  }

  dispose(): void {
    if (this.notifyTimer) {
      clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    this.listeners.clear();
  }

  flushNotifyNow(): void {
    if (this.notifyTimer) {
      clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    const snap = this.getSnapshot(this.mode);
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // ignore
      }
    }
  }

  setMode(mode: 'live' | 'demo'): StudioSnapshot {
    this.mode = mode;
    if (mode === 'demo' && this.demo.timeline.length === 0) {
      this.demo = this.createEmptyDemoContainer();
    }
    this.flushNotifyNow();
    return this.getSnapshot(this.mode);
  }

  getMode(): 'live' | 'demo' {
    return this.mode;
  }

  resetDemo(): void {
    this.demo = this.createEmptyDemoContainer();
    if (this.mode === 'demo') this.scheduleNotify();
  }

  updateCapabilities(patch: Partial<StudioCapabilities>): void {
    this.capabilities = { ...this.capabilities, ...patch };
    this.scheduleNotify();
  }

  getCapabilities(): StudioCapabilities {
    return this.capabilities;
  }

  getSettings(): StudioSettings {
    return this.settings;
  }

  updateFunStats(
    patch: { earnSouvenir?: StudioSouvenirId; recordLounge?: LoungeStatKind; merge?: unknown },
    requestedMode?: 'live' | 'demo',
  ): StudioFunStats {
    const mode = requestedMode ?? this.mode;
    const container = mode === 'demo' ? this.demo : this.live;
    let next = container.funStats;
    if (patch.merge !== undefined) {
      next = mergeFunStats(next, patch.merge);
    }
    if (patch.earnSouvenir || patch.recordLounge) {
      next = applyFunStatAction(next, {
        earnSouvenir: patch.earnSouvenir,
        recordLounge: patch.recordLounge,
      });
    }
    container.funStats = next;
    if (container === this.live) {
      this.store.saveFunStats(container.funStats);
    }
    this.scheduleNotify();
    return container.funStats;
  }

  updateSettings(patch: Partial<StudioSettings>): StudioSettings {
    const allowed: Partial<StudioSettings> = {};
    if (typeof patch.maxConcurrency === 'number' && Number.isFinite(patch.maxConcurrency)) {
      allowed.maxConcurrency = Math.max(1, Math.min(16, Math.round(patch.maxConcurrency)));
    }
    if (typeof patch.maxVisibleAgents === 'number' && Number.isFinite(patch.maxVisibleAgents)) {
      allowed.maxVisibleAgents = Math.max(4, Math.min(40, Math.round(patch.maxVisibleAgents)));
    }
    if (patch.language === 'zh' || patch.language === 'en') {
      allowed.language = patch.language;
    }
    if (patch.avatarStyle === 'crosspet' || patch.avatarStyle === 'chibi_vector') {
      allowed.avatarStyle = patch.avatarStyle;
    }
    if (patch.backdropStyle === 'illustrated' || patch.backdropStyle === 'procedural') {
      allowed.backdropStyle = patch.backdropStyle;
    }
    if (patch.sceneMode === 'isometric' || patch.sceneMode === 'dollhouse') {
      allowed.sceneMode = patch.sceneMode;
    }
    if (patch.officeTheme === 'warm_oak' || patch.officeTheme === 'mint_studio' || patch.officeTheme === 'sunset_loft') {
      allowed.officeTheme = patch.officeTheme;
    }
    if (
      patch.dayNightMode === 'auto' ||
      patch.dayNightMode === 'morning' ||
      patch.dayNightMode === 'day' ||
      patch.dayNightMode === 'sunset' ||
      patch.dayNightMode === 'night'
    ) {
      allowed.dayNightMode = patch.dayNightMode;
    }
    if (
      patch.weather === 'clear' ||
      patch.weather === 'rain' ||
      patch.weather === 'snow' ||
      patch.weather === 'sakura'
    ) {
      allowed.weather = patch.weather;
    }
    if (
      patch.festivalMode === 'auto' ||
      patch.festivalMode === 'off' ||
      patch.festivalMode === 'newyear' ||
      patch.festivalMode === 'spring' ||
      patch.festivalMode === 'lantern' ||
      patch.festivalMode === 'dragonboat' ||
      patch.festivalMode === 'midautumn' ||
      patch.festivalMode === 'national' ||
      patch.festivalMode === 'halloween' ||
      patch.festivalMode === 'christmas'
    ) {
      allowed.festivalMode = patch.festivalMode;
    }
    if (typeof patch.lowPerformanceMode === 'boolean') allowed.lowPerformanceMode = patch.lowPerformanceMode;
    if (typeof patch.reducedMotion === 'boolean') allowed.reducedMotion = patch.reducedMotion;
    if (typeof patch.muted === 'boolean') allowed.muted = patch.muted;
    if (typeof patch.showDecorProps === 'boolean') allowed.showDecorProps = patch.showDecorProps;
    if (typeof patch.showPet === 'boolean') allowed.showPet = patch.showPet;
    if (typeof patch.loungeStickerDir === 'string') allowed.loungeStickerDir = patch.loungeStickerDir.trim();

    this.settings = { ...this.settings, ...allowed };
    this.store.saveSettings(this.settings);
    this.scheduleNotify();
    return this.settings;
  }

  getModelRouting(): ModelRoutingPolicy {
    return this.modelRouting;
  }

  updateModelRouting(policy: Partial<ModelRoutingPolicy>): ModelRoutingPolicy {
    const base = this.modelRouting ?? DEFAULT_MODEL_ROUTING_POLICY;
    const mergedTiers = { ...base.tiers };
    if (policy?.tiers && typeof policy.tiers === 'object') {
      for (const tierKey of ['high', 'balanced', 'fast'] as const) {
        const incoming = policy.tiers[tierKey];
        if (!incoming || typeof incoming !== 'object') continue;
        const curr = mergedTiers[tierKey] ?? DEFAULT_MODEL_ROUTING_POLICY.tiers[tierKey];
        mergedTiers[tierKey] = {
          label: typeof incoming.label === 'string' && incoming.label.trim() ? incoming.label.trim() : curr.label,
          modelAlias:
            typeof incoming.modelAlias === 'string' && incoming.modelAlias.trim()
              ? incoming.modelAlias.trim()
              : curr.modelAlias,
          preferredModelNames: Array.isArray(incoming.preferredModelNames)
            ? incoming.preferredModelNames.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            : curr.preferredModelNames,
          suitableFor: Array.isArray(incoming.suitableFor)
            ? incoming.suitableFor.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            : curr.suitableFor,
        };
      }
    }
    const incomingEsc = policy?.escalationPolicy;
    this.modelRouting = {
      version: typeof policy?.version === 'number' && Number.isFinite(policy.version) ? policy.version : base.version,
      tiers: mergedTiers,
      escalationPolicy: {
        retryThreshold:
          typeof incomingEsc?.retryThreshold === 'number' && Number.isFinite(incomingEsc.retryThreshold)
            ? Math.max(1, Math.round(incomingEsc.retryThreshold))
            : base.escalationPolicy.retryThreshold,
        escalateOnHighRisk:
          typeof incomingEsc?.escalateOnHighRisk === 'boolean'
            ? incomingEsc.escalateOnHighRisk
            : base.escalationPolicy.escalateOnHighRisk,
        allowSimpleSingleAgent:
          typeof incomingEsc?.allowSimpleSingleAgent === 'boolean'
            ? incomingEsc.allowSimpleSingleAgent
            : base.escalationPolicy.allowSimpleSingleAgent,
      },
    };
    this.store.saveModelRouting(this.modelRouting);
    this.scheduleNotify();
    return this.modelRouting;
  }

  getProjectById(projectId: string, mode: 'live' | 'demo' = 'live'): ProjectRecord | undefined {
    const container = mode === 'demo' ? this.demo : this.live;
    return container.projects.find((p) => p.id === projectId);
  }

  ensureProjectForWorkspace(workspacePath: string | null | undefined, container: EngineStateContainer): string {
    if (!workspacePath) {
      return container.activeProjectId ?? container.projects[0]?.id ?? 'proj-default';
    }
    const normalized = path.normalize(workspacePath).toLowerCase();
    const existing = container.projects.find(
      (p) => p.workspacePath && path.normalize(p.workspacePath).toLowerCase() === normalized,
    );
    if (existing) return existing.id;

    const now = new Date().toISOString();
    const baseName = path.basename(workspacePath) || workspacePath;
    const newProj: ProjectRecord = {
      id: `proj-${crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 8)}`,
      name: redactText(baseName, 80),
      workspacePath,
      description: `自动发现的 Antigravity 工作区：${redactText(workspacePath, 200)}`,
      archived: false,
      createdAt: now,
      updatedAt: now,
      isDemo: container === this.demo,
    };
    container.projects.push(newProj);
    if (container === this.live) {
      this.store.saveProjects(container.projects, container.activeProjectId);
    }
    return newProj.id;
  }

  createProject(input: { name: string; workspacePath?: string | null; description?: string }): ProjectRecord {
    const now = new Date().toISOString();
    const proj: ProjectRecord = {
      id: `proj-${crypto.randomUUID().slice(0, 8)}`,
      name: redactText(input.name, 80) || '未命名项目',
      workspacePath: input.workspacePath?.trim() || null,
      description: redactText(input.description ?? '', 200),
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    this.live.projects.push(proj);
    this.live.activeProjectId = proj.id;
    this.store.saveProjects(this.live.projects, this.live.activeProjectId);
    this.scheduleNotify();
    return proj;
  }

  switchProject(projectId: string | null): void {
    if (projectId === null || this.live.projects.some((p) => p.id === projectId)) {
      this.live.activeProjectId = projectId;
      this.store.saveProjects(this.live.projects, this.live.activeProjectId);
      this.scheduleNotify();
    }
  }

  archiveProject(projectId: string, archived = true): ProjectRecord | null {
    const proj = this.live.projects.find((p) => p.id === projectId);
    if (!proj) return null;
    proj.archived = archived;
    proj.updatedAt = new Date().toISOString();
    if (archived && this.live.activeProjectId === projectId) {
      const next = this.live.projects.find((p) => !p.archived);
      this.live.activeProjectId = next?.id ?? null;
    }
    this.store.saveProjects(this.live.projects, this.live.activeProjectId);
    this.scheduleNotify();
    return proj;
  }

  private patchRosterEmployee(
    emp: RosterEmployee,
    patch: Partial<Pick<RosterEmployee, 'name' | 'department' | 'roleTitle' | 'personalityTag' | 'responsibilities' | 'appearance'>>,
  ): void {
    if (patch.name !== undefined) emp.name = redactText(patch.name, 40) || emp.name;
    if (patch.department !== undefined && VALID_DEPARTMENT_IDS.has(patch.department)) {
      emp.department = patch.department;
    }
    if (patch.roleTitle !== undefined) emp.roleTitle = redactText(patch.roleTitle, 40) || emp.roleTitle;
    if (patch.personalityTag !== undefined) emp.personalityTag = redactText(patch.personalityTag, 60);
    if (patch.responsibilities !== undefined) emp.responsibilities = redactText(patch.responsibilities, 140);
    if (patch.appearance !== undefined) {
      const safeAppearance = sanitizeAppearancePatch(patch.appearance);
      if (Object.keys(safeAppearance).length > 0) {
        emp.appearance = { ...emp.appearance, ...safeAppearance };
      }
    }
  }

  customizeRosterEmployee(
    id: string,
    patch: Partial<Pick<RosterEmployee, 'name' | 'department' | 'roleTitle' | 'personalityTag' | 'responsibilities' | 'appearance'>>,
  ): RosterEmployee | null {
    const emp = this.live.roster.find((r) => r.id === id);
    if (!emp) return null;
    this.patchRosterEmployee(emp, patch);
    // Sync bound agent display name if active
    if (emp.boundAgentId) {
      const agent = this.live.agents.get(emp.boundAgentId);
      if (agent) {
        agent.displayName = emp.name;
      }
    }
    // Mirror customization into in-memory demo roster so outfit switches apply immediately in Demo Mode too
    const demoEmp = this.demo.roster.find((r) => r.id === id);
    if (demoEmp) {
      this.patchRosterEmployee(demoEmp, patch);
      if (demoEmp.boundAgentId) {
        const demoAgent = this.demo.agents.get(demoEmp.boundAgentId);
        if (demoAgent) {
          demoAgent.displayName = demoEmp.name;
        }
      }
    }
    this.store.saveRoster(this.live.roster);
    this.scheduleNotify();
    return emp;
  }

  createTask(input: {
    projectId?: string;
    title: string;
    prompt: string;
    priority?: StudioTask['priority'];
    complexity?: StudioTask['complexity'];
    highRisk?: boolean;
    dependencies?: string[];
    assignedDepartment?: DepartmentId;
  }): StudioTask {
    const projectId = input.projectId ?? this.live.activeProjectId ?? this.live.projects[0]?.id ?? 'proj-default';
    const deps = (input.dependencies ?? []).filter((d) => this.live.tasks.some((t) => t.id === d));
    const dept: DepartmentId =
      input.assignedDepartment && VALID_DEPARTMENT_IDS.has(input.assignedDepartment)
        ? input.assignedDepartment
        : 'hq';
    const rec = recommendModelForTask(
      {
        complexity: input.complexity ?? 'medium',
        highRisk: Boolean(input.highRisk),
        assignedDepartment: dept,
        retryCount: 0,
        priority: input.priority ?? 'normal',
      },
      this.modelRouting,
    );

    const hasIncompleteDeps = deps.some((id) => {
      const dep = this.live.tasks.find((t) => t.id === id);
      return dep && dep.status !== 'completed';
    });

    const now = new Date().toISOString();
    const task: StudioTask = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      projectId,
      title: redactText(input.title, 100),
      prompt: redactText(input.prompt, 2000),
      priority: input.priority ?? 'normal',
      complexity: input.complexity ?? 'medium',
      highRisk: Boolean(input.highRisk),
      dependencies: deps,
      assignedDepartment: dept,
      assignedAgentId: null,
      conversationId: null,
      recommendedTier: rec.tier,
      recommendedModelAlias: rec.modelAlias,
      routingReason: rec.reason,
      retryCount: 0,
      escalated: rec.escalated,
      fileOwners: [],
      conflictWarnings: [],
      status: hasIncompleteDeps ? 'blocked' : 'queued',
      resultSummary: null,
      errorSummary: null,
      createdAt: now,
      updatedAt: now,
    };
    this.live.tasks.unshift(task);
    this.store.saveTasks(this.live.tasks);
    this.scheduleNotify();
    return task;
  }

  updateTask(id: string, patch: Partial<Pick<StudioTask, 'priority' | 'status' | 'conversationId' | 'assignedAgentId' | 'resultSummary' | 'errorSummary'>>): StudioTask | null {
    const task = this.live.tasks.find((t) => t.id === id);
    if (!task) return null;
    if (patch.priority !== undefined) task.priority = patch.priority;
    if (patch.status !== undefined) task.status = patch.status;
    if (patch.conversationId !== undefined) task.conversationId = patch.conversationId;
    if (patch.assignedAgentId !== undefined) task.assignedAgentId = patch.assignedAgentId;
    if (patch.resultSummary !== undefined) {
      task.resultSummary = patch.resultSummary === null ? null : redactText(patch.resultSummary, 500);
    }
    if (patch.errorSummary !== undefined) {
      task.errorSummary = patch.errorSummary === null ? null : redactText(patch.errorSummary, 500);
    }
    task.updatedAt = new Date().toISOString();
    this.recomputeBlockedTasks(this.live);
    this.store.saveTasks(this.live.tasks);
    this.scheduleNotify();
    return task;
  }

  deleteTask(id: string): boolean {
    const idx = this.live.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.live.tasks.splice(idx, 1);
    for (const t of this.live.tasks) {
      t.dependencies = t.dependencies.filter((d) => d !== id);
    }
    this.recomputeBlockedTasks(this.live);
    this.store.saveTasks(this.live.tasks);
    this.scheduleNotify();
    return true;
  }

  private recomputeBlockedTasks(container: EngineStateContainer): void {
    for (const task of container.tasks) {
      if (task.status === 'blocked' || task.status === 'queued') {
        const blocked = task.dependencies.some((depId) => {
          const dep = container.tasks.find((d) => d.id === depId);
          return dep && dep.status !== 'completed';
        });
        task.status = blocked ? 'blocked' : 'queued';
      }
    }
  }

  /**
   * Central event reducer. Routes demo events strictly to `demo` container and live events to `live`.
   */
  applyEvent(event: StudioEvent): void {
    const container = event.isDemo ? this.demo : this.live;
    const isLiveContainer = container === this.live;

    const parentProjectId = event.parentConversationId
      ? (container.agents.get(event.parentConversationId)?.projectId ?? null)
      : null;
    const projectId =
      event.projectId ??
      (event.workspacePath ? this.ensureProjectForWorkspace(event.workspacePath, container) : null) ??
      parentProjectId ??
      container.activeProjectId;

    let agent = container.agents.get(event.conversationId);
    if (!agent) {
      agent = this.createAgentInstance(event, projectId, container);
      container.agents.set(event.conversationId, agent);
    }

    if (projectId && !agent.projectId) {
      agent.projectId = projectId;
    }

    // Link parent-child relationships cleanly
    if (event.parentConversationId && event.parentConversationId !== agent.conversationId) {
      agent.parentId = event.parentConversationId;
      const parent = container.agents.get(event.parentConversationId);
      if (parent && !parent.childIds.includes(agent.conversationId)) {
        parent.childIds.push(agent.conversationId);
      }
    }

    // Update model info if provided
    if (event.modelRaw) {
      agent.modelRaw = event.modelRaw;
      const parsed = parseModelInfo(event.modelRaw);
      agent.modelDisplay = parsed.modelDisplay;
      agent.reasoningTier = parsed.reasoningTier;
    }

    // Update real cumulative token accounting (never fake, deduped per step!)
    if (event.tokenUsage) {
      const incomingIn =
        typeof event.tokenUsage.inputTokens === 'number' && Number.isFinite(event.tokenUsage.inputTokens)
          ? event.tokenUsage.inputTokens
          : null;
      const incomingCache =
        typeof event.tokenUsage.cacheReadTokens === 'number' && Number.isFinite(event.tokenUsage.cacheReadTokens)
          ? event.tokenUsage.cacheReadTokens
          : null;
      const incomingOut =
        typeof event.tokenUsage.outputTokens === 'number' && Number.isFinite(event.tokenUsage.outputTokens)
          ? event.tokenUsage.outputTokens
          : null;

      if (incomingIn !== null || incomingCache !== null || incomingOut !== null) {
        const usageKey =
          event.stepIndex !== undefined ? `step:${event.stepIndex}` : event.dedupeKey || event.id;
        let seenSet = container.seenUsageSteps.get(agent.id);
        if (!seenSet) {
          seenSet = new Set<string>();
          container.seenUsageSteps.set(agent.id, seenSet);
        }
        if (!seenSet.has(usageKey)) {
          seenSet.add(usageKey);
          if (seenSet.size > 4000) {
            const oldest = seenSet.values().next().value;
            if (oldest) seenSet.delete(oldest);
          }
          const nextIn =
            incomingIn !== null ? (agent.tokenUsage.inputTokens ?? 0) + incomingIn : agent.tokenUsage.inputTokens;
          const nextCache =
            incomingCache !== null
              ? (agent.tokenUsage.cacheReadTokens ?? 0) + incomingCache
              : agent.tokenUsage.cacheReadTokens;
          const nextOut =
            incomingOut !== null ? (agent.tokenUsage.outputTokens ?? 0) + incomingOut : agent.tokenUsage.outputTokens;
          const latestContext =
            incomingIn !== null || incomingCache !== null
              ? (incomingIn ?? 0) + (incomingCache ?? 0)
              : (agent.tokenUsage.latestContextTokens ?? null);
          const total = (nextIn ?? 0) + (nextOut ?? 0);
          agent.tokenUsage = {
            available: true,
            inputTokens: nextIn ?? null,
            cacheReadTokens: nextCache ?? null,
            outputTokens: nextOut ?? null,
            totalTokens: total,
            latestContextTokens: latestContext,
          };
        }
      }
    }

    if (event.taskSummary && !agent.currentTaskSummary) {
      agent.currentTaskSummary = redactText(event.taskSummary, 160);
    }
    if (event.stepProgress) {
      agent.stepProgress = event.stepProgress;
    }

    agent.updatedAt = event.timestamp;
    agent.runtimeMs = Math.max(0, new Date(event.timestamp).getTime() - new Date(agent.startedAt).getTime());

    let timelineSeverity: TimelineEntry['severity'] = 'info';
    let timelineSummary = '';

    switch (event.type) {
      case 'session.created':
      case 'session.resumed':
      case 'agent.spawned':
      case 'agent.started': {
        agent.isLive = event.isRunning ?? true;
        if (event.roleHint?.trim()) {
          const cleanRole = redactText(event.roleHint.trim(), 60);
          agent.roleTitle = cleanRole;
          if (!agent.rosterEmployeeId && agent.displayName.startsWith('总指挥-')) {
            agent.displayName = cleanRole;
          }
        }
        const inferred = inferDepartmentFromContext({
          roleHint: event.roleHint ?? agent.roleTitle,
          typeNameHint: event.typeNameHint,
          isRoot: !agent.parentId,
        });
        if (!agent.rosterEmployeeId) {
          agent.department = inferred.department;
        }
        this.bindRosterIfUnbound(agent, inferred.role, container);
        agent.workState = event.taskSummary ? 'assigned' : 'planning';
        timelineSummary =
          event.type === 'agent.spawned'
            ? `启动子智能体 ${agent.displayName} (${agent.roleTitle})`
            : `${agent.displayName} ${event.type === 'session.resumed' ? '恢复工作会话' : '接收新会话任务'}`;
        break;
      }

      case 'task.assigned': {
        agent.isLive = event.isRunning ?? true;
        agent.currentTaskSummary = event.taskSummary ? redactText(event.taskSummary, 160) : agent.currentTaskSummary;
        agent.workState = 'assigned';
        agent.lastError = null;
        timelineSummary = `${agent.displayName} 接到任务：${agent.currentTaskSummary ?? '新任务'}`;
        break;
      }

      case 'tool.started': {
        const isHist = Boolean(event.isHistoricalReplay);
        agent.isLive = isHist ? false : (event.isRunning ?? true);
        const mapped = mapToolToWorkState(event.toolName, event.toolArgsSummary);
        agent.workState = mapped;
        if (event.toolName === 'invoke_subagent' || event.toolName === 'swarm') {
          agent.waitingReason = '正在创建/调度子智能体';
        } else if (mapped === 'awaiting_approval' && agent.isLive) {
          agent.waitingReason = '等待老板在 Antigravity 确认提问/授权';
          this.upsertApprovalAlert(agent, event.toolArgsSummary ?? '需要老板确认', event.timestamp, container);
          timelineSeverity = 'warning';
        } else {
          agent.waitingReason = null;
        }

        const inferred = inferDepartmentFromContext({
          roleHint: event.roleHint ?? agent.roleTitle,
          typeNameHint: event.typeNameHint,
          workState: mapped,
          toolName: event.toolName,
          filePath: event.modifiedFiles?.[0] ?? null,
          isRoot: !agent.parentId,
        });
        if (!agent.rosterEmployeeId && agent.isLive) {
          this.bindRosterIfUnbound(agent, inferred.role, container);
        }
        // Keep permanent employee's home department unless actively visiting QA/Meeting/Research
        if (!agent.rosterEmployeeId || mapped === 'testing' || mapped === 'researching' || mapped === 'planning') {
          agent.department = mapped === 'planning' && agent.childIds.length > 0 ? 'meeting_room' : inferred.department;
        }

        if (event.modifiedFiles && event.modifiedFiles.length > 0) {
          for (const f of event.modifiedFiles) {
            const clean = redactText(f, 220);
            if (clean && !agent.modifiedFiles.includes(clean)) {
              agent.modifiedFiles = [clean, ...agent.modifiedFiles].slice(0, 30);
            }
          }
          this.detectFileConflicts(agent, event.modifiedFiles, container, event.timestamp, isHist);
        }

        const toolKey = `${event.conversationId}:${event.toolName ?? 'unknown'}:${event.stepIndex ?? ''}`;
        const nowTs = Date.now();
        const prevToolTs = event.stepIndex !== undefined ? this.recentToolEventWindow.get(toolKey) : undefined;
        const isCrossSourceDuplicate = prevToolTs !== undefined && nowTs - prevToolTs < 3000;
        if (event.stepIndex !== undefined) {
          this.recentToolEventWindow.set(toolKey, nowTs);
          if (this.recentToolEventWindow.size > 500) {
            const oldestKey = this.recentToolEventWindow.keys().next().value;
            if (oldestKey) this.recentToolEventWindow.delete(oldestKey);
          }
        }

        if (!isCrossSourceDuplicate) {
          const tcId = event.toolCallId ?? `${event.stepIndex ?? nowTs}-${event.toolName ?? 'tool'}`;
          agent.recentTools = [
            {
              id: tcId,
              name: event.toolName ?? 'unknown_tool',
              summary: redactText(event.toolArgsSummary ?? '', 140),
              status: 'running' as const,
              startedAt: event.timestamp,
            },
            ...agent.recentTools.filter((t) => t.id !== tcId),
          ].slice(0, 12);

          this.pushWorkLog(agent, `调用 ${event.toolName ?? '工具'}: ${redactText(event.toolArgsSummary ?? '', 80)}`);
          timelineSummary = `${agent.displayName} ${WORK_STATE_LABELS[mapped]} (${event.toolName ?? '未知工具'})`;
        }
        break;
      }

      case 'tool.completed': {
        const target = agent.recentTools.find((t) => t.id === event.toolCallId) ?? agent.recentTools[0];
        if (target) {
          target.status = event.toolError ? 'error' : 'done';
          target.completedAt = event.timestamp;
          if (event.toolError) target.error = redactText(event.toolError, 240);
        }
        if (event.toolError) {
          agent.workState = 'error';
          agent.lastError = redactText(event.toolError, 300);
          timelineSeverity = 'error';
          timelineSummary = `${agent.displayName} 工具执行出错：${redactText(event.toolError, 80)}`;
        } else {
          this.resolveApprovalForAgent(agent.id, container);
          if (event.isRunning === false) {
            agent.workState = 'idle';
            agent.isLive = false;
          }
        }
        break;
      }

      case 'file.modified': {
        const files = event.modifiedFiles ?? [];
        for (const f of files) {
          const clean = redactText(f, 220);
          if (clean && !agent.modifiedFiles.includes(clean)) {
            agent.modifiedFiles = [clean, ...agent.modifiedFiles].slice(0, 30);
          }
        }
        this.detectFileConflicts(agent, files, container, event.timestamp, Boolean(event.isHistoricalReplay));
        if (files.length > 0) {
          this.pushWorkLog(agent, `修改文件: ${path.basename(files[0])}`);
          timelineSummary = `${agent.displayName} 修改了 ${files.map((f) => path.basename(f)).join(', ')}`;
        }
        break;
      }

      case 'agent.waiting': {
        const isInactiveWait = Boolean(event.isHistoricalReplay) || event.isRunning === false;
        if (isInactiveWait) {
          agent.isLive = false;
          agent.workState = 'idle';
          agent.waitingReason = null;
        } else {
          agent.workState = 'waiting';
          agent.waitingReason = redactText(event.waitingReason ?? '等待子任务或外部响应', 120);
        }
        timelineSummary = `${agent.displayName} ${isInactiveWait ? '会话已暂停/结束' : `等待中：${agent.waitingReason}`}`;
        break;
      }

      case 'approval.requested': {
        agent.workState = 'awaiting_approval';
        agent.waitingReason = redactText(event.waitingReason ?? '等待老板授权', 120);
        this.upsertApprovalAlert(agent, agent.waitingReason, event.timestamp, container);
        timelineSeverity = 'warning';
        timelineSummary = `${agent.displayName} 请求老板授权/确认：${agent.waitingReason}`;
        break;
      }

      case 'approval.resolved': {
        this.resolveApprovalForAgent(agent.id, container);
        agent.waitingReason = null;
        agent.workState = 'processing';
        timelineSummary = `${agent.displayName} 已收到处理结果，继续执行`;
        break;
      }

      case 'task.failed': {
        agent.workState = 'error';
        agent.isLive = false;
        agent.lastError = redactText(event.toolError ?? '任务执行失败', 300);
        timelineSeverity = 'error';
        timelineSummary = `${agent.displayName} 任务失败：${redactText(agent.lastError, 90)}`;
        break;
      }

      case 'task.recovered': {
        agent.workState = 'processing';
        agent.lastError = null;
        agent.isLive = true;
        timelineSummary = `${agent.displayName} 从异常中恢复并继续运行`;
        break;
      }

      case 'task.completed': {
        const wasAlreadyCompleted = agent.workState === 'completed';
        const isHistorical =
          Boolean(event.isHistoricalReplay) || Date.now() - new Date(event.timestamp).getTime() > 30_000;
        agent.workState = 'completed';
        agent.isLive = false;
        agent.waitingReason = null;
        agent.lastDeliverableSummary = event.deliverableSummary
          ? redactText(event.deliverableSummary, 240)
          : agent.lastDeliverableSummary;
        this.resolveApprovalForAgent(agent.id, container);
        if (!wasAlreadyCompleted && !isHistorical) {
          this.awardRealCompletion(agent, container);
          container.celebrationTrigger += 1;
        }
        // Historical completions replayed at boot (>30s old) immediately return staff to lounge
        if (agent.rosterEmployeeId && isHistorical) {
          const emp = container.roster.find((r) => r.id === agent.rosterEmployeeId);
          if (emp && emp.boundAgentId === agent.id) {
            emp.boundAgentId = null;
          }
          agent.rosterEmployeeId = null;
        }
        timelineSeverity = 'success';
        timelineSummary = `${agent.displayName} 完成任务交付`;
        break;
      }

      case 'agent.cancelled':
      case 'agent.exited': {
        agent.workState = 'offline';
        agent.isLive = false;
        agent.waitingReason = null;
        this.resolveApprovalForAgent(agent.id, container);
        // Unbind roster seat so permanent character returns to honest idle/unassigned
        if (agent.rosterEmployeeId) {
          const emp = container.roster.find((r) => r.id === agent.rosterEmployeeId);
          if (emp && emp.boundAgentId === agent.id) {
            emp.boundAgentId = null;
          }
          agent.rosterEmployeeId = null;
        }
        timelineSummary = `${agent.displayName} ${event.type === 'agent.cancelled' ? '已取消任务' : '已退出会话'}`;
        break;
      }

      case 'usage.updated': {
        // Already merged tokenUsage above
        break;
      }

      case 'state.unknown': {
        if (
          agent.workState !== 'awaiting_approval' &&
          agent.workState !== 'error' &&
          agent.workState !== 'completed' &&
          agent.workState !== 'offline'
        ) {
          agent.workState = event.isRunning ? 'processing' : 'unknown';
        }
        break;
      }
    }

    if (agent.isLive && !agent.rosterEmployeeId) {
      const inferred = inferDepartmentFromContext({
        roleHint: event.roleHint ?? agent.roleTitle,
        typeNameHint: event.typeNameHint,
        workState: agent.workState,
        toolName: event.toolName,
        filePath: event.modifiedFiles?.[0] ?? null,
        isRoot: !agent.parentId,
      });
      this.bindRosterIfUnbound(agent, inferred.role, container);
    }

    agent.stateLabel = WORK_STATE_LABELS[agent.workState];

    if (isLiveContainer && !event.isHistoricalReplay) {
      this.syncLinkedTasksForEvent(agent, event, container);
    }

    if (timelineSummary) {
      const entry: TimelineEntry = {
        id: `tl-${event.id}`,
        timestamp: event.timestamp,
        type: event.type,
        projectId: agent.projectId,
        agentId: agent.id,
        agentName: agent.displayName,
        department: agent.department,
        summary: timelineSummary,
        severity: timelineSeverity,
        isDemo: event.isDemo,
      };
      container.timeline.push(entry);
      if (container.timeline.length > this.historyLimit) {
        container.timeline.splice(0, container.timeline.length - this.historyLimit);
      }
      if (isLiveContainer && !event.isHistoricalReplay && !this.seenHistoryIds.has(entry.id)) {
        this.seenHistoryIds.add(entry.id);
        if (this.seenHistoryIds.size > 5000) {
          const first = this.seenHistoryIds.values().next().value;
          if (first) this.seenHistoryIds.delete(first);
        }
        this.store.appendHistory(entry);
      }
    }

    this.scheduleNotify();
  }

  private createAgentInstance(
    event: StudioEvent,
    projectId: string | null,
    container: EngineStateContainer,
  ): AgentInstance {
    const inferred = inferDepartmentFromContext({
      roleHint: event.roleHint,
      typeNameHint: event.typeNameHint,
      isRoot: !event.parentConversationId,
    });
    const parsedModel = parseModelInfo(event.modelRaw);
    const displayName =
      (event.roleHint?.trim() ? redactText(event.roleHint.trim(), 60) : '') ||
      (event.parentConversationId ? `协作专家-${event.conversationId.slice(0, 4)}` : `总指挥-${event.conversationId.slice(0, 4)}`);

    const agent: AgentInstance = {
      id: event.conversationId,
      conversationId: event.conversationId,
      rootConversationId: event.rootConversationId ?? event.conversationId,
      parentId: event.parentConversationId ?? null,
      childIds: [],
      projectId,
      rosterEmployeeId: null,
      displayName,
      roleTitle:
        (event.roleHint?.trim() ? redactText(event.roleHint.trim(), 60) : '') ||
        (event.parentConversationId ? 'Subagent 专员' : '主 Agent / 总指挥'),
      department: inferred.department,
      modelRaw: event.modelRaw ?? null,
      modelDisplay: parsedModel.modelDisplay,
      reasoningTier: parsedModel.reasoningTier,
      workState: event.isRunning ? 'processing' : 'idle',
      stateLabel: WORK_STATE_LABELS[event.isRunning ? 'processing' : 'idle'],
      waitingReason: null,
      currentTaskSummary: event.taskSummary ? redactText(event.taskSummary, 160) : null,
      stepProgress: null,
      tokenUsage: {
        available: false,
        inputTokens: null,
        cacheReadTokens: null,
        outputTokens: null,
        totalTokens: null,
        latestContextTokens: null,
      },
      recentTools: [],
      modifiedFiles: [],
      lastError: null,
      lastDeliverableSummary: null,
      recentWorkLogs: [],
      startedAt: event.timestamp,
      updatedAt: event.timestamp,
      runtimeMs: 0,
      isLive: Boolean(event.isRunning),
      isDemo: event.isDemo,
      source: event.source,
    };

    this.bindRosterIfUnbound(agent, inferred.role, container);
    return agent;
  }

  private bindRosterIfUnbound(agent: AgentInstance, preferredRole: JobRole, container: EngineStateContainer): void {
    if (agent.rosterEmployeeId) return;
    if (!agent.isLive && agent.workState !== 'assigned' && agent.workState !== 'planning') {
      // Do not occupy permanent roster seats with historical offline conversations
      return;
    }

    // Prefer unbound employee by exact existing displayName (e.g. multi-turn resume of "Gemini"), then role/dept, then any free seat
    const nameMatch = container.roster.find(
      (r) => !r.boundAgentId && r.name === agent.displayName,
    );
    const exactMatch =
      nameMatch ??
      container.roster.find(
        (r) => !r.boundAgentId && (r.role === preferredRole || r.department === ROLE_TO_PREF_DEPT[preferredRole]),
      );
    const anyFree = exactMatch ?? container.roster.find((r) => !r.boundAgentId);
    if (anyFree) {
      anyFree.boundAgentId = agent.id;
      agent.rosterEmployeeId = anyFree.id;
      if (!agent.parentId || agent.displayName.startsWith('总指挥-')) {
        agent.displayName = anyFree.name;
      }
      agent.department = anyFree.department;
    }
  }

  private pushWorkLog(agent: AgentInstance, line: string): void {
    agent.recentWorkLogs = [line, ...agent.recentWorkLogs].slice(0, 15);
  }

  private upsertApprovalAlert(
    agent: AgentInstance,
    questionSummary: string,
    createdAt: string,
    container: EngineStateContainer,
  ): void {
    const existing = container.approvals.find((a) => a.agentId === agent.id && !a.resolved);
    if (existing) {
      existing.questionSummary = redactText(questionSummary, 200);
      return;
    }
    container.approvals.unshift({
      id: `appr-${crypto.randomUUID().slice(0, 8)}`,
      agentId: agent.id,
      agentName: agent.displayName,
      conversationId: agent.conversationId,
      projectId: agent.projectId,
      questionSummary: redactText(questionSummary, 200),
      createdAt,
      resolved: false,
      note: '请在 Antigravity 原生授权弹窗中确认（工作室绝不绕过安全审批机制）。',
    });
    if (container.approvals.length > 50) container.approvals.length = 50;
  }

  private resolveApprovalForAgent(agentId: string, container: EngineStateContainer): void {
    for (const appr of container.approvals) {
      if (appr.agentId === agentId && !appr.resolved) {
        appr.resolved = true;
      }
    }
  }

  private syncLinkedTasksForEvent(
    agent: AgentInstance,
    event: StudioEvent,
    container: EngineStateContainer,
  ): void {
    let changed = false;
    const matchedTasks = container.tasks.filter((t) => t.conversationId === agent.conversationId);
    if (matchedTasks.length === 0) return;

    for (const task of matchedTasks) {
      if (
        event.type === 'approval.requested' ||
        (event.type === 'tool.started' && agent.workState === 'awaiting_approval')
      ) {
        if (task.status === 'running') {
          task.status = 'awaiting_approval';
          task.assignedAgentId = agent.id;
          task.updatedAt = event.timestamp;
          changed = true;
        }
      } else if (
        event.type === 'approval.resolved' ||
        event.type === 'task.recovered' ||
        (event.type === 'tool.started' && agent.workState !== 'awaiting_approval')
      ) {
        if (task.status === 'awaiting_approval') {
          task.status = 'running';
          task.assignedAgentId = agent.id;
          task.updatedAt = event.timestamp;
          changed = true;
        }
      } else if (event.type === 'task.completed') {
        if (task.status === 'running' || task.status === 'awaiting_approval') {
          task.status = 'completed';
          task.assignedAgentId = agent.id;
          task.resultSummary = agent.lastDeliverableSummary ?? '任务已完成';
          task.errorSummary = null;
          task.updatedAt = event.timestamp;
          changed = true;
        }
      } else if (event.type === 'task.failed') {
        if (task.status === 'running' || task.status === 'awaiting_approval') {
          task.status = 'failed';
          task.assignedAgentId = agent.id;
          task.errorSummary = agent.lastError ?? '任务执行失败';
          task.retryCount += 1;
          const rec = recommendModelForTask(
            {
              complexity: task.complexity,
              highRisk: task.highRisk,
              assignedDepartment: task.assignedDepartment,
              retryCount: task.retryCount,
              priority: task.priority,
            },
            this.modelRouting,
          );
          task.recommendedTier = rec.tier;
          task.recommendedModelAlias = rec.modelAlias;
          task.routingReason = rec.reason;
          task.escalated = rec.escalated;
          task.updatedAt = event.timestamp;
          changed = true;
        }
      } else if (event.type === 'agent.cancelled') {
        if (task.status === 'running' || task.status === 'awaiting_approval') {
          task.status = 'cancelled';
          task.updatedAt = event.timestamp;
          changed = true;
        }
      }
    }

    if (changed) {
      this.recomputeBlockedTasks(container);
      this.store.saveTasks(container.tasks);
    }
  }

  private detectFileConflicts(
    agent: AgentInstance,
    files: string[],
    container: EngineStateContainer,
    timestamp = new Date().toISOString(),
    isHistoricalReplay = false,
  ): void {
    if (files.length === 0) return;
    const normalizeKey = (p: string) => path.normalize(p).replace(/\\/g, '/').toLowerCase();
    let tasksChanged = false;

    for (const other of container.agents.values()) {
      if (other.id === agent.id || !other.isLive) continue;
      const otherNormSet = new Set(other.modifiedFiles.map(normalizeKey));
      for (const f of files) {
        const normKey = normalizeKey(f);
        if (!normKey || !otherNormSet.has(normKey)) continue;
        const msg = `并发文件冲突风险：${agent.displayName} 与 ${other.displayName} 同时修改 ${path.basename(f)}`;
        for (const task of container.tasks) {
          if (task.status === 'running' && !task.conflictWarnings.includes(msg)) {
            task.conflictWarnings.push(msg);
            tasksChanged = true;
          }
        }
        const pairKey = `${[agent.id, other.id].sort().join('|')}:${normKey}`;
        if (!container.reportedFileConflicts.has(pairKey)) {
          container.reportedFileConflicts.add(pairKey);
          if (container.reportedFileConflicts.size > 500) {
            const oldest = container.reportedFileConflicts.values().next().value;
            if (oldest) container.reportedFileConflicts.delete(oldest);
          }
          const entry: TimelineEntry = {
            id: `tl-conflict-${crypto.createHash('sha1').update(pairKey).digest('hex').slice(0, 10)}`,
            timestamp,
            type: 'file.modified',
            projectId: agent.projectId,
            agentId: agent.id,
            agentName: agent.displayName,
            department: agent.department,
            summary: msg,
            severity: 'warning',
            isDemo: agent.isDemo,
          };
          container.timeline.push(entry);
          if (container.timeline.length > this.historyLimit) {
            container.timeline.splice(0, container.timeline.length - this.historyLimit);
          }
          if (container === this.live && !isHistoricalReplay && !this.seenHistoryIds.has(entry.id)) {
            this.seenHistoryIds.add(entry.id);
            if (this.seenHistoryIds.size > 5000) {
              const first = this.seenHistoryIds.values().next().value;
              if (first) this.seenHistoryIds.delete(first);
            }
            this.store.appendHistory(entry);
          }
        }
      }
    }

    if (tasksChanged && container === this.live) {
      this.store.saveTasks(container.tasks);
    }
  }

  private awardRealCompletion(agent: AgentInstance, container: EngineStateContainer): void {
    if (!agent.rosterEmployeeId) return;
    const emp = container.roster.find((r) => r.id === agent.rosterEmployeeId);
    if (!emp) return;
    emp.completedTasksCount += 1;
    emp.xp += 35;
    emp.level = calculateLevelFromXp(emp.xp);
    if (container === this.live) {
      this.store.saveRoster(container.roster);
    }
  }

  /**
   * Authoritative status sync from ConversationService or transcript staleness sweep.
   */
  syncAgentLiveness(
    conversationId: string,
    opts: { isRunning: boolean; title?: string; summary?: string; updatedAt?: string },
  ): void {
    const agent = this.live.agents.get(conversationId);
    if (!agent) return;
    const prevBound = agent.rosterEmployeeId;
    const changed = agent.isLive !== opts.isRunning;
    agent.isLive = opts.isRunning;
    if (opts.title && !agent.currentTaskSummary) {
      agent.currentTaskSummary = redactText(opts.title, 120);
    } else if (opts.summary && !agent.currentTaskSummary) {
      agent.currentTaskSummary = redactText(opts.summary, 120);
    }
    if (opts.isRunning) {
      const existingMs = new Date(agent.updatedAt).getTime();
      const incomingMs = opts.updatedAt ? new Date(opts.updatedAt).getTime() : NaN;
      const nowMs = Date.now();
      const bestMs = Math.max(
        Number.isFinite(existingMs) ? existingMs : 0,
        Number.isFinite(incomingMs) ? incomingMs : 0,
        nowMs,
      );
      agent.updatedAt = new Date(bestMs).toISOString();
      if (!agent.rosterEmployeeId) {
        const inferred = inferDepartmentFromContext({
          roleHint: agent.roleTitle,
          isRoot: !agent.parentId,
        });
        this.bindRosterIfUnbound(agent, inferred.role, this.live);
      }
      if (agent.workState === 'idle' || agent.workState === 'completed') {
        agent.workState = 'processing';
        agent.stateLabel = WORK_STATE_LABELS.processing;
      }
    } else if (agent.workState !== 'completed' && agent.workState !== 'error') {
      agent.workState = 'idle';
      agent.stateLabel = WORK_STATE_LABELS.idle;
      agent.waitingReason = null;
      if (agent.rosterEmployeeId) {
        const emp = this.live.roster.find((r) => r.id === agent.rosterEmployeeId);
        if (emp && emp.boundAgentId === agent.id) {
          emp.boundAgentId = null;
        }
        agent.rosterEmployeeId = null;
      }
    }
    if (changed || prevBound !== agent.rosterEmployeeId) this.scheduleNotify();
  }

  sweepStaleAgents(staleWindowMs: number): void {
    const now = Date.now();
    let changed = false;
    for (const agent of this.live.agents.values()) {
      const age = now - new Date(agent.updatedAt).getTime();
      if (agent.isLive) {
        if (age > staleWindowMs && agent.workState !== 'awaiting_approval') {
          agent.isLive = false;
          agent.waitingReason = null;
          if (agent.workState !== 'completed' && agent.workState !== 'error' && agent.workState !== 'offline') {
            agent.workState = 'idle';
            agent.stateLabel = WORK_STATE_LABELS.idle;
          }
          if (agent.rosterEmployeeId) {
            const emp = this.live.roster.find((r) => r.id === agent.rosterEmployeeId);
            if (emp && emp.boundAgentId === agent.id) {
              emp.boundAgentId = null;
            }
            agent.rosterEmployeeId = null;
          }
          changed = true;
        }
      } else if (
        agent.workState !== 'completed' &&
        agent.workState !== 'error' &&
        agent.workState !== 'offline' &&
        agent.workState !== 'idle'
      ) {
        // Ensure non-live historical sessions never display an active/waiting workState
        agent.workState = 'idle';
        agent.stateLabel = WORK_STATE_LABELS.idle;
        agent.waitingReason = null;
        changed = true;
      } else if (agent.rosterEmployeeId && age > staleWindowMs) {
        // After recent completion celebration (~staleWindowMs), unbind seat so employee walks back to Break Lounge
        const emp = this.live.roster.find((r) => r.id === agent.rosterEmployeeId);
        if (emp && emp.boundAgentId === agent.id) {
          emp.boundAgentId = null;
        }
        agent.rosterEmployeeId = null;
        changed = true;
      }
    }
    if (changed) this.scheduleNotify();
  }

  getSnapshot(requestedMode?: 'live' | 'demo'): StudioSnapshot {
    const mode = requestedMode ?? this.mode;
    const container = mode === 'demo' ? this.demo : this.live;
    const allAgents = Array.from(container.agents.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    const activeProjectId = container.activeProjectId;
    const filteredAgents = activeProjectId
      ? allAgents.filter((a) => !a.projectId || a.projectId === activeProjectId || a.isLive)
      : allAgents;

    const metrics = this.computeMetrics(activeProjectId, filteredAgents, container.tasks, container.approvals);

    return {
      mode,
      isDemo: mode === 'demo',
      generatedAt: new Date().toISOString(),
      activeProjectId,
      projects: container.projects,
      roster: container.roster,
      agents: filteredAgents.slice(0, 50),
      tasks: container.tasks,
      approvals: container.approvals,
      timeline: container.timeline.slice(-120).reverse(),
      achievements: computeAchievements(container.roster, allAgents, container.projects.filter((p) => !p.archived).length),
      metrics,
      settings: this.settings,
      modelRouting: this.modelRouting,
      capabilities: this.capabilities,
      celebrationTrigger: container.celebrationTrigger,
      funStats: container.funStats,
      dataDir: this.store.getDataDir(),
    };
  }

  private computeMetrics(
    projectId: string | null,
    agents: AgentInstance[],
    tasks: StudioTask[],
    approvals: ApprovalAlert[],
  ): ProjectMonitorMetrics {
    const scopedTasks = projectId ? tasks.filter((t) => t.projectId === projectId) : tasks;
    const modelUsageCounts: Record<string, number> = {};
    let totalIn: number | null = null;
    let totalCache: number | null = null;
    let totalOut: number | null = null;

    for (const a of agents) {
      if (a.modelRaw) {
        const key = `${a.modelDisplay} (${a.reasoningTier})`;
        modelUsageCounts[key] = (modelUsageCounts[key] ?? 0) + 1;
      }
      if (a.tokenUsage.available) {
        if (a.tokenUsage.inputTokens !== null) totalIn = (totalIn ?? 0) + a.tokenUsage.inputTokens;
        if (a.tokenUsage.cacheReadTokens !== null) totalCache = (totalCache ?? 0) + a.tokenUsage.cacheReadTokens;
        if (a.tokenUsage.outputTokens !== null) totalOut = (totalOut ?? 0) + a.tokenUsage.outputTokens;
      }
    }

    const activeAgentsCount = agents.filter((a) => a.isLive).length;
    const runningTasksCount =
      scopedTasks.filter((t) => t.status === 'running').length || activeAgentsCount;
    const waitingTasksCount =
      scopedTasks.filter((t) => t.status === 'queued' || t.status === 'blocked').length +
      agents.filter((a) => a.workState === 'waiting').length;
    const completedTasksCount =
      scopedTasks.filter((t) => t.status === 'completed').length +
      agents.filter((a) => a.workState === 'completed').length;
    const failedTasksCount =
      scopedTasks.filter((t) => t.status === 'failed').length +
      agents.filter((a) => a.workState === 'error').length;
    const scopedApprovals = projectId
      ? approvals.filter((a) => !a.projectId || a.projectId === projectId)
      : approvals;
    const attentionAgentIds = new Set<string>();
    for (const appr of scopedApprovals) {
      if (!appr.resolved) attentionAgentIds.add(appr.agentId);
    }
    for (const ag of agents) {
      if (ag.workState === 'awaiting_approval' || ag.workState === 'error') {
        attentionAgentIds.add(ag.id);
      }
    }
    const attentionRequiredCount = attentionAgentIds.size;

    return {
      projectId,
      runningTasksCount,
      activeAgentsCount,
      waitingTasksCount,
      completedTasksCount,
      failedTasksCount,
      attentionRequiredCount,
      modelUsageCounts,
      totalInputTokens: totalIn,
      totalCacheReadTokens: totalCache,
      totalOutputTokens: totalOut,
      tokenAccountingNote:
        totalIn === null && totalOut === null
          ? '当前会话未提供 Token 用量字段（未知/不可用）'
          : '统计自真实会话日志中可获取的 Token 字段',
    };
  }

  exportSanitizedData(): Record<string, unknown> {
    return sanitizeRecord({
      exportedAt: new Date().toISOString(),
      note: 'Sanitized export from AI Agent Studio (Live Mode only; private thinking stripped; secrets redacted).',
      projects: this.live.projects,
      roster: this.live.roster,
      tasks: this.live.tasks,
      agents: Array.from(this.live.agents.values()),
      timeline: this.live.timeline,
      settings: this.settings,
      modelRouting: this.modelRouting,
      funStats: this.live.funStats,
    });
  }
}
