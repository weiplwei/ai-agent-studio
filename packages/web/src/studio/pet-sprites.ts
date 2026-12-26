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

export type PetArea = 'main' | 'club' | 'roof' | 'dorm';

export interface PetPlacement {
  petId: PetId;
  dhArea?: PetArea;
  dhX?: number;
  dhY?: number;
  dhPatrolX?: number;
  isoTx?: number;
  isoTy?: number;
  areaLabel?: string;
}

export interface PetGrabRenderState {
  active: boolean;
  swingRad: number;
  liftPx: number;
  dizzy: boolean;
  bubbleText?: string | null;
}

export interface PetTreatEffect {
  until: number;
  emoji: string;
}

export interface PetRenderInstance {
  def: StudioPetDef;
  x: number;
  y: number;
  facingRight: boolean;
  height: number;
  bob: number;
  isoTx?: number;
  isoTy?: number;
}

export const PET_PLACEMENTS_STORAGE_KEY = 'ag-studio-pet-placements-v1';

const VALID_PET_IDS = new Set<PetId>(STUDIO_PETS.map((p) => p.id));
const VALID_PET_AREAS = new Set<PetArea>(['main', 'club', 'roof', 'dorm']);

const PET_AREA_DEFAULT_LABELS: Record<PetArea, string> = {
  main: '🏛️ 主楼',
  roof: '☁️ 星愿天台花园',
  club: '🎮 B1 潮玩会所',
  dorm: '🛏️ B2 星梦宿舍',
};

export function getPetAreaLabel(area: PetArea): string {
  return PET_AREA_DEFAULT_LABELS[area];
}

export function getPetTreatMeta(def: StudioPetDef): {
  emoji: string;
  buttonLabel: string;
  lines: string[];
} {
  if (def.id === 'penguin') {
    return {
      emoji: '🐟',
      buttonLabel: '🐟 投喂小银鱼',
      lines: [
        '嘎嘎！小银鱼鲜嫩多汁，超开心～ 🐟',
        '红围巾都要飘起来啦！谢谢老板！✨',
        '吃饱饱继续摇摇摆摆巡逻～',
      ],
    };
  }
  if (def.species.includes('猫')) {
    return {
      emoji: '🐟',
      buttonLabel: '🐟 投喂小鱼干',
      lines: [
        '喵呜！是香喷喷的小鱼干！🐟❤️',
        '呼噜呼噜，今天只给老板贴贴！',
        '一口一个小鱼干，幸福值拉满～ ✨',
      ],
    };
  }
  return {
    emoji: '🦴',
    buttonLabel: '🦴 投喂小肉干',
    lines: [
      '汪汪！小肉干超好吃！尾巴摇不停～ 🦴',
      '咔嚓咔嚓！最喜欢老板啦！❤️',
      '吃饱了就去给正在加班的同事陪班～ 🐾',
    ],
  };
}

export function getPetGrabBubble(def: StudioPetDef, dizzy: boolean): string {
  if (dizzy) {
    return '🌀 晕乎乎啦，老板轻点晃～';
  }
  if (def.id === 'penguin') {
    return `👐 拎起 ${def.name}，小脚扑腾扑腾～`;
  }
  if (def.species.includes('猫')) {
    return `👐 捏住后颈肉，${def.name} 乖乖团成球～`;
  }
  return `👐 抱起 ${def.name} 中，四只爪爪蹬空气～`;
}

export function getDefaultPetFloorPos(
  def: StudioPetDef,
  area: PetArea,
): { baseX: number; baseY: number; patrolX: number; height: number } {
  if (area === 'roof') {
    if (def.roofPos) return def.roofPos;
    return { baseX: 0, baseY: 298, patrolX: 16, height: 37 };
  }
  if (area === 'club') {
    if (def.clubPos) return def.clubPos;
    return { baseX: 0, baseY: 354, patrolX: 16, height: 37 };
  }
  if (area === 'dorm') {
    if (def.dormPos) return def.dormPos;
    return { baseX: 0, baseY: 336, patrolX: 14, height: 37 };
  }
  return def.mainPos;
}

function clampRange(val: number, min: number, max: number): number {
  if (min > max) return (min + max) / 2;
  return Math.max(min, Math.min(max, val));
}

