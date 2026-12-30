import type {
  AvatarAppearance,
  CrossPetCharacterId,
  DepartmentId,
  JobRole,
  LoungeFunStats,
  LoungeStatKind,
  RosterEmployee,
  StudioFunStats,
  StudioSouvenirId,
} from './types.js';

export interface DepartmentMeta {
  id: DepartmentId;
  name: string;
  englishName: string;
  description: string;
  accentColor: string;
  floorColor: string;
  isWorkZone: boolean;
}

export const DEPARTMENTS: Record<DepartmentId, DepartmentMeta> = {
  boss_office: {
    id: 'boss_office',
    name: '老板办公室',
    englishName: 'Boss Office',
    description: '发布任务、审批决策、查看项目交付与工作室配置',
    accentColor: '#D97757',
    floorColor: '#F6E7D7',
    isWorkZone: false,
  },
  hq: {
    id: 'hq',
    name: '总指挥中心 HQ',
    englishName: 'Command HQ',
    description: '主 Agent 总控调度、任务拆解与多部门协调',
    accentColor: '#E07A5F',
    floorColor: '#F5E6CA',
    isWorkZone: true,
  },
  architecture: {
    id: 'architecture',
    name: '架构设计部',
    englishName: 'Architecture',
    description: '系统架构、技术选型、模块划分与方案白板推演',
    accentColor: '#4A7C9B',
    floorColor: '#E8F0F4',
    isWorkZone: true,
  },
  engineering: {
    id: 'engineering',
    name: '软件开发部',
    englishName: 'Engineering',
    description: '前后端实现、代码编写、重构与 Bug 修复',
    accentColor: '#5B8E7D',
    floorColor: '#E9F2EC',
    isWorkZone: true,
  },
  research: {
    id: 'research',
    name: '情报研究部',
    englishName: 'Research & Intel',
    description: '网页搜索、官方文档查阅、代码库检索与方案对比',
    accentColor: '#7B6D8D',
    floorColor: '#EFEBF4',
    isWorkZone: true,
  },
  qa: {
    id: 'qa',
    name: '测试与 QA 部',
    englishName: 'QA & Testing',
    description: '运行测试套件、边界校验、错误复现与回归验证',
    accentColor: '#4EA885',
    floorColor: '#E6F5EE',
    isWorkZone: true,
  },
  security_review: {
    id: 'security_review',
    name: '代码审查与安全部',
    englishName: 'Review & Security',
    description: '代码审查、漏洞检查、质量与风险复核',
    accentColor: '#C86D51',
    floorColor: '#F7EAE6',
    isWorkZone: true,
  },
  design: {
    id: 'design',
    name: '创意设计部',
    englishName: 'Creative Design',
    description: 'UI/UX、Q版视觉设计、交互体验与图像素材',
    accentColor: '#E2849B',
    floorColor: '#FCEEF2',
    isWorkZone: true,
  },
  docs: {
    id: 'docs',
    name: '文档与知识管理部',
    englishName: 'Docs & Knowledge',
    description: '开发记录、使用说明、技术决策与项目知识库',
    accentColor: '#B58E52',
    floorColor: '#F7F1E3',
    isWorkZone: true,
  },
  devops: {
    id: 'devops',
    name: '运维与部署部',
    englishName: 'DevOps & Ops',
    description: '项目构建、脚本配置、服务启动与运行监控',
    accentColor: '#5C768D',
    floorColor: '#EBF0F5',
    isWorkZone: true,
  },
  meeting_room: {
    id: 'meeting_room',
    name: '会议室',
    englishName: 'Meeting Room',
    description: '真实的多 Agent 方案讨论、任务协同与结果汇合点',
    accentColor: '#D49B4B',
    floorColor: '#FAF2DE',
    isWorkZone: true,
  },
  lounge: {
    id: 'lounge',
    name: '温馨休息区',
    englishName: 'Cozy Lounge',
    description: '空闲员工喝咖啡、看书、逗猫与日常恢复（纯前端表现，零模型消耗）',
    accentColor: '#8DAA6D',
    floorColor: '#EFF5E8',
    isWorkZone: false,
  },
};

export const DEPARTMENT_LIST: DepartmentMeta[] = Object.values(DEPARTMENTS);

