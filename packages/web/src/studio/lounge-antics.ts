import { ENTERTAINMENT_DISCLAIMER, type AchievementRecord, type CrossPetCharacterId } from '@studio/shared';
import {
  getBootGlobals,
  resolveApiBase,
  resolveLoopbackFallbackOrigin,
  sidecarAwareFetch,
} from './api-base.js';
import {
  formatVoicedBubble,
  pickCrossPetLine,
  pickSignatureAction,
} from './crosspet-lore.js';
import {
  resolveSafePoseForCharacter,
  type CrossPetPose,
} from './crosspet-sprites.js';

export type SlackingKind = 'noodle_dance' | 'nap' | 'boba' | 'stretch' | 'signature';

export type LoungeAnticPhase =
  | 'none'
  | 'slacking'
  | 'caught'
  | 'bonked'
  | 'whipped'
  | 'supervising'
  | 'megaphone_rally'
  | 'coaxed';

export type LoungeActionKind =
  | 'bonk'
  | 'whip'
  | 'coax'
  | 'noodle_dance'
  | 'rally'
  | 'signature'
  | 'pair_chat';

export interface LoungeAnticState {
  phase: LoungeAnticPhase;
  slackingKind?: SlackingKind;
  signaturePose?: CrossPetPose;
  startedAt: number;
  expiresAt: number;
  bubbleText: string;
  partnerKey?: string | null;
  heartTip?: boolean;
  noodleVariant?: 'tomato' | 'seafood';
}

export interface LoungeAnticStats {
  caughtCount: number;
  bonkCount: number;
  whipCount: number;
  coaxCount: number;
  rallyCount: number;
}

export interface ActorLoungeRenderState {
  poseOverride: CrossPetPose;
  bubbleText: string;
  bubbleTone: 'slack' | 'alert' | 'bonk' | 'whip' | 'coax';
  phase: LoungeAnticPhase;
  elapsedMs: number;
  slackingKind?: SlackingKind;
  noodleVariant?: 'tomato' | 'seafood';
  heartTip?: boolean;
  partnerScreenPos?: { x: number; y: number } | null;
  isHoverPeek?: boolean;
}

export const LOUNGE_STATS_STORAGE_KEY = 'ai-agent-studio:lounge-antics:v1';

export function createIdleAntic(): LoungeAnticState {
  return {
    phase: 'none',
    startedAt: 0,
    expiresAt: 0,
    bubbleText: '',
    partnerKey: null,
  };
}

function noodleVariantForCharacter(crosspetId?: CrossPetCharacterId): 'tomato' | 'seafood' {
  if (
    crosspetId?.startsWith('claude') ||
    crosspetId?.startsWith('grok') ||
    crosspetId?.startsWith('minimax') ||
    crosspetId?.startsWith('doubao') ||
    crosspetId?.startsWith('hunyuan')
  ) {
    return 'tomato';
  }
  return 'seafood';
}

const SLACKING_PRESETS: Record<SlackingKind, string[]> = {
  noodle_dance: ['🍜 休息区泡面舞时间~', '🎵 套着泡面桶摇起来~', '🍜 番茄味摸鱼能量+1'],
  nap: ['💤 偷偷眯五秒（休息区）', '🌙 离线梦游中…ZZZ', '😪 昨晚代码没梦完…'],
  boba: ['🧋 摸鱼奶茶续杯中~', '🥤 休息区快乐肥宅水', '🍵 在茶水间补给一下'],
  stretch: ['🙆 伸个大懒腰放松一下', '🎵 哼着小曲等老板派活', '✨ 休息区充电 100%'],
  signature: ['✨ 招牌小动作时间~'],
};