export function clampPetDropPosition(
  area: PetArea,
  worldX: number,
  worldY: number,
  roomRect?: { x: number; y: number; w: number; h: number } | null,
): { x: number; y: number } {
  const safeX = Number.isFinite(worldX) ? worldX : 0;
  const safeY = Number.isFinite(worldY) ? worldY : 0;

  if (area === 'main') {
    if (roomRect) {
      const x = clampRange(safeX, roomRect.x + 26, roomRect.x + roomRect.w - 26);
      const yMin = roomRect.h < 60 ? roomRect.y + 10 : roomRect.y + roomRect.h - 46;
      const yMax = roomRect.h < 60 ? roomRect.y + roomRect.h - 8 : roomRect.y + roomRect.h - 10;
      return { x, y: clampRange(safeY, yMin, yMax) };
    }
    return {
      x: clampRange(safeX, -520, 520),
      y: clampRange(safeY, -160, 435),
    };
  }
  if (area === 'club') {
    return {
      x: clampRange(safeX, -520, 520),
      y: clampRange(safeY, -55, 395),
    };
  }
  if (area === 'roof') {
    return {
      x: clampRange(safeX, -520, 520),
      y: clampRange(safeY, 135, 338),
    };
  }
  return {
    x: clampRange(safeX, -450, 450),
    y: clampRange(safeY, -62, 362),
  };
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function loadPetPlacements(isDemo: boolean): Map<PetId, PetPlacement> {
  const out = new Map<PetId, PetPlacement>();
  if (isDemo) return out;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return out;
    const rawText = window.localStorage.getItem(PET_PLACEMENTS_STORAGE_KEY);
    if (!rawText) return out;
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!VALID_PET_IDS.has(key as PetId)) continue;
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const src = value as Record<string, unknown>;
      const placement: PetPlacement = { petId: key as PetId };
      let hasAny = false;
      if (typeof src.dhArea === 'string' && VALID_PET_AREAS.has(src.dhArea as PetArea)) {
        placement.dhArea = src.dhArea as PetArea;
        hasAny = true;
      }
      if (isFiniteNum(src.dhX)) {
        placement.dhX = src.dhX;
        hasAny = true;
      }
      if (isFiniteNum(src.dhY)) {
        placement.dhY = src.dhY;
        hasAny = true;
      }
      if (isFiniteNum(src.dhPatrolX) && src.dhPatrolX >= 0 && src.dhPatrolX <= 80) {
        placement.dhPatrolX = src.dhPatrolX;
      }
      if (isFiniteNum(src.isoTx)) {
        placement.isoTx = src.isoTx;
        hasAny = true;
      }
      if (isFiniteNum(src.isoTy)) {
        placement.isoTy = src.isoTy;
        hasAny = true;
      }
      if (typeof src.areaLabel === 'string' && src.areaLabel.trim()) {
        placement.areaLabel = src.areaLabel.trim().slice(0, 48);
      }
      if (hasAny) {
        out.set(key as PetId, placement);
      }
    }
  } catch {
    return new Map<PetId, PetPlacement>();
  }
  return out;
}