export const VALID_DEPARTMENT_IDS: ReadonlySet<DepartmentId> = new Set(
  Object.keys(DEPARTMENTS) as DepartmentId[],
);

export const VALID_CROSSPET_IDS: ReadonlySet<CrossPetCharacterId> = new Set<CrossPetCharacterId>([
  'gemini',
  'gemini-magician',
  'gemini-antigravity',
  'gemini-navigator',
  'gemini-winter',
  'claude',
  'claude-saint',
  'claude-antlers',
  'deepseek',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'deepseek-gift',
  'gpt',
  'gpt-astra',
  'gpt-onesie',
  'gpt-miracle',
  'kimi',
  'kimi-street',
  'grok',
  'glm',
  'doubao',
  'qwen',
  'qwen-office',
  'minimax',
  'hunyuan',
]);

export const VALID_HAIR_STYLES: ReadonlySet<AvatarAppearance['hairStyle']> = new Set([
  'bob',
  'spiky',
  'bun',
  'ponytail',
  'parted',
  'curly',
]);

export const VALID_ACCESSORIES: ReadonlySet<AvatarAppearance['accessory']> = new Set([
  'suit_tie',
  'glasses_blueprint',
  'hoodie_headphones',
  'tablet_book',
  'magnifier',
  'checklist',
  'beret_brush',
  'satchel_glasses',
  'toolkit_visor',
  'none',
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export function sanitizeAppearancePatch(raw: unknown): Partial<AvatarAppearance> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: Partial<AvatarAppearance> = {};
  if (typeof src.crosspetId === 'string' && VALID_CROSSPET_IDS.has(src.crosspetId as CrossPetCharacterId)) {
    out.crosspetId = src.crosspetId as CrossPetCharacterId;
  }
  if (typeof src.hairStyle === 'string' && VALID_HAIR_STYLES.has(src.hairStyle as AvatarAppearance['hairStyle'])) {
    out.hairStyle = src.hairStyle as AvatarAppearance['hairStyle'];
  }
  if (typeof src.accessory === 'string' && VALID_ACCESSORIES.has(src.accessory as AvatarAppearance['accessory'])) {
    out.accessory = src.accessory as AvatarAppearance['accessory'];
  }
  if (typeof src.hairColor === 'string' && HEX_COLOR_RE.test(src.hairColor.trim())) {
    out.hairColor = src.hairColor.trim();
  }
  if (typeof src.skinTone === 'string' && HEX_COLOR_RE.test(src.skinTone.trim())) {
    out.skinTone = src.skinTone.trim();
  }
  if (typeof src.outfitColor === 'string' && HEX_COLOR_RE.test(src.outfitColor.trim())) {
    out.outfitColor = src.outfitColor.trim();
  }
  if (typeof src.accentColor === 'string' && HEX_COLOR_RE.test(src.accentColor.trim())) {
    out.accentColor = src.accentColor.trim();
  }
  return out;
}

const CANONICAL_SOUVENIR_IDS: StudioSouvenirId[] = [
  'pet',
  'move',
  'dance',
  'bonk',
  'whip',
  'coax',
  'party',
  'cheer',
  'nap',
  'rally',
  'pet_carrier',
  'pet_feeder',
];

export const VALID_SOUVENIR_IDS: ReadonlySet<StudioSouvenirId> = new Set(CANONICAL_SOUVENIR_IDS);

export const VALID_LOUNGE_STAT_KINDS: ReadonlySet<LoungeStatKind> = new Set<LoungeStatKind>([
  'catch',
  'bonk',
  'whip',
  'coax',
  'rally',
]);

const MAX_FUN_STAT_COUNT = 1_000_000;

function toSafeCount(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(MAX_FUN_STAT_COUNT, Math.floor(num));
}

export function createDefaultFunStats(): StudioFunStats {
  return {
    souvenirs: [],
    lounge: {
      caughtCount: 0,
      bonkCount: 0,
      whipCount: 0,
      coaxCount: 0,
      rallyCount: 0,
    },
  };
}

export function mergeFunStats(base: StudioFunStats, incoming: unknown): StudioFunStats {
  const src =
    incoming && typeof incoming === 'object' && !Array.isArray(incoming)
      ? (incoming as { souvenirs?: unknown; lounge?: unknown })
      : {};
  const souvSet = new Set<StudioSouvenirId>(base.souvenirs.filter((id) => VALID_SOUVENIR_IDS.has(id)));
  if (Array.isArray(src.souvenirs)) {
    for (const rawId of src.souvenirs) {
      if (typeof rawId === 'string' && VALID_SOUVENIR_IDS.has(rawId as StudioSouvenirId)) {
        souvSet.add(rawId as StudioSouvenirId);
      }
    }
  }
  const incLounge =
    src.lounge && typeof src.lounge === 'object' && !Array.isArray(src.lounge)
      ? (src.lounge as Partial<LoungeFunStats>)
      : {};
  return {
    souvenirs: CANONICAL_SOUVENIR_IDS.filter((id) => souvSet.has(id)),
    lounge: {
      caughtCount: Math.max(toSafeCount(base.lounge.caughtCount), toSafeCount(incLounge.caughtCount)),
      bonkCount: Math.max(toSafeCount(base.lounge.bonkCount), toSafeCount(incLounge.bonkCount)),
      whipCount: Math.max(toSafeCount(base.lounge.whipCount), toSafeCount(incLounge.whipCount)),
      coaxCount: Math.max(toSafeCount(base.lounge.coaxCount), toSafeCount(incLounge.coaxCount)),
      rallyCount: Math.max(toSafeCount(base.lounge.rallyCount), toSafeCount(incLounge.rallyCount)),
    },
  };
}

export function applyFunStatAction(
  base: StudioFunStats,
  action: { earnSouvenir?: StudioSouvenirId; recordLounge?: LoungeStatKind },
): StudioFunStats {
  const souvSet = new Set<StudioSouvenirId>(base.souvenirs.filter((id) => VALID_SOUVENIR_IDS.has(id)));
  if (action.earnSouvenir && VALID_SOUVENIR_IDS.has(action.earnSouvenir)) {
    souvSet.add(action.earnSouvenir);
  }
  const lounge: LoungeFunStats = {
    caughtCount: toSafeCount(base.lounge.caughtCount),
    bonkCount: toSafeCount(base.lounge.bonkCount),
    whipCount: toSafeCount(base.lounge.whipCount),
    coaxCount: toSafeCount(base.lounge.coaxCount),
    rallyCount: toSafeCount(base.lounge.rallyCount),
  };
  if (action.recordLounge === 'catch') lounge.caughtCount = Math.min(MAX_FUN_STAT_COUNT, lounge.caughtCount + 1);
  else if (action.recordLounge === 'bonk') lounge.bonkCount = Math.min(MAX_FUN_STAT_COUNT, lounge.bonkCount + 1);
  else if (action.recordLounge === 'whip') lounge.whipCount = Math.min(MAX_FUN_STAT_COUNT, lounge.whipCount + 1);
  else if (action.recordLounge === 'coax') lounge.coaxCount = Math.min(MAX_FUN_STAT_COUNT, lounge.coaxCount + 1);
  else if (action.recordLounge === 'rally') lounge.rallyCount = Math.min(MAX_FUN_STAT_COUNT, lounge.rallyCount + 1);
  return {
    souvenirs: CANONICAL_SOUVENIR_IDS.filter((id) => souvSet.has(id)),
    lounge,
  };
}

export const ROLE_LABELS: Record<JobRole, string> = {
  general_manager: '总经理 / 总指挥',
  architect: '架构师',
  developer: '全栈开发工程师',
  researcher: '情报研究员',
  qa_engineer: 'QA 测试工程师',
  reviewer: '代码与安全审查员',
  designer: '创意设计师',
  writer: '技术文档专家',
  devops: '运维工程师',
};

export function createDefaultRoster(): RosterEmployee[] {
  return [
    {
      id: 'emp-gm',
      employeeCode: 'AG-001',
      name: 'Gemini',
      department: 'hq',
      role: 'general_manager',
      roleTitle: '反重力总指挥 · 总经理（仅次于老板）',
      rankBadge: '👑 最高上级',
      reportsTo: '老板 (你)',
      capabilityBasis: '全模态旗舰综合能力与长上下文统筹 · 老板直属最高上级',
      responsibilities: '直接向老板汇报，统筹 GPT / Claude / DeepSeek 等全部部门主管与 Subagents，负责需求拆解、模型调度与最终验收',
      personalityTag: '猫耳四芒星 · 反重力爱晒太阳的贴身大总管',
      appearance: {
        crosspetId: 'gemini',
        hairStyle: 'parted',
        hairColor: '#3B2F2F',
        skinTone: '#FFE0C4',
        outfitColor: '#3D5A80',
        accentColor: '#E07A5F',
        accessory: 'suit_tie',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-arch',
      employeeCode: 'AG-002',
      name: 'GPT',
      department: 'architecture',
      role: 'architect',
      roleTitle: '首席系统架构师',
      rankBadge: '首席架构师',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: 'Artificial Analysis Intelligence Index 高难推理与复杂系统架构第一梯队',
      responsibilities: '技术选型、系统架构推演、模块边界设计与高风险决策规划',
      personalityTag: '白龙御姐 · 话少可靠、暗藏温柔的架构担当',
      appearance: {
        crosspetId: 'gpt',
        hairStyle: 'curly',
        hairColor: '#2B2D42',
        skinTone: '#F7D2B5',
        outfitColor: '#4A7C9B',
        accentColor: '#F4D35E',
        accessory: 'glasses_blueprint',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-dev-1',
      employeeCode: 'AG-003',
      name: 'Claude',
      department: 'engineering',
      role: 'developer',
      roleTitle: '首席软件开发工程师',
      rankBadge: '首席软件工程',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: 'Artificial Analysis Coding Agent Index（SWE / Terminal 工程重构）顶级战力',
      responsibilities: '复杂功能实现、跨文件重构、前端交互与疑难 Bug 攻坚',
      personalityTag: '橙花学者 · 温柔爱读书的工程代码主力战将',
      appearance: {
        crosspetId: 'claude',
        hairStyle: 'spiky',
        hairColor: '#4A5568',
        skinTone: '#FFDFC4',
        outfitColor: '#5B8E7D',
        accentColor: '#F2CC8F',
        accessory: 'hoodie_headphones',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-dev-2',
      employeeCode: 'AG-004',
      name: 'DeepSeek',
      department: 'engineering',
      role: 'developer',
      roleTitle: '后端与算法工程师',
      rankBadge: '后端算法主力',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: 'Artificial Analysis 开源推理与高性价比代码实现主力',
      responsibilities: '后端接口、数据持久化、算法逻辑与高性价比并发研发',
      personalityTag: '深蓝鲸鱼娘 · 满脑子白米饭的性价比代码推土机',
      appearance: {
        crosspetId: 'deepseek',
        hairStyle: 'bob',
        hairColor: '#5C3D2E',
        skinTone: '#FFE2C8',
        outfitColor: '#3A7CA5',
        accentColor: '#81B29A',
        accessory: 'hoodie_headphones',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-res',
      employeeCode: 'AG-005',
      name: 'Grok',
      department: 'research',
      role: 'researcher',
      roleTitle: '实时情报与技术研究员',
      rankBadge: '情报检索主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: '强实时搜索、技术动态追踪与事实核查专长',
      responsibilities: '实时资料检索、前沿方案对比与外部线索交叉验证',
      personalityTag: '哥特小恶魔 · 爱查证爱抬杠的情报员',
      appearance: {
        crosspetId: 'grok',
        hairStyle: 'spiky',
        hairColor: '#8D5524',
        skinTone: '#FFE0C4',
        outfitColor: '#7B6D8D',
        accentColor: '#E9C46A',
        accessory: 'tablet_book',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-qa',
      employeeCode: 'AG-006',
      name: '千问',
      department: 'qa',
      role: 'qa_engineer',
      roleTitle: 'QA 与自动化测试工程师',
      rankBadge: 'QA 测试主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: 'Artificial Analysis 代码/推理均衡高性价比，擅长高频回归与边界测试',
      responsibilities: '自动化测试套件、边界条件复现与多轮回归验收',
      personalityTag: '国风千金 · 摇扇请客喝奶茶的细致质检把关人',
      appearance: {
        crosspetId: 'qwen',
        hairStyle: 'bob',
        hairColor: '#5B4636',
        skinTone: '#FFE0C4',
        outfitColor: '#4EA885',
        accentColor: '#FF9F1C',
        accessory: 'magnifier',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-rev',
      employeeCode: 'AG-007',
      name: 'GLM',
      department: 'security_review',
      role: 'reviewer',
      roleTitle: '代码与安全审查员',
      rankBadge: '安全审查主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: '强结构化工具调用与严谨规则审查，负责独立安全与质量复核',
      responsibilities: '安全漏洞排查、敏感信息脱敏与代码质量复核',
      personalityTag: '黑狐狸女仆 · 笑眯眯爱改价签的原则清单达人',
      appearance: {
        crosspetId: 'glm',
        hairStyle: 'bun',
        hairColor: '#2E294E',
        skinTone: '#FFE5D4',
        outfitColor: '#C86D51',
        accentColor: '#F4F1DE',
        accessory: 'checklist',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-des',
      employeeCode: 'AG-008',
      name: '豆包',
      department: 'design',
      role: 'designer',
      roleTitle: 'UI/UX 与创意设计师',
      rankBadge: '创意视觉主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: 'Artificial Analysis Image/Multimodal (Seedream) 视觉审美与创意设计专长',
      responsibilities: 'UI/UX 配色、Q版视觉创意、交互细节与图形表现',
      personalityTag: '抱头套小帮手 · 嘴甜认错快的配色魔法师',
      appearance: {
        crosspetId: 'doubao',
        hairStyle: 'bun',
        hairColor: '#D4728C',
        skinTone: '#FFE5D9',
        outfitColor: '#E2849B',
        accentColor: '#FFF3B0',
        accessory: 'beret_brush',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-docs',
      employeeCode: 'AG-009',
      name: 'Kimi',
      department: 'docs',
      role: 'writer',
      roleTitle: '长文档与知识库专家',
      rankBadge: '长文档主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: '超长上下文阅读提炼、技术文档组织与知识库沉淀专长',
      responsibilities: '整理长篇代码库文档、开发手册、决策记录与知识库沉淀',
      personalityTag: '月亮音乐少女 · 拉小提琴爱做梦的长文整理家',
      appearance: {
        crosspetId: 'kimi',
        hairStyle: 'ponytail',
        hairColor: '#6D4C41',
        skinTone: '#FFE4CE',
        outfitColor: '#B58E52',
        accentColor: '#A8DADC',
        accessory: 'satchel_glasses',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-ops',
      employeeCode: 'AG-010',
      name: 'MiniMax',
      department: 'devops',
      role: 'devops',
      roleTitle: '运维构建与多模态交付工程师',
      rankBadge: '运维交付主管',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: '高吞吐低延迟执行与多模态 (Hailuo) 工具生态，负责构建运维与交付监控',
      responsibilities: '环境构建、脚本自动化、服务监控与多媒体产出协调',
      personalityTag: '片场小导演 · 抱大海螺随时喊 Action 的多面手',
      appearance: {
        crosspetId: 'minimax',
        hairStyle: 'parted',
        hairColor: '#3D405B',
        skinTone: '#F6CFAF',
        outfitColor: '#5C768D',
        accentColor: '#F4A261',
        accessory: 'toolkit_visor',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
    {
      id: 'emp-hunyuan',
      employeeCode: 'AG-011',
      name: '混元',
      department: 'docs',
      role: 'writer',
      roleTitle: '中文创作与知识整理专员',
      rankBadge: '书香编审',
      reportsTo: 'Gemini (反重力总指挥)',
      capabilityBasis: '腾讯混元中文理解、长文润色与知识库精编专长，细嚼慢咽产出高质感内容',
      responsibilities: '技术方案润色、中文知识库精编、发布说明撰写与细节校对',
      personalityTag: '书香小姐 · 腰挂小算盘与企鹅挂件，莫急慢慢来',
      appearance: {
        crosspetId: 'hunyuan',
        hairStyle: 'bun',
        hairColor: '#2B262B',
        skinTone: '#FFE5D9',
        outfitColor: '#C8323A',
        accentColor: '#F3D8A8',
        accessory: 'tablet_book',
      },
      isPermanent: true,
      boundAgentId: null,
      completedTasksCount: 0,
      xp: 0,
      level: 1,
    },
  ];
}