export function pickRandomSlacking(
  nowMs: number,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const kinds: SlackingKind[] = ['noodle_dance', 'nap', 'boba', 'stretch', 'signature'];
  const slackingKind = kinds[Math.floor(rng() * kinds.length) % kinds.length];
  const durationMs = 14000 + Math.floor(rng() * 8000);

  if (slackingKind === 'signature') {
    const sig = pickSignatureAction(crosspetId, rng);
    if (sig) {
      return {
        phase: 'slacking',
        slackingKind: 'signature',
        signaturePose: sig.pose,
        startedAt: nowMs,
        expiresAt: nowMs + durationMs,
        bubbleText: formatVoicedBubble(sig.icon, sig.line),
        partnerKey: null,
        noodleVariant: noodleVariantForCharacter(crosspetId),
      };
    }
  }

  const effectiveKind: Exclude<SlackingKind, 'signature'> =
    slackingKind === 'signature' ? 'stretch' : slackingKind;
  const pool = SLACKING_PRESETS[effectiveKind];
  const fallback = pool[Math.floor(rng() * pool.length) % pool.length];
  let bubbleText = fallback;

  if (crosspetId) {
    if (effectiveKind === 'nap') {
      const line = pickCrossPetLine(crosspetId, ['sleeping', 'yawn', 'tired'], '', rng);
      if (line) bubbleText = formatVoicedBubble('💤', line);
    } else if (effectiveKind === 'boba') {
      const line = pickCrossPetLine(crosspetId, ['drink', 'happy', 'hum'], '', rng);
      if (line) bubbleText = formatVoicedBubble('🧋', line);
    } else if (effectiveKind === 'stretch') {
      const line = pickCrossPetLine(crosspetId, ['stretch', 'hum', 'idle'], '', rng);
      if (line) bubbleText = formatVoicedBubble('✨', line);
    }
  }

  return {
    phase: 'slacking',
    slackingKind: effectiveKind,
    startedAt: nowMs,
    expiresAt: nowMs + durationMs,
    bubbleText,
    partnerKey: null,
    noodleVariant: noodleVariantForCharacter(crosspetId),
  };
}

export function startSignatureAntic(
  nowMs: number,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const sig = pickSignatureAction(crosspetId, rng);
  if (sig) {
    return {
      phase: 'slacking',
      slackingKind: 'signature',
      signaturePose: sig.pose,
      startedAt: nowMs,
      expiresAt: nowMs + 15000,
      bubbleText: formatVoicedBubble(sig.icon, sig.line),
      partnerKey: null,
      noodleVariant: noodleVariantForCharacter(crosspetId),
    };
  }
  const line = pickCrossPetLine(crosspetId, ['proud', 'drink', 'idle'], '✨ 稍作休整中…', rng);
  return {
    phase: 'slacking',
    slackingKind: 'signature',
    signaturePose: 'proud',
    startedAt: nowMs,
    expiresAt: nowMs + 12000,
    bubbleText: formatVoicedBubble('✨', line),
    partnerKey: null,
    noodleVariant: noodleVariantForCharacter(crosspetId),
  };
}

export function startCaughtAntic(
  nowMs: number,
  name: string,
  wasSlacking: boolean,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const fallback = wasSlacking
    ? `❗ 呜哇！${name} 摸鱼被抓包了！`
    : `❗ 老板叫我？${name} 立刻站好！`;
  const voiced = crosspetId
    ? pickCrossPetLine(crosspetId, wasSlacking ? ['surprised', 'oops'] : ['listening', 'idle'], '', rng)
    : '';
  return {
    phase: 'caught',
    startedAt: nowMs,
    expiresAt: nowMs + 1800,
    bubbleText: voiced ? formatVoicedBubble('❗', voiced) : fallback,
    partnerKey: null,
  };
}

export function startBonkAntic(
  nowMs: number,
  name: string,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const fallback = `🪵 哎哟！${name}：别敲了马上干活！`;
  const voiced = crosspetId
    ? pickCrossPetLine(crosspetId, ['puffed', 'dizzy', 'sorry', 'sulk'], '', rng)
    : '';
  return {
    phase: 'bonked',
    startedAt: nowMs,
    expiresAt: nowMs + 4600,
    bubbleText: voiced ? formatVoicedBubble('🪵', voiced) : fallback,
    partnerKey: null,
  };
}

export function startCoaxAntic(
  nowMs: number,
  name: string,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const fallback = `🫧 贴贴 ${name}：老板最好啦，满血复活！`;
  const voiced = crosspetId
    ? pickCrossPetLine(crosspetId, ['pat', 'coaxed', 'forgiven'], '', rng)
    : '';
  return {
    phase: 'coaxed',
    startedAt: nowMs,
    expiresAt: nowMs + 3800,
    bubbleText: voiced ? formatVoicedBubble('🫧', voiced) : fallback,
    partnerKey: null,
  };
}

