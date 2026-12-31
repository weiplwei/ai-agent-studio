import type { AgentWorkState, CrossPetCharacterId } from '@studio/shared';

import { resolveApiBase, resolveLoopbackFallbackOrigin } from './api-base.js';

export interface CrossPetOutfitOption {
  id: CrossPetCharacterId;
  shortLabel: string;
  fullLabel: string;
}

export interface CrossPetBaseGroup {
  baseId: string;
  baseName: string;
  outfits: CrossPetOutfitOption[];
}

export const CROSSPET_OUTFIT_GROUPS: CrossPetBaseGroup[] = [
  {
    baseId: 'gemini',
    baseName: 'Gemini',
    outfits: [
      { id: 'gemini', shortLabel: '原版', fullLabel: 'Gemini · 原版（猫耳星辰）' },
      { id: 'gemini-antigravity', shortLabel: '反重力', fullLabel: 'Gemini · 反重力（Carbon 风格）' },
      { id: 'gemini-magician', shortLabel: '魔术师', fullLabel: 'Gemini · 舞台魔术师' },
      { id: 'gemini-navigator', shortLabel: '圣诞领航员', fullLabel: 'Gemini · 圣诞领航员' },
      { id: 'gemini-winter', shortLabel: '贺岁冬装', fullLabel: 'Gemini · 贺岁冬装（社区创作）' },
    ],
  },
  {
    baseId: 'claude',
    baseName: 'Claude',
    outfits: [
      { id: 'claude', shortLabel: '原版', fullLabel: 'Claude · 原版（橙花学者）' },
      { id: 'claude-saint', shortLabel: '圣女', fullLabel: 'Claude · 圣女礼装' },
      { id: 'claude-antlers', shortLabel: '驯鹿暖冬', fullLabel: 'Claude · 驯鹿暖冬' },
    ],
  },
  {
    baseId: 'deepseek',
    baseName: 'DeepSeek',
    outfits: [
      { id: 'deepseek', shortLabel: '原版', fullLabel: 'DeepSeek · 原版（鲸鱼女仆）' },
      { id: 'deepseek-hoodie', shortLabel: '卫衣', fullLabel: 'DeepSeek · 休闲卫衣' },
      { id: 'deepseek-knit', shortLabel: '毛衣', fullLabel: 'DeepSeek · 温暖毛衣' },
      { id: 'deepseek-pajamas', shortLabel: '睡衣', fullLabel: 'DeepSeek · 软萌睡衣' },
      { id: 'deepseek-winter', shortLabel: '冬装', fullLabel: 'DeepSeek · 冬日大衣' },
      { id: 'deepseek-gift', shortLabel: '送礼小鲸', fullLabel: 'DeepSeek · 送礼小鲸' },
    ],
  },
  {
    baseId: 'gpt',
    baseName: 'GPT',
    outfits: [
      { id: 'gpt', shortLabel: '原版', fullLabel: 'GPT · 原版（白龙御姐）' },
      { id: 'gpt-astra', shortLabel: '群星', fullLabel: 'GPT · 群星礼服' },
      { id: 'gpt-onesie', shortLabel: '连体睡衣', fullLabel: 'GPT · 连体睡衣' },
      { id: 'gpt-miracle', shortLabel: '圣诞奇迹', fullLabel: 'GPT · 圣诞奇迹' },
    ],
  },
  {
    baseId: 'kimi',
    baseName: 'Kimi',
    outfits: [
      { id: 'kimi', shortLabel: '原版', fullLabel: 'Kimi · 原版（月亮音乐少女）' },
      { id: 'kimi-street', shortLabel: '装酷卫衣', fullLabel: 'Kimi · 装酷卫衣' },
    ],
  },
  {
    baseId: 'grok',
    baseName: 'Grok',
    outfits: [{ id: 'grok', shortLabel: '原版', fullLabel: 'Grok · 原版（哥特小恶魔）' }],
  },
  {
    baseId: 'glm',
    baseName: 'GLM',
    outfits: [{ id: 'glm', shortLabel: '原版', fullLabel: 'GLM · 原版（黑狐狸女仆）' }],
  },
  {
    baseId: 'doubao',
    baseName: '豆包',
    outfits: [{ id: 'doubao', shortLabel: '原版', fullLabel: '豆包 · 原版（抱头套小帮手）' }],
  },
  {
    baseId: 'qwen',
    baseName: '千问',
    outfits: [
      { id: 'qwen', shortLabel: '原版', fullLabel: '千问 · 原版（国风千金）' },
      { id: 'qwen-office', shortLabel: '职场正装', fullLabel: '千问 · 职场正装' },
    ],
  },
  {
    baseId: 'minimax',
    baseName: 'MiniMax',
    outfits: [{ id: 'minimax', shortLabel: '原版', fullLabel: 'MiniMax · 原版（片场小导演）' }],
  },
  {
    baseId: 'hunyuan',
    baseName: '混元',
    outfits: [{ id: 'hunyuan', shortLabel: '原版', fullLabel: '混元 · 原版（书香小姐）' }],
  },
];

