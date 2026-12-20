import { resolveApiBase, resolveLoopbackFallbackOrigin } from './api-base.js';

export type PetId =
  | 'shiba'
  | 'husky'
  | 'golden'
  | 'ragdoll'
  | 'calico'
  | 'british_blue'
  | 'orange_tabby'
  | 'penguin';

export interface StudioPetDef {
  id: PetId;
  name: string;
  species: string;
  accent: string;
  /** True when the extracted source sprite faces right by default (false for left-facing sprites). */
  defaultFacingRight?: boolean;
  happyLines: string[];
  mainPos: { baseX: number; baseY: number; patrolX: number; speed: number; height: number; phase: number };
  clubPos?: { baseX: number; baseY: number; patrolX: number; speed: number; height: number; phase: number };
  roofPos?: { baseX: number; baseY: number; patrolX: number; speed: number; height: number; phase: number };
  dormPos?: { baseX: number; baseY: number; patrolX: number; speed: number; height: number; phase: number };
  isoTile: { tx: number; ty: number; patrolTx: number; phase: number };
}

export const STUDIO_PETS: StudioPetDef[] = [
  {
    id: 'shiba',
    name: 'Mochi 柴犬',
    species: '柴犬',
    accent: '#E07A5F',
    happyLines: ['汪！Mochi 最喜欢老板摸头啦 ❤️', '尾巴摇成螺旋桨~ 🐾', '嗷呜！今天也元气满满！'],
    mainPos: { baseX: -108, baseY: 412, patrolX: 20, speed: 0.00085, height: 40, phase: 0.2 },
    roofPos: { baseX: -48, baseY: 306, patrolX: 18, speed: 0.00082, height: 38, phase: 0.2 },
    isoTile: { tx: 13.8, ty: 28.8, patrolTx: 0.75, phase: 0.2 },
  },
  {
    id: 'husky',
    name: '雪球 二哈',
    species: '哈士奇',
    accent: '#5B8FB9',
    happyLines: ['呜嗷~ 二哈请求老板贴贴！', '虽然眼神清澈但是超乖的！🐾', '拆家是不可能拆家的汪！'],
    mainPos: { baseX: 168, baseY: 414, patrolX: 18, speed: 0.00095, height: 42, phase: 1.9 },
    roofPos: { baseX: 282, baseY: 306, patrolX: 16, speed: 0.00092, height: 40, phase: 1.9 },
    isoTile: { tx: 16.5, ty: 29.2, patrolTx: 0.85, phase: 1.9 },
  },
  {
    id: 'golden',
    name: '阿金 暖男',
    species: '金毛',
    accent: '#D99B26',
    happyLines: ['金毛贴贴！蹭蹭老板～ ☀️', '叼来一颗小太阳送给你！', '汪汪！大家辛苦啦～'],
    mainPos: { baseX: -48, baseY: 342, patrolX: 10, speed: 0.0007, height: 40, phase: 3.1 },
    clubPos: { baseX: 270, baseY: 356, patrolX: 22, speed: 0.0008, height: 38, phase: 3.1 },
    dormPos: { baseX: -28, baseY: 338, patrolX: 16, speed: 0.00072, height: 38, phase: 3.1 },
    isoTile: { tx: 12.2, ty: 26.8, patrolTx: 0.65, phase: 3.1 },
  },
  {
    id: 'ragdoll',
    name: '奶糖 布偶',
    species: '布偶猫',
    accent: '#E2849B',
    happyLines: ['喵呜~ 呼噜呼噜… 🎀', '蹭蹭老板手指，超粘人～', '蓝眼睛闪闪发光！✨'],
    mainPos: { baseX: 256, baseY: 146, patrolX: 8, speed: 0.00065, height: 36, phase: 4.5 },
    clubPos: { baseX: -274, baseY: -8, patrolX: 16, speed: 0.0007, height: 36, phase: 4.5 },
    dormPos: { baseX: 44, baseY: 338, patrolX: 14, speed: 0.00062, height: 36, phase: 4.5 },
    isoTile: { tx: 15.2, ty: 26.4, patrolTx: 0.55, phase: 4.5 },
  },
  {
    id: 'calico',
    name: '花花 三花猫',
    species: '三花猫',
    accent: '#D98A4E',
    defaultFacingRight: true,
    happyLines: ['喵~ 三花铃铛叮铃铃响！🔔', '咕噜咕噜，蹭蹭老板手心 ❤️', '今天也在架构室监工喵！'],
    mainPos: { baseX: -274, baseY: -46, patrolX: 14, speed: 0.00072, height: 36, phase: 0.9 },
    roofPos: { baseX: -504, baseY: 298, patrolX: 18, speed: 0.0007, height: 36, phase: 0.9 },
    isoTile: { tx: 11.4, ty: 28.4, patrolTx: 0.55, phase: 0.9 },
  },
  {
    id: 'british_blue',
    name: '胖丁 蓝猫',
    species: '英短蓝猫',
    accent: '#7B8FA8',
    defaultFacingRight: false,
    happyLines: ['喵呜… 蝴蝶结歪了吗？🎀', '本喵只是毛蓬，不是胖！', '老板摸摸圆脸蛋～ 🐾'],
    mainPos: { baseX: -282, baseY: 148, patrolX: 12, speed: 0.00055, height: 37, phase: 2.6 },
    dormPos: { baseX: -392, baseY: 338, patrolX: 14, speed: 0.00058, height: 37, phase: 2.6 },
    isoTile: { tx: 17.4, ty: 27.2, patrolTx: 0.45, phase: 2.6 },
  },
  {
    id: 'orange_tabby',
    name: '大橘 橘猫',
    species: '橘猫',
    accent: '#E89643',
    defaultFacingRight: true,
    happyLines: ['大橘为重！老板有小鱼干吗？🐟', '喵哈哈！绿围巾最帅气啦～', '摸一下就原谅你没带罐头！❤️'],
    mainPos: { baseX: 152, baseY: 146, patrolX: 10, speed: 0.00078, height: 37, phase: 5.1 },
    clubPos: { baseX: -356, baseY: 356, patrolX: 16, speed: 0.00072, height: 36, phase: 1.4 },
    dormPos: { baseX: 432, baseY: 338, patrolX: 14, speed: 0.0007, height: 36, phase: 1.4 },
    isoTile: { tx: 14.0, ty: 25.6, patrolTx: 0.6, phase: 5.1 },
  },
  {
    id: 'penguin',
    name: '企鹅 团子',
    species: '企鹅',
    accent: '#5C7C99',
    defaultFacingRight: true,
    happyLines: ['嘎嘎！机房空调好凉快呀～ ❄️', '摇摇摆摆来给老板加油！🧣', '红围巾暖呼呼的！✨'],
    mainPos: { baseX: 274, baseY: 346, patrolX: 14, speed: 0.00088, height: 38, phase: 3.8 },
    clubPos: { baseX: 290, baseY: -12, patrolX: 14, speed: 0.00085, height: 36, phase: 3.8 },
    roofPos: { baseX: 488, baseY: 298, patrolX: 16, speed: 0.00084, height: 38, phase: 3.8 },
    isoTile: { tx: 17.8, ty: 28.8, patrolTx: 0.5, phase: 3.8 },
  },
];