export function startNoodleDanceAntic(
  nowMs: number,
  crosspetId?: CrossPetCharacterId,
): LoungeAnticState {
  const variant = noodleVariantForCharacter(crosspetId);
  return {
    phase: 'slacking',
    slackingKind: 'noodle_dance',
    startedAt: nowMs,
    expiresAt: nowMs + 16000,
    bubbleText: variant === 'tomato' ? '🍅 番茄桶摇摆舞开启！' : '🐳 鲜虾鱼板桶摇起来~',
    partnerKey: null,
    noodleVariant: variant,
  };
}

export function startRallyAntic(
  nowMs: number,
  wasSlacking: boolean,
  crosspetId?: CrossPetCharacterId,
  rng: () => number = Math.random,
): LoungeAnticState {
  const fallback = wasSlacking ? '📢 收到！立刻停止摸鱼报到！' : '📢 休息区全员集合立正！';
  const voiced = crosspetId
    ? pickCrossPetLine(crosspetId, wasSlacking ? ['surprised', 'oops'] : ['proud', 'idle'], '', rng)
    : '';
  return {
    phase: 'megaphone_rally',
    startedAt: nowMs,
    expiresAt: nowMs + 3600,
    bubbleText: voiced ? formatVoicedBubble('📢', voiced) : fallback,
    partnerKey: null,
  };
}

export function selectWhipSupervisor(
  targetKey: string,
  targetCrosspetId: CrossPetCharacterId | undefined,
  idleCandidates: Array<{ key: string; name: string; crosspetId?: CrossPetCharacterId }>,
): { key: string; name: string; crosspetId?: CrossPetCharacterId; heartTip: boolean } | null {
  const pool = idleCandidates.filter((c) => c.key !== targetKey);
  if (pool.length === 0) return null;

  const findPrefix = (prefix: string) => pool.find((c) => c.crosspetId?.startsWith(prefix));

  if (targetCrosspetId?.startsWith('gpt')) {
    const deepseek = findPrefix('deepseek');
    if (deepseek) return { ...deepseek, heartTip: true };
    const gemini = findPrefix('gemini');
    if (gemini) return { ...gemini, heartTip: false };
    return { ...pool[0], heartTip: false };
  }

  if (targetCrosspetId?.startsWith('claude') || targetCrosspetId?.startsWith('deepseek')) {
    const gpt = findPrefix('gpt');
    if (gpt) return { ...gpt, heartTip: false };
    const gemini = findPrefix('gemini');
    if (gemini) return { ...gemini, heartTip: false };
    return { ...pool[0], heartTip: false };
  }

  const gemini = findPrefix('gemini');
  if (gemini) return { ...gemini, heartTip: false };
  const gpt = findPrefix('gpt');
  if (gpt) return { ...gpt, heartTip: false };
  return { ...pool[0], heartTip: false };
}