export function savePetPlacements(
  map: ReadonlyMap<PetId, PetPlacement>,
  isDemo: boolean,
): void {
  if (isDemo) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const obj: Record<string, PetPlacement> = {};
    for (const [id, placement] of map.entries()) {
      if (!VALID_PET_IDS.has(id)) continue;
      obj[id] = placement;
    }
    window.localStorage.setItem(PET_PLACEMENTS_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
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
  mode: PetArea,
  nowMs: number,
  reducedMotion: boolean,
  placements?: ReadonlyMap<PetId, PetPlacement>,
): PetRenderInstance[] {
  const out: PetRenderInstance[] = [];
  for (const def of STUDIO_PETS) {
    const custom = placements?.get(def.id);
    if (custom?.dhArea) {
      // Zero-cloning: a manually relocated pet appears ONLY on its chosen floor.
      if (custom.dhArea !== mode) continue;
      const baseCfg = getDefaultPetFloorPos(def, mode);
      const baseX = isFiniteNum(custom.dhX) ? custom.dhX : baseCfg.baseX;
      const baseY = isFiniteNum(custom.dhY) ? custom.dhY : baseCfg.baseY;
      const patrolX = isFiniteNum(custom.dhPatrolX) ? custom.dhPatrolX : 14;
      const t = nowMs * def.mainPos.speed + def.mainPos.phase;
      const dx = reducedMotion ? 0 : Math.sin(t) * patrolX;
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(nowMs * 0.0048 + def.mainPos.phase)) * -2;
      const vx = reducedMotion ? 1 : Math.cos(t);
      out.push({
        def,
        x: baseX + dx,
        y: baseY,
        facingRight: vx >= 0,
        height: baseCfg.height,
        bob,
      });
      continue;
    }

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

export function getIsometricPetsState(
  nowMs: number,
  reducedMotion: boolean,
  tileToScreenFn: (tx: number, ty: number) => { x: number; y: number },
  placements?: ReadonlyMap<PetId, PetPlacement>,
): PetRenderInstance[] {
  return STUDIO_PETS.map((def) => {
    const custom = placements?.get(def.id);
    const baseTx = isFiniteNum(custom?.isoTx) ? custom.isoTx : def.isoTile.tx;
    const baseTy = isFiniteNum(custom?.isoTy) ? custom.isoTy : def.isoTile.ty;
    const dx = reducedMotion
      ? 0
      : Math.sin(nowMs * 0.0008 + def.isoTile.phase) * def.isoTile.patrolTx;
    const scr = tileToScreenFn(baseTx + dx, baseTy);
    const bob = reducedMotion
      ? 0
      : Math.abs(Math.sin(nowMs * 0.0045 + def.isoTile.phase)) * -1.6;
    const vx = reducedMotion ? 1 : Math.cos(nowMs * 0.0008 + def.isoTile.phase);
    return {
      def,
      x: scr.x,
      y: scr.y,
      facingRight: vx >= 0,
      height: 30,
      bob,
      isoTx: baseTx,
      isoTy: baseTy,
    };
  });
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
  grabState: PetGrabRenderState | null = null,
  treatEffect: PetTreatEffect | null = null,
): void {
  const isGrabbed = Boolean(grabState?.active);
  const isPetted = !isGrabbed && pettedUntil > nowMs;
  const isTreating = !isGrabbed && Boolean(treatEffect && treatEffect.until > nowMs);
  const excitedHop =
    (isPetted || isTreating) && !reducedMotion
      ? -Math.abs(Math.sin(nowMs * (isTreating ? 0.025 : 0.02))) * (isTreating ? 9 : 7)
      : 0;
  const liftPx = isGrabbed ? grabState!.liftPx : 0;
  const drawY = pet.y + (isGrabbed ? 0 : pet.bob) + excitedHop - liftPx;
  const drawH = pet.height;

  ctx.save();
  // Soft oval shadow stays grounded on floor/grass and shrinks/fades while lifted
  ctx.fillStyle = isGrabbed ? 'rgba(61, 44, 33, 0.11)' : 'rgba(61, 44, 33, 0.18)';
  ctx.beginPath();
  ctx.ellipse(
    pet.x,
    pet.y + 5,
    drawH * (isGrabbed ? 0.25 : 0.36),
    isGrabbed ? 3.8 : 5.2,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  const img = getPetSpriteImage(pet.def.id);
  const swingRad = isGrabbed ? grabState!.swingRad : 0;
  const pivotY = drawY + 6 - drawH * 0.72;
  ctx.save();
  if (isGrabbed && Math.abs(swingRad) > 0.001) {
    ctx.translate(pet.x, pivotY);
    ctx.rotate(swingRad);
    ctx.translate(-pet.x, -pivotY);
  }
  if (img) {
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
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
  ctx.restore();

  const drawSpeechBubble = (text: string, yOffset: number) => {
    ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    const tw = Math.min(200, Math.max(54, ctx.measureText(text).width + 16));
    const bx = pet.x - tw / 2;
    const by = yOffset;
    ctx.fillStyle = 'rgba(255, 250, 244, 0.96)';
    ctx.strokeStyle = pet.def.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 20, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5C4330';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pet.x, by + 10.5, tw - 12);
  };

  if (isGrabbed) {
    if (grabState?.dizzy) {
      const spin = reducedMotion ? 0 : nowMs * 0.008;
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫', pet.x + Math.cos(spin) * 16, drawY - drawH - 2 + Math.sin(spin) * 4);
      ctx.fillText('✨', pet.x - Math.cos(spin) * 16, drawY - drawH - 2 - Math.sin(spin) * 4);
    }
    if (grabState?.bubbleText) {
      drawSpeechBubble(grabState.bubbleText, drawY - drawH - 30);
    }
  } else if (isPetted || isTreating) {
    // Petting hearts / floating treat emojis & cute reaction speech bubble
    const floatH = reducedMotion ? 6 : ((nowMs * 0.026) % 16);
    ctx.font = '700 12px sans-serif';
    ctx.fillStyle = '#FB7185';
    ctx.textAlign = 'center';
    ctx.fillText(isTreating && treatEffect ? treatEffect.emoji : '❤️', pet.x - 14, drawY - drawH + 2 - floatH * 0.6);
    ctx.fillText(isTreating ? '💖' : '💖', pet.x + 15, drawY - drawH - 2 - ((floatH + 7) % 16) * 0.6);

    if (petBubble) {
      drawSpeechBubble(petBubble, drawY - drawH - 28);
    }
  }
  ctx.restore();
}
