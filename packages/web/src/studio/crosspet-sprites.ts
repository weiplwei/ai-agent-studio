import type { AgentWorkState, CrossPetCharacterId } from '@studio/shared';

export interface CrossPetMeta {
  id: CrossPetCharacterId;
  label: string;
  roleFit: string;
}

export const CROSSPET_CATALOG: CrossPetMeta[] = [
  { id: 'gemini', label: 'Gemini 娘（猫耳星辰）', roleFit: '总经理 / 总指挥' },
  { id: 'claude-saint', label: 'Claude · 圣殿学者', roleFit: '首席系统架构师' },
  { id: 'deepseek-hoodie', label: 'DeepSeek · 卫衣鲸鱼娘', roleFit: '前端与交互工程师' },
  { id: 'gpt', label: 'GPT · 白龙御姐', roleFit: '后端与核心工程师' },
  { id: 'kimi', label: 'Kimi · 月亮音乐少女', roleFit: '高级情报研究员' },
  { id: 'grok', label: 'Grok · 哥特查证恶魔', roleFit: 'QA 测试工程师' },
  { id: 'glm', label: 'GLM · 黑狐狸女仆', roleFit: '代码与安全审查员' },
  { id: 'gemini-magician', label: 'Gemini · 舞台魔术师', roleFit: 'Q版创意设计师' },
  { id: 'qwen', label: '千问 · 国风千金', roleFit: '文档与知识管理员' },
  { id: 'minimax', label: 'MiniMax · 片场小导演', roleFit: '运维与构建工程师' },
  { id: 'doubao', label: '豆包 · 抱头套小帮手', roleFit: '通用协助 / Subagent' },
];

export type CrossPetPose =
  | 'idle'
  | 'idle-blink'
  | 'idle-2'
  | 'writing'
  | 'reading'
  | 'searching'
  | 'running'
  | 'thinking'
  | 'delegating'
  | 'asking'
  | 'oops'
  | 'happy'
  | 'sleeping'
  | 'bye';

export function resolveCrossPetBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol;
  if (proto === 'http:' || proto === 'https:') {
    return '';
  }
  // Opaque/srcdoc iframe inside Antigravity MCP App
  return 'http://127.0.0.1:4318';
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
): CrossPetPose {
  if (isWalking) return 'running';

  switch (workState) {
    case 'awaiting_approval':
      return 'asking';
    case 'error':
      return 'oops';
    case 'completed':
      return 'happy';
    case 'coding':
      return 'writing';
    case 'reading':
      return 'reading';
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
      if (!isLiveBound && !reducedMotion) {
        const slot = Math.floor(nowMs / 1600) % 12;
        if (slot === 11) return 'sleeping';
        if (slot === 5) return characterId === 'gemini' ? 'idle-2' : 'idle-blink';
      }
      return 'idle';
    }
  }
}

const imageCache = new Map<string, HTMLImageElement>();
const fallbackStatus = new Map<string, 'loading' | 'ok' | 'missing'>();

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
    img.crossOrigin = 'anonymous';
    fallbackStatus.set(key, 'loading');
    img.onload = () => {
      fallbackStatus.set(key, 'ok');
    };
    img.onerror = () => {
      fallbackStatus.set(key, 'missing');
    };
    img.src = getCrossPetSpriteUrl(characterId, pose);
    imageCache.set(key, img);
  }

  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  // If pose is still loading, show already-cached idle sprite if available so poses never flash
  if (pose !== 'idle') {
    const idleImg = imageCache.get(`${characterId}/idle`);
    if (idleImg && idleImg.complete && idleImg.naturalWidth > 0) {
      return idleImg;
    }
  }
  return null;
}