export function resolveAnticRenderState(
  antic: LoungeAnticState,
  nowMs: number,
  characterId: CrossPetCharacterId,
  isHovered: boolean,
  partnerScreenPos?: { x: number; y: number } | null,
): ActorLoungeRenderState | null {
  if (antic.phase === 'none') return null;

  const elapsedMs = Math.max(0, nowMs - antic.startedAt);
  let pose: CrossPetPose = 'idle';
  let bubbleText = antic.bubbleText;
  let bubbleTone: ActorLoungeRenderState['bubbleTone'] = 'slack';
  let isHoverPeek = false;

  switch (antic.phase) {
    case 'slacking': {
      bubbleTone = 'slack';
      if (isHovered) {
        pose = 'edge_left_peek';
        const peekLine = pickCrossPetLine(characterId, ['surprised', 'annoyed'], '老板是不是看过来了…', () => 0);
        bubbleText = formatVoicedBubble('💧', peekLine);
        isHoverPeek = true;
      } else if (antic.slackingKind === 'signature' && antic.signaturePose) {
        pose = antic.signaturePose;
      } else if (antic.slackingKind === 'nap') {
        pose = elapsedMs % 4000 < 1200 ? 'yawn' : 'sleeping';
      } else if (antic.slackingKind === 'boba') {
        pose = 'drink';
      } else if (antic.slackingKind === 'stretch') {
        pose = elapsedMs % 3200 < 1600 ? 'stretch' : 'hum';
      } else {
        pose = elapsedMs % 1600 < 800 ? 'hum' : 'happy';
      }
      break;
    }
    case 'caught': {
      bubbleTone = 'alert';
      pose = elapsedMs < 900 ? 'surprised' : 'oops';
      break;
    }
    case 'bonked': {
      bubbleTone = 'bonk';
      if (elapsedMs < 1700) {
        pose = 'dizzy';
      } else if (elapsedMs < 3300) {
        pose = characterId.startsWith('claude') ? 'sorry' : 'puffed';
      } else {
        pose = 'roll_call';
      }
      break;
    }
    case 'whipped': {
      bubbleTone = 'whip';
      if (partnerScreenPos) {
        pose = Math.floor(elapsedMs / 280) % 2 === 0 ? 'swamped_left' : 'swamped_right';
      } else {
        pose = 'oops';
      }
      break;
    }
    case 'supervising': {
      bubbleTone = 'whip';
      pose = partnerScreenPos ? (antic.heartTip ? 'proud' : 'delegating') : 'running';
      break;
    }
    case 'megaphone_rally': {
      bubbleTone = 'alert';
      pose = elapsedMs < 900 ? 'surprised' : 'roll_call';
      break;
    }
    case 'coaxed': {
      bubbleTone = 'coax';
      if (elapsedMs < 1400) {
        pose = 'pat';
      } else if (elapsedMs < 2700) {
        pose = 'coaxed';
      } else {
        pose = 'forgiven';
      }
      break;
    }
  }

  return {
    poseOverride: resolveSafePoseForCharacter(characterId, pose),
    bubbleText,
    bubbleTone,
    phase: antic.phase,
    elapsedMs,
    slackingKind: antic.slackingKind,
    noodleVariant: antic.noodleVariant,
    heartTip: antic.heartTip,
    partnerScreenPos: partnerScreenPos ?? null,
    isHoverPeek,
  };
}

export function clearAnticOnLiveBind<T extends { antic: LoungeAnticState }>(
  actors: Map<string, T>,
  key: string,
): void {
  const actor = actors.get(key);
  if (!actor || actor.antic.phase === 'none') return;
  const partnerKey = actor.antic.partnerKey;
  actor.antic = createIdleAntic();
  if (partnerKey) {
    const partner = actors.get(partnerKey);
    if (partner && partner.antic.partnerKey === key) {
      partner.antic = createIdleAntic();
    }
  }
}

export function defaultLoungeStats(): LoungeAnticStats {
  return {
    caughtCount: 0,
    bonkCount: 0,
    whipCount: 0,
    coaxCount: 0,
    rallyCount: 0,
  };
}