export interface PetRenderInstance {
  def: StudioPetDef;
  x: number;
  y: number;
  facingRight: boolean;
  height: number;
  bob: number;
}

const petCache = new Map<PetId, HTMLImageElement>();
const petStatus = new Map<PetId, 'loading' | 'ok' | 'missing'>();
const retriedLoopback = new Set<PetId>();
const retriedMcp = new Set<PetId>();

export type McpPetLoader = (petId: PetId) => Promise<string | null>;
let mcpPetLoader: McpPetLoader | null = null;

export function registerMcpPetLoader(loader: McpPetLoader | null): void {
  mcpPetLoader = loader;
  if (loader) {
    for (const [id, status] of petStatus.entries()) {
      if (status === 'missing') {
        petStatus.delete(id);
        petCache.delete(id);
        retriedMcp.delete(id);
      }
    }
  }
}

export function getPetSpriteImage(petId: PetId): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const status = petStatus.get(petId);
  if (status === 'missing') return null;

  let img = petCache.get(petId);
  if (!img) {
    img = new Image();
    petStatus.set(petId, 'loading');
    const base = resolveApiBase();
    const loopbackOrigin = resolveLoopbackFallbackOrigin();
    const primaryUrl = `${base}/sprites/pets/${petId}.webp`;
    img.onload = () => {
      petStatus.set(petId, 'ok');
    };
    img.onerror = () => {
      if (!retriedLoopback.has(petId) && !primaryUrl.startsWith(loopbackOrigin)) {
        retriedLoopback.add(petId);
        petStatus.set(petId, 'loading');
        img!.src = `${loopbackOrigin}/sprites/pets/${petId}.webp`;
        return;
      }
      if (mcpPetLoader && !retriedMcp.has(petId)) {
        retriedMcp.add(petId);
        petStatus.set(petId, 'loading');
        mcpPetLoader(petId)
          .then((dataUrl) => {
            if (dataUrl) {
              img!.src = dataUrl;
            } else {
              petStatus.set(petId, 'missing');
            }
          })
          .catch(() => {
            petStatus.set(petId, 'missing');
          });
        return;
      }
      petStatus.set(petId, 'missing');
    };
    img.src = primaryUrl;
    petCache.set(petId, img);
  }

  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function pickPetHappyLine(def: StudioPetDef): string {
  return def.happyLines[Math.floor(Math.random() * def.happyLines.length)];
}