export interface CrossPetMeta {
  id: CrossPetCharacterId;
  label: string;
}

export const CROSSPET_CATALOG: CrossPetMeta[] = CROSSPET_OUTFIT_GROUPS.flatMap((g) =>
  g.outfits.map((o) => ({ id: o.id, label: o.fullLabel })),
);

export function getOutfitsForCrossPet(characterId?: CrossPetCharacterId): CrossPetOutfitOption[] {
  if (!characterId) return [];
  const group = CROSSPET_OUTFIT_GROUPS.find((g) => g.outfits.some((o) => o.id === characterId));
  return group?.outfits ?? [];
}

export type CrossPetPose =
  | 'idle'
  | 'idle-blink'
  | 'idle-2'
  | 'writing'
  | 'reading'
  | 'reading-2'
  | 'searching'
  | 'running'
  | 'thinking'
  | 'delegating'
  | 'asking'
  | 'oops'
  | 'happy'
  | 'happy-2'
  | 'sleeping'
  | 'sleeping-2'
  | 'bye'
  | 'yawn'
  | 'drink'
  | 'stretch'
  | 'hum'
  | 'edge_left_peek'
  | 'edge_right_peek'
  | 'surprised'
  | 'roll_call'
  | 'dizzy'
  | 'sulk'
  | 'puffed'
  | 'annoyed'
  | 'swamped_left'
  | 'swamped_right'
  | 'redhot'
  | 'pat'
  | 'pat-2'
  | 'coaxed'
  | 'forgiven'
  | 'sorry'
  | 'proud'
  | 'float'
  | 'listening'
  | 'clawd'
  | 'eat'
  | 'slack'
  | 'swim'
  | 'conduct'
  | 'factcheck'
  | 'sass'
  | 'masked'
  | 'soldout'
  | 'starspin'
  | 'gift'
  | 'filming'
  | 'penguin_scarf'
  | 'fest_newyear'
  | 'fest_spring'
  | 'fest_lantern'
  | 'fest_dragonboat'
  | 'fest_midautumn'
  | 'fest_national'
  | 'fest_halloween'
  | 'fest_christmas';

const FESTIVE_UNSUPPORTED_SKINS = new Set<string>([
  'claude-saint',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'gemini-magician',
  'gpt-onesie',
]);

export function resolveSafePoseForCharacter(
  characterId: CrossPetCharacterId,
  pose: CrossPetPose,
): CrossPetPose {
  let resolved: CrossPetPose = pose;
  if (resolved.startsWith('fest_') && FESTIVE_UNSUPPORTED_SKINS.has(characterId)) {
    resolved = 'happy';
  } else if (resolved === 'sorry' && !characterId.startsWith('claude')) {
    resolved = 'sulk';
  } else if (resolved === 'float' && !characterId.startsWith('gemini')) {
    resolved = 'surprised';
  } else if (resolved === 'clawd' && !characterId.startsWith('claude')) {
    resolved = 'happy';
  } else if ((resolved === 'eat' || resolved === 'slack' || resolved === 'swim') && !characterId.startsWith('deepseek')) {
    resolved = 'happy';
  } else if (resolved === 'conduct' && !characterId.startsWith('kimi')) {
    resolved = 'hum';
  } else if ((resolved === 'factcheck' || resolved === 'sass') && !characterId.startsWith('grok')) {
    resolved = 'proud';
  } else if ((resolved === 'masked' || resolved === 'soldout') && !characterId.startsWith('glm')) {
    resolved = 'proud';
  } else if (resolved === 'starspin' && !characterId.startsWith('doubao')) {
    resolved = 'happy';
  } else if (resolved === 'gift' && !characterId.startsWith('qwen')) {
    resolved = 'happy';
  } else if (resolved === 'filming' && !characterId.startsWith('minimax')) {
    resolved = 'happy';
  } else if (resolved === 'penguin_scarf' && !characterId.startsWith('hunyuan')) {
    resolved = 'happy';
  }

  if (characterId === 'claude') {
    if (resolved === 'sleeping') return 'sleeping-2';
    if (resolved === 'pat') return 'pat-2';
    if (resolved === 'happy') return 'happy-2';
    if (resolved === 'reading') return 'reading-2';
  }
  return resolved;
}

