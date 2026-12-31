export type DepartmentId =
  | 'boss_office'
  | 'hq'
  | 'architecture'
  | 'engineering'
  | 'research'
  | 'qa'
  | 'security_review'
  | 'design'
  | 'docs'
  | 'devops'
  | 'meeting_room'
  | 'lounge';

export type JobRole =
  | 'general_manager'
  | 'architect'
  | 'developer'
  | 'researcher'
  | 'qa_engineer'
  | 'reviewer'
  | 'designer'
  | 'writer'
  | 'devops';

export type AgentWorkState =
  | 'idle'
  | 'assigned'
  | 'planning'
  | 'reading'
  | 'coding'
  | 'researching'
  | 'running_command'
  | 'testing'
  | 'waiting'
  | 'awaiting_approval'
  | 'error'
  | 'submitting'
  | 'completed'
  | 'offline'
  | 'processing'
  | 'unknown';

export type ReasoningTier = 'Low' | 'Medium' | 'High' | 'Extra High' | '未知';
export type ModelTierKey = 'high' | 'balanced' | 'fast';

export type CrossPetCharacterId =
  | 'gemini'
  | 'gemini-magician'
  | 'gemini-antigravity'
  | 'gemini-navigator'
  | 'gemini-winter'
  | 'claude'
  | 'claude-saint'
  | 'claude-antlers'
  | 'deepseek'
  | 'deepseek-hoodie'
  | 'deepseek-knit'
  | 'deepseek-pajamas'
  | 'deepseek-winter'
  | 'deepseek-gift'
  | 'gpt'
  | 'gpt-astra'
  | 'gpt-onesie'
  | 'gpt-miracle'
  | 'kimi'
  | 'kimi-street'
  | 'grok'
  | 'glm'
  | 'doubao'
  | 'qwen'
  | 'qwen-office'
  | 'minimax'
  | 'hunyuan';

export interface AvatarAppearance {
  crosspetId?: CrossPetCharacterId;
  hairStyle: 'bob' | 'spiky' | 'bun' | 'ponytail' | 'parted' | 'curly';
  hairColor: string;
  skinTone: string;
  outfitColor: string;
  accentColor: string;
  accessory:
    | 'suit_tie'
    | 'glasses_blueprint'
    | 'hoodie_headphones'
    | 'tablet_book'
    | 'magnifier'
    | 'checklist'
    | 'beret_brush'
    | 'satchel_glasses'
    | 'toolkit_visor'
    | 'none';
}

export interface RosterEmployee {
  id: string;
  employeeCode: string;
  name: string;
  department: DepartmentId;
  role: JobRole;
  roleTitle: string;
  rankBadge?: string;
  reportsTo?: string;
  capabilityBasis?: string;
  responsibilities: string;
  personalityTag: string;
  appearance: AvatarAppearance;
  isPermanent: boolean;
  boundAgentId: string | null;
  completedTasksCount: number;
  /** Entertainment-only RPG stats computed from real task completions */
  xp: number;
  level: number;
}