export function getDollhousePetsState(
  mode: 'main' | 'club' | 'roof' | 'dorm',
  nowMs: number,
  reducedMotion: boolean,
): PetRenderInstance[] {
  const out: PetRenderInstance[] = [];
  for (const def of STUDIO_PETS) {
    const cfg =
      mode === 'club'
        ? def.clubPos
        : mode === 'roof'
          ? def.roofPos
          : mode === 'dorm'
            ? def.dormPos
            : def.mainPos;
    if (!cfg) continue;
    const t = nowMs * cfg.speed + cfg.phase;
    const dx = reducedMotion ? 0 : Math.sin(t) * cfg.patrolX;
    const bob = reducedMotion ? 0 : Math.abs(Math.sin(nowMs * 0.0048 + cfg.phase)) * -2;
    const vx = reducedMotion ? 1 : Math.cos(t);
    out.push({
      def,
      x: cfg.baseX + dx,
      y: cfg.baseY,
      facingRight: vx >= 0,
      height: cfg.height,
      bob,
    });
  }
  return out;
}

export function hitTestDollhousePets(
  pets: PetRenderInstance[],
  worldX: number,
  worldY: number,
): PetRenderInstance | null {
  const sorted = [...pets].sort((a, b) => b.y - a.y);
  for (const pet of sorted) {
    const halfW = Math.max(22, pet.height * 0.58);
    if (
      worldX >= pet.x - halfW &&
      worldX <= pet.x + halfW &&
      worldY >= pet.y - pet.height - 8 &&
      worldY <= pet.y + 12
    ) {
      return pet;
    }
  }
  return null;
}

export function renderStudioPetSprite(
  ctx: CanvasRenderingContext2D,
  pet: PetRenderInstance,
  nowMs: number,
  reducedMotion: boolean,
  pettedUntil = 0,
  petBubble: string | null = null,
): void {
  const isPetted = pettedUntil > nowMs;
  const excitedHop =
    isPetted && !reducedMotion ? -Math.abs(Math.sin(nowMs * 0.02)) * 7 : 0;
  const drawY = pet.y + pet.bob + excitedHop;

  ctx.save();
  // Soft oval shadow on floor/grass
  ctx.fillStyle = 'rgba(61, 44, 33, 0.18)';
  ctx.beginPath();
  ctx.ellipse(pet.x, pet.y + 5, pet.height * 0.36, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const img = getPetSpriteImage(pet.def.id);
  if (img) {
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const drawH = pet.height;
    const drawW = drawH * ratio;
    ctx.save();
    ctx.translate(pet.x, drawY + 6);
    // Flip horizontally only when movement direction opposes the sprite's natural facing direction
    const naturalRight = pet.def.defaultFacingRight !== false;
    if (pet.facingRight !== naturalRight) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  } else {
    // Cozy vector fallback while loading
    ctx.fillStyle = pet.def.accent;
    ctx.beginPath();
    ctx.ellipse(pet.x, drawY - 4, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pet.x - 5, drawY - 10, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Petting hearts & cute reaction speech bubble
  if (isPetted) {
    const floatH = reducedMotion ? 6 : ((nowMs * 0.026) % 16);
    ctx.font = '700 12px sans-serif';
    ctx.fillStyle = '#FB7185';
    ctx.textAlign = 'center';
    ctx.fillText('❤️', pet.x - 14, drawY - pet.height + 2 - floatH * 0.6);
    ctx.fillText('💖', pet.x + 15, drawY - pet.height - 2 - ((floatH + 7) % 16) * 0.6);

    if (petBubble) {
      ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      const tw = Math.min(180, Math.max(54, ctx.measureText(petBubble).width + 16));
      const bx = pet.x - tw / 2;
      const by = drawY - pet.height - 28;
      ctx.fillStyle = 'rgba(255, 250, 244, 0.96)';
      ctx.strokeStyle = pet.def.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 20, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5C4330';
      ctx.textBaseline = 'middle';
      ctx.fillText(petBubble, pet.x, by + 10.5, tw - 12);
    }
  }
  ctx.restore();
}