export function loadLoungeStats(isDemo = false): LoungeAnticStats {
  const base = defaultLoungeStats();
  if (isDemo || typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(LOUNGE_STATS_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LoungeAnticStats>;
    return {
      caughtCount: Math.max(0, Number(parsed.caughtCount) || 0),
      bonkCount: Math.max(0, Number(parsed.bonkCount) || 0),
      whipCount: Math.max(0, Number(parsed.whipCount) || 0),
      coaxCount: Math.max(0, Number(parsed.coaxCount) || 0),
      rallyCount: Math.max(0, Number(parsed.rallyCount) || 0),
    };
  } catch {
    return base;
  }
}

export function saveLoungeStats(stats: LoungeAnticStats): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOUNGE_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function recordLoungeStat(
  kind: 'catch' | LoungeActionKind,
  prev?: LoungeAnticStats,
  isDemo = false,
): LoungeAnticStats {
  const next = { ...(prev ?? loadLoungeStats(isDemo)) };
  if (kind === 'catch') next.caughtCount += 1;
  else if (kind === 'bonk') next.bonkCount += 1;
  else if (kind === 'whip') next.whipCount += 1;
  else if (kind === 'coax') next.coaxCount += 1;
  else if (kind === 'rally') next.rallyCount += 1;
  if (!isDemo) {
    saveLoungeStats(next);
  }
  return next;
}

export function computeLoungeAchievements(stats: LoungeAnticStats): AchievementRecord[] {
  const catchProgress = stats.caughtCount + stats.rallyCount;
  const disciplineProgress = stats.bonkCount + stats.whipCount;
  return [
    {
      id: 'ach-lounge-patrol',
      title: '🕵️ 摸鱼纠察队长',
      description: '在休息区抓包或点名累计 5 次（纯本地休息区娱乐互动）',
      unlocked: catchProgress >= 5,
      progress: Math.min(5, catchProgress),
      target: 5,
      icon: '🕵️',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-lounge-director',
      title: '💘 名场面监工导演',
      description: '在休息区发起敲打或上司督工互动累计 5 次（纯本地娱乐）',
      unlocked: disciplineProgress >= 5,
      progress: Math.min(5, disciplineProgress),
      target: 5,
      icon: '💘',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-lounge-cozy-boss',
      title: '🥰 暖心好老板',
      description: '在休息区摸头安抚空闲员工累计 5 次（纯本地娱乐）',
      unlocked: stats.coaxCount >= 5,
      progress: Math.min(5, stats.coaxCount),
      target: 5,
      icon: '🥰',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
  ];
}

export interface LoungeStickerQuery {
  action: 'catch' | LoungeActionKind;
  target?: CrossPetCharacterId;
  supervisor?: CrossPetCharacterId;
  slackingKind?: SlackingKind;
}

export interface ResolvedLoungeStickerMedia {
  mediaUrl: string;
  fileName: string;
  isAnimated: boolean;
}

export type McpStickerLoader = (
  query: LoungeStickerQuery,
) => Promise<{ name: string | null; isAnimated?: boolean; dataUrl: string | null } | null>;

let mcpStickerLoader: McpStickerLoader | null = null;

export function registerMcpStickerLoader(loader: McpStickerLoader | null): void {
  mcpStickerLoader = loader;
}

export async function resolveLoungeStickerMedia(
  query: LoungeStickerQuery,
): Promise<ResolvedLoungeStickerMedia | null> {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams({ action: query.action });
  if (query.target) params.set('target', query.target);
  if (query.supervisor) params.set('supervisor', query.supervisor);
  if (query.slackingKind) params.set('slackingKind', query.slackingKind);

  const base = resolveApiBase();
  const fallbackOrigin = resolveLoopbackFallbackOrigin();
  const bootToken = getBootGlobals().token?.trim() || '';
  const queryStr = params.toString();
  const tryUrls = base === ''
    ? [`/api/lounge-stickers/match?${queryStr}`, `${fallbackOrigin}/api/lounge-stickers/match?${queryStr}`]
    : [`${base}/api/lounge-stickers/match?${queryStr}`];

  for (const url of tryUrls) {
    try {
      const resp = url.startsWith('/')
        ? await sidecarAwareFetch(url)
        : await window.fetch(url, {
            headers: bootToken ? { 'X-Sidecar-Token': bootToken } : undefined,
          });
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        ok?: boolean;
        matched?: { name: string; isAnimated: boolean; url: string } | null;
      };
      if (data.matched?.url) {
        const prefix = url.startsWith(fallbackOrigin) ? fallbackOrigin : base;
        let mediaUrl = `${prefix}${data.matched.url}`;
        if (prefix !== '' && bootToken) {
          mediaUrl += `${mediaUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(bootToken)}`;
        }
        return {
          mediaUrl,
          fileName: data.matched.name,
          isAnimated: Boolean(data.matched.isAnimated),
        };
      }
      if (data.ok) {
        return null;
      }
    } catch {
      // Try next URL or MCP fallback
    }
  }

  if (mcpStickerLoader) {
    try {
      const res = await mcpStickerLoader(query);
      if (res?.dataUrl && res.name) {
        return {
          mediaUrl: res.dataUrl,
          fileName: res.name,
          isAnimated: Boolean(res.isAnimated),
        };
      }
    } catch {
      // Graceful fallback
    }
  }

  return null;
}