export interface TokenUsage {
  available: boolean;
  inputTokens: number | null;
  cacheReadTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latestContextTokens?: number | null;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  summary: string;
  status: 'running' | 'done' | 'error';
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface StepChecklistProgress {
  completed: number;
  total: number;
  currentTitle?: string;
}

export interface AgentInstance {
  id: string;
  /** Conversation ID or subagent conversation ID */
  conversationId: string;
  rootConversationId: string;
  parentId: string | null;
  childIds: string[];
  projectId: string | null;
  rosterEmployeeId: string | null;
  displayName: string;
  roleTitle: string;
  department: DepartmentId;
  modelRaw: string | null;
  modelDisplay: string;
  reasoningTier: ReasoningTier;
  workState: AgentWorkState;
  stateLabel: string;
  waitingReason: string | null;
  currentTaskSummary: string | null;
  stepProgress: StepChecklistProgress | null;
  tokenUsage: TokenUsage;
  recentTools: ToolCallRecord[];
  modifiedFiles: string[];
  lastError: string | null;
  lastDeliverableSummary: string | null;
  recentWorkLogs: string[];
  startedAt: string;
  updatedAt: string;
  runtimeMs: number;
  isLive: boolean;
  isDemo: boolean;
  source: 'transcript' | 'hook' | 'conversation_api' | 'demo';
}

export interface ProjectRecord {
  id: string;
  name: string;
  workspacePath: string | null;
  description: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';
export type StudioTaskStatus =
  | 'queued'
  | 'blocked'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface StudioTask {
  id: string;
  projectId: string;
  title: string;
  prompt: string;
  priority: TaskPriority;
  complexity: 'simple' | 'medium' | 'complex';
  highRisk: boolean;
  dependencies: string[];
  assignedDepartment: DepartmentId;
  assignedAgentId: string | null;
  conversationId: string | null;
  recommendedTier: ModelTierKey;
  recommendedModelAlias: string;
  routingReason: string;
  retryCount: number;
  escalated: boolean;
  fileOwners: string[];
  conflictWarnings: string[];
  status: StudioTaskStatus;
  resultSummary: string | null;
  errorSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEntry {
  id: string;
  timestamp: string;
  type: StudioEventType;
  projectId: string | null;
  agentId: string | null;
  agentName: string;
  department: DepartmentId | null;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  isDemo: boolean;
}

export interface ApprovalAlert {
  id: string;
  agentId: string;
  agentName: string;
  conversationId: string;
  projectId: string | null;
  questionSummary: string;
  createdAt: string;
  resolved: boolean;
  note: string;
}

export interface AchievementRecord {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  icon: string;
  disclaimer: string;
}

export type OfficeTheme = 'warm_oak' | 'mint_studio' | 'sunset_loft';
export type DayNightMode = 'auto' | 'morning' | 'day' | 'sunset' | 'night';
export type WeatherMode = 'clear' | 'rain' | 'snow' | 'sakura';

export type AvatarStyle = 'crosspet' | 'chibi_vector';
export type BackdropStyle = 'illustrated' | 'procedural';
export type SceneMode = 'isometric' | 'dollhouse';
export type StudioLanguage = 'zh' | 'en';
export type FestivalId =
  | 'newyear'
  | 'spring'
  | 'lantern'
  | 'dragonboat'
  | 'midautumn'
  | 'national'
  | 'halloween'
  | 'christmas';
export type FestivalMode = 'auto' | 'off' | FestivalId;

export interface StudioSettings {
  maxConcurrency: number;
  maxVisibleAgents: number;
  language?: StudioLanguage;
  avatarStyle: AvatarStyle;
  backdropStyle?: BackdropStyle;
  sceneMode?: SceneMode;
  officeTheme: OfficeTheme;
  dayNightMode: DayNightMode;
  weather: WeatherMode;
  festivalMode?: FestivalMode;
  lowPerformanceMode: boolean;
  reducedMotion: boolean;
  muted: boolean;
  showDecorProps: boolean;
  showPet: boolean;
  loungeStickerDir?: string;
}

export interface ModelTierConfig {
  label: string;
  modelAlias: string;
  preferredModelNames: string[];
  suitableFor: string[];
}

export interface ModelRoutingPolicy {
  version: number;
  tiers: Record<ModelTierKey, ModelTierConfig>;
  escalationPolicy: {
    retryThreshold: number;
    escalateOnHighRisk: boolean;
    allowSimpleSingleAgent: boolean;
  };
}

export interface CapabilityStatus {
  available: boolean;
  reason: string;
}

export interface StudioCapabilities {
  transcriptWatcher: CapabilityStatus;
  hookIngest: CapabilityStatus;
  conversationApi: CapabilityStatus;
  taskDispatch: CapabilityStatus;
  taskCancel: CapabilityStatus;
  approvalAction: CapabilityStatus;
  gitInspection: CapabilityStatus;
  mcpApp: CapabilityStatus;
}

export interface ProjectMonitorMetrics {
  projectId: string | null;
  runningTasksCount: number;
  activeAgentsCount: number;
  waitingTasksCount: number;
  completedTasksCount: number;
  failedTasksCount: number;
  attentionRequiredCount: number;
  modelUsageCounts: Record<string, number>;
  totalInputTokens: number | null;
  totalCacheReadTokens: number | null;
  totalOutputTokens: number | null;
  tokenAccountingNote: string;
}

export type StudioSouvenirId =
  | 'pet'
  | 'pet_carrier'
  | 'pet_feeder'
  | 'move'
  | 'dance'
  | 'bonk'
  | 'whip'
  | 'coax'
  | 'party'
  | 'cheer'
  | 'nap'
  | 'rally';

export type LoungeStatKind = 'catch' | 'bonk' | 'whip' | 'coax' | 'rally';

export interface LoungeFunStats {
  caughtCount: number;
  bonkCount: number;
  whipCount: number;
  coaxCount: number;
  rallyCount: number;
}

export interface StudioFunStats {
  souvenirs: StudioSouvenirId[];
  lounge: LoungeFunStats;
}

export interface StudioSnapshot {
  mode: 'live' | 'demo';
  isDemo: boolean;
  generatedAt: string;
  activeProjectId: string | null;
  projects: ProjectRecord[];
  roster: RosterEmployee[];
  agents: AgentInstance[];
  tasks: StudioTask[];
  approvals: ApprovalAlert[];
  timeline: TimelineEntry[];
  achievements: AchievementRecord[];
  metrics: ProjectMonitorMetrics;
  settings: StudioSettings;
  modelRouting: ModelRoutingPolicy;
  capabilities: StudioCapabilities;
  celebrationTrigger: number;
  funStats?: StudioFunStats;
  dataDir?: string;
}

export type StudioEventType =
  | 'session.created'
  | 'agent.spawned'
  | 'agent.started'
  | 'task.assigned'
  | 'tool.started'
  | 'tool.completed'
  | 'file.modified'
  | 'agent.waiting'
  | 'approval.requested'
  | 'approval.resolved'
  | 'task.failed'
  | 'task.recovered'
  | 'task.completed'
  | 'agent.cancelled'
  | 'agent.exited'
  | 'session.resumed'
  | 'usage.updated'
  | 'state.unknown';

export interface StudioEvent {
  id: string;
  dedupeKey: string;
  type: StudioEventType;
  timestamp: string;
  source: 'transcript' | 'hook' | 'conversation_api' | 'demo';
  isDemo: boolean;
  conversationId: string;
  rootConversationId?: string;
  parentConversationId?: string | null;
  workspacePath?: string | null;
  projectId?: string | null;
  roleHint?: string | null;
  typeNameHint?: string | null;
  modelRaw?: string | null;
  taskSummary?: string | null;
  toolName?: string | null;
  toolCallId?: string | null;
  toolArgsSummary?: string | null;
  toolError?: string | null;
  modifiedFiles?: string[];
  waitingReason?: string | null;
  stepProgress?: StepChecklistProgress | null;
  tokenUsage?: Partial<TokenUsage>;
  deliverableSummary?: string | null;
  isRunning?: boolean;
  isHistoricalReplay?: boolean;
  stepIndex?: number;
}