export function resolveCrossPetBaseUrl(): string {
  return resolveApiBase();
}

export const CROSSPET_PORTRAIT_IDS: ReadonlySet<string> = new Set([
  'gpt',
  'gpt-astra',
  'gpt-onesie',
  'claude',
  'claude-saint',
  'deepseek',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'gemini',
  'gemini-magician',
  'glm',
  'qwen',
  'grok',
  'kimi',
  'doubao',
  'minimax',
  'hunyuan',
]);

export function resolveCrossPetPortrait(characterId?: CrossPetCharacterId): {
  portraitId: string;
  isExactSkin: boolean;
} {
  const id = characterId ?? 'doubao';
  if (CROSSPET_PORTRAIT_IDS.has(id)) {
    return { portraitId: id, isExactSkin: true };
  }
  const baseId = id.split('-')[0] || 'doubao';
  if (CROSSPET_PORTRAIT_IDS.has(baseId)) {
    return { portraitId: baseId, isExactSkin: false };
  }
  return { portraitId: 'doubao', isExactSkin: false };
}

export function getCrossPetPortraitUrl(portraitId: string): string {
  const base = resolveCrossPetBaseUrl();
  return `${base}/sprites/portraits/${portraitId}.webp`;
}

export function getCrossPetSpriteUrl(characterId: CrossPetCharacterId, pose: CrossPetPose): string {
  const base = resolveCrossPetBaseUrl();
  return `${base}/sprites/crosspet/${characterId}/${pose}.webp`;
}

export function resolveCrossPetPose(
  workState: AgentWorkState,
  isWalking: boolean,
  isLiveBound: boolean,
  nowMs: number,
  reducedMotion: boolean,
  characterId: CrossPetCharacterId,
  phaseOffsetMs = 0,
  festivalPose?: CrossPetPose | null,
): CrossPetPose {
  if (isWalking) return 'running';

  switch (workState) {
    case 'awaiting_approval':
      return 'asking';
    case 'error':
      return 'oops';
    case 'completed':
      return characterId === 'claude' ? 'happy-2' : 'happy';
    case 'coding':
      return 'writing';
    case 'reading':
      return characterId === 'claude' ? 'reading-2' : 'reading';
    case 'researching':
      return 'searching';
    case 'planning':
      return 'thinking';
    case 'running_command':
    case 'testing':
      return 'running';
    case 'submitting':
    case 'waiting':
    case 'assigned':
      return 'delegating';
    case 'offline':
      return 'bye';
    case 'processing':
    case 'unknown':
      return 'thinking';
    case 'idle':
    default: {
      if (!isLiveBound) {
        if (festivalPose) {
          const safeFest = resolveSafePoseForCharacter(characterId, festivalPose);
          if (reducedMotion) return safeFest;
          const festSlot = Math.floor((nowMs + phaseOffsetMs) / 2200) % 10;
          if (festSlot < 6) return safeFest;
          if (festSlot === 9) return characterId === 'claude' ? 'sleeping-2' : 'sleeping';
          if (festSlot === 7) return characterId === 'gemini' ? 'idle-2' : 'idle-blink';
          return 'idle';
        }
        if (!reducedMotion) {
          const slot = Math.floor((nowMs + phaseOffsetMs) / 1600) % 12;
          if (slot === 11) return characterId === 'claude' ? 'sleeping-2' : 'sleeping';
          if (slot === 5) return characterId === 'gemini' ? 'idle-2' : 'idle-blink';
        }
      }
      return 'idle';
    }
  }
}

const imageCache = new Map<string, HTMLImageElement>();
const fallbackStatus = new Map<string, 'loading' | 'ok' | 'missing'>();
const retriedLoopback = new Set<string>();
const retriedMcp = new Set<string>();
const mcpDataUrlCache = new Map<string, string>();

type McpSpriteLoader = (characterId: string, pose: string) => Promise<string | null>;
type McpPortraitLoader = (portraitId: string) => Promise<string | null>;
let mcpSpriteLoader: McpSpriteLoader | null = null;
let mcpPortraitLoader: McpPortraitLoader | null = null;
const mcpPortraitDataUrlCache = new Map<string, string>();

export function registerMcpPortraitLoader(loader: McpPortraitLoader | null): void {
  mcpPortraitLoader = loader;
}

export async function loadCrossPetPortraitViaMcp(portraitId: string): Promise<string | null> {
  const cached = mcpPortraitDataUrlCache.get(portraitId);
  if (cached) return cached;
  if (!mcpPortraitLoader) return null;
  try {
    const dataUrl = await mcpPortraitLoader(portraitId);
    if (dataUrl) {
      if (mcpPortraitDataUrlCache.size > 32) {
        const firstKey = mcpPortraitDataUrlCache.keys().next().value;
        if (firstKey) mcpPortraitDataUrlCache.delete(firstKey);
      }
      mcpPortraitDataUrlCache.set(portraitId, dataUrl);
      return dataUrl;
    }
  } catch {
    // ignore MCP portrait load failure
  }
  return null;
}

export function clearMissingSpriteCache(): void {
  for (const [key, status] of fallbackStatus.entries()) {
    if (status === 'missing') {
      fallbackStatus.delete(key);
      imageCache.delete(key);
      retriedMcp.delete(key);
    }
  }
}

export function registerMcpSpriteLoader(loader: McpSpriteLoader | null): void {
  mcpSpriteLoader = loader;
  if (loader) {
    clearMissingSpriteCache();
  }
}

export async function loadCrossPetSpriteViaMcp(
  characterId: CrossPetCharacterId,
  pose: CrossPetPose,
): Promise<string | null> {
  const key = `${characterId}/${pose}`;
  const cached = mcpDataUrlCache.get(key);
  if (cached) return cached;
  if (!mcpSpriteLoader) return null;
  try {
    const dataUrl = await mcpSpriteLoader(characterId, pose);
    if (dataUrl) {
      if (mcpDataUrlCache.size > 160) {
        const firstKey = mcpDataUrlCache.keys().next().value;
        if (firstKey) mcpDataUrlCache.delete(firstKey);
      }
      mcpDataUrlCache.set(key, dataUrl);
      return dataUrl;
    }
  } catch {
    // ignore MCP load failure
  }
  return null;
}

export function getCrossPetImage(characterId: CrossPetCharacterId, pose: CrossPetPose): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const key = `${characterId}/${pose}`;
  const status = fallbackStatus.get(key);

  if (status === 'missing') {
    if (pose !== 'idle') {
      return getCrossPetImage(characterId, 'idle');
    }
    return null;
  }

  let img = imageCache.get(key);
  if (!img) {
    img = new Image();
    fallbackStatus.set(key, 'loading');
    const primaryUrl = getCrossPetSpriteUrl(characterId, pose);
    const loopbackOrigin = resolveLoopbackFallbackOrigin();
    img.onload = () => {
      fallbackStatus.set(key, 'ok');
    };
    img.onerror = () => {
      if (!retriedLoopback.has(key) && !primaryUrl.startsWith(loopbackOrigin)) {
        retriedLoopback.add(key);
        fallbackStatus.set(key, 'loading');
        img!.src = `${loopbackOrigin}/sprites/crosspet/${characterId}/${pose}.webp`;
        return;
      }
      if (mcpSpriteLoader && !retriedMcp.has(key)) {
        retriedMcp.add(key);
        fallbackStatus.set(key, 'loading');
        void loadCrossPetSpriteViaMcp(characterId, pose).then((dataUrl) => {
          if (dataUrl) {
            img!.src = dataUrl;
          } else {
            fallbackStatus.set(key, 'missing');
          }
        });
        return;
      }
      fallbackStatus.set(key, 'missing');
    };
    img.src = primaryUrl;
    imageCache.set(key, img);
  }

  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  if (pose !== 'idle') {
    const idleImg = imageCache.get(`${characterId}/idle`);
    if (idleImg && idleImg.complete && idleImg.naturalWidth > 0) {
      return idleImg;
    }
  }
  return null;
}
