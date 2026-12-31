import type { ChibiClubMotion } from './chibi-renderer.js';
import type { CrossPetPose } from './crosspet-sprites.js';
import { DOLLHOUSE_BOUNDS } from './dollhouse-scene.js';
import { getFeatheredBackdropCanvas } from './studio-backdrop.js';
import { tx } from './i18n.js';

export interface ExtraFloorSlot {
  x: number;
  y: number;
  facingLeft: boolean;
  badge: string;
  pose: CrossPetPose;
  isSleeping?: boolean;
  sleepTiltRad?: number;
  isSwing?: boolean;
  hideShadow?: boolean;
  spriteHeight?: number;
}

export interface ExtraFloorMotionOptions {
  isHovered?: boolean;
  dormReaction?: {
    kind: 'coaxed' | 'snooze' | 'waking' | 'supervised';
    elapsedMs: number;
    bubbleText: string;
  } | null;
}

export const ROOF_RETURN_PORTAL = {
  x: -175,
  y: -448,
  w: 350,
  h: 34,
} as const;

export const DORM_RETURN_PORTAL = {
  x: -175,
  y: -448,
  w: 350,
  h: 34,
} as const;

// Tightened upper-fixture portals so lower-floor actors standing beside the mirror/cabinet are never swallowed
export const DORM_WARDROBE_PORTAL = {
  x: -468,
  y: 112,
  w: 96,
  h: 148,
} as const;

export const DORM_SOUVENIR_PORTAL = {
  x: 246,
  y: 100,
  w: 204,
  h: 152,
} as const;

export const ROOF_SLOTS: ExtraFloorSlot[] = [
  { x: -46, y: 140, facingLeft: false, badge: '🔭 看星星', pose: 'thinking', spriteHeight: 72 },
  { x: 176, y: 218, facingLeft: true, badge: '🧺 野餐茶会', pose: 'happy', spriteHeight: 74 },
  { x: -292, y: 222, facingLeft: false, badge: '🍰 甜品下午茶', pose: 'hum', spriteHeight: 74 },
  {
    x: 348,
    y: 140,
    facingLeft: true,
    badge: '🌿 荡秋千',
    pose: 'stretch',
    spriteHeight: 68,
    isSwing: true,
    hideShadow: true,
  },
  { x: -116, y: 266, facingLeft: false, badge: '🌸 数云朵', pose: 'idle', spriteHeight: 76 },
  { x: 32, y: 268, facingLeft: true, badge: '🍃 吹微风', pose: 'proud', spriteHeight: 76 },
  { x: -396, y: 274, facingLeft: true, badge: '🪴 照看花草', pose: 'delegating', spriteHeight: 76 },
  { x: 404, y: 248, facingLeft: false, badge: '💧 喷泉许愿', pose: 'happy', spriteHeight: 76 },
  { x: -222, y: 294, facingLeft: false, badge: '☁️ 屋顶派对', pose: 'happy', spriteHeight: 76 },
  { x: 114, y: 302, facingLeft: true, badge: '✨ 晒太阳', pose: 'hum', spriteHeight: 76 },
  { x: 268, y: 292, facingLeft: true, badge: '📖 天台听风读书', pose: 'reading', spriteHeight: 76 },
];

export const DORM_SLOTS: ExtraFloorSlot[] = [
  // Upper floor: 5 pastel single beds calibrated to exact 1px pillow centers in center-outward fill order (Bed 3 → 2 → 4 → 1 → 5)
  { x: -1, y: -56, facingLeft: false, badge: '💤 星梦好眠', pose: 'sleeping', isSleeping: true, sleepTiltRad: -0.155, hideShadow: true, spriteHeight: 96 },
  { x: -187, y: -56, facingLeft: false, badge: '💤 呼呼大睡', pose: 'sleeping', isSleeping: true, sleepTiltRad: 0.145, hideShadow: true, spriteHeight: 96 },
  { x: 184, y: -56, facingLeft: false, badge: '💤 赖床五分钟', pose: 'sleeping', isSleeping: true, sleepTiltRad: 0.145, hideShadow: true, spriteHeight: 96 },
  { x: -384, y: -56, facingLeft: false, badge: '💤 香甜午睡', pose: 'sleeping', isSleeping: true, sleepTiltRad: -0.155, hideShadow: true, spriteHeight: 96 },
  { x: 382, y: -56, facingLeft: false, badge: '💤 梦游星海', pose: 'sleeping', isSleeping: true, sleepTiltRad: -0.155, hideShadow: true, spriteHeight: 96 },
  // Lower floor: wardrobe mirror rug, blue & lavender beanbags (clearing coffee table!), souvenir gallery
  { x: -334, y: 304, facingLeft: true, badge: '👗 对镜试衣', pose: 'proud', spriteHeight: 76 },
  { x: -116, y: 300, facingLeft: false, badge: '☕ 热可可夜话', pose: 'happy', spriteHeight: 74 },
  { x: 118, y: 300, facingLeft: true, badge: '🧸 睡衣派对', pose: 'hum', spriteHeight: 74 },
  { x: 318, y: 306, facingLeft: false, badge: '🏆 欣赏纪念柜', pose: 'thinking', spriteHeight: 76 },
  { x: -244, y: 304, facingLeft: false, badge: '🎀 挑蝴蝶结', pose: 'stretch', spriteHeight: 76 },
  { x: 218, y: 304, facingLeft: true, badge: '📖 睡前闲读', pose: 'reading', spriteHeight: 76 },
];

function hitRect(
  rect: { x: number; y: number; w: number; h: number },
  worldX: number,
  worldY: number,
): boolean {
  return (
    worldX >= rect.x &&
    worldX <= rect.x + rect.w &&
    worldY >= rect.y &&
    worldY <= rect.y + rect.h
  );
}

export function hitTestRoofReturnPortal(worldX: number, worldY: number): boolean {
  return hitRect(ROOF_RETURN_PORTAL, worldX, worldY);
}

export function hitTestDormReturnPortal(worldX: number, worldY: number): boolean {
  return hitRect(DORM_RETURN_PORTAL, worldX, worldY);
}

export function hitTestDormWardrobePortal(worldX: number, worldY: number): boolean {
  return hitRect(DORM_WARDROBE_PORTAL, worldX, worldY);
}

export function hitTestDormSouvenirPortal(worldX: number, worldY: number): boolean {
  return hitRect(DORM_SOUVENIR_PORTAL, worldX, worldY);
}

/**
 * Assigns each actor in `orderedKeys` to a slot index, honoring manual drag-drop overrides first
 * so dragged actors stay where the boss put them without colliding with others.
 */
export function assignExtraFloorSlots(
  orderedKeys: string[],
  slots: ExtraFloorSlot[],
  manualOverrides?: Map<string, number>,
): Map<string, number> {
  const result = new Map<string, number>();
  const used = new Set<number>();

  if (manualOverrides) {
    for (const key of orderedKeys) {
      const idx = manualOverrides.get(key);
      if (idx !== undefined && idx >= 0 && idx < slots.length && !used.has(idx)) {
        result.set(key, idx);
        used.add(idx);
      }
    }
  }

  for (let i = 0; i < orderedKeys.length; i += 1) {
    const key = orderedKeys[i];
    if (result.has(key)) continue;
    let chosen = i % slots.length;
    if (used.has(chosen)) {
      const open = slots.findIndex((_, idx) => !used.has(idx));
      if (open >= 0) chosen = open;
    }
    result.set(key, chosen);
    used.add(chosen);
  }

  return result;
}

export function hitTestExtraFloorSlot(
  slots: ExtraFloorSlot[],
  worldX: number,
  worldY: number,
): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < slots.length; i += 1) {
    const s = slots[i];
    const targetY = s.isSleeping ? s.y - 34 : s.y - 18;
    const d = Math.hypot(worldX - s.x, worldY - targetY);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function getRoofActorPlacement(
  orderedKeys: string[],
  actorKey: string,
  manualOverrides?: Map<string, number>,
): ExtraFloorSlot | null {
  const map = assignExtraFloorSlots(orderedKeys, ROOF_SLOTS, manualOverrides);
  const idx = map.get(actorKey);
  if (idx === undefined) return null;
  return ROOF_SLOTS[idx];
}

export function getDormActorPlacement(
  orderedKeys: string[],
  actorKey: string,
  manualOverrides?: Map<string, number>,
): ExtraFloorSlot | null {
  const map = assignExtraFloorSlots(orderedKeys, DORM_SLOTS, manualOverrides);
  const idx = map.get(actorKey);
  if (idx === undefined) return null;
  return DORM_SLOTS[idx];
}

/** Shared motion helper for Pass 2 (sprite) & Pass 3 (overlay) so nameplates never jitter out of sync. */
export function computeExtraFloorMotion(
  slot: ExtraFloorSlot,
  nowMs: number,
  phaseOffsetMs: number,
  reducedMotion: boolean,
  options?: ExtraFloorMotionOptions,
): ChibiClubMotion {
  const rx = options?.dormReaction ?? null;
  if (slot.isSleeping) {
    const spriteHeight = slot.spriteHeight ?? 96;
    const baseTilt = slot.sleepTiltRad ?? -0.155;
    const breathe = reducedMotion ? 0 : Math.sin((nowMs + phaseOffsetMs) * ((Math.PI * 2) / 4100));
    const quiltClip = { centerY: slot.y - 30, edgeY: slot.y - 24 };

    if (rx?.kind === 'coaxed') {
      return {
        poseOverride: rx.elapsedMs < 1800 ? 'coaxed' : 'forgiven',
        offsetX: 0,
        offsetY: reducedMotion ? 0 : -Math.abs(Math.sin(nowMs * 0.009)) * 2.2,
        tiltRad: baseTilt * 0.55,
        tiltPivotRatio: 0.58,
        scaleX: 1,
        scaleY: 1,
        hideShadow: true,
        seatedClipY: quiltClip.centerY,
        quiltClip,
        nameplateOffsetY: 36,
        isDormBed: true,
        dormReaction: rx,
        spriteHeight,
      };
    }

    if (rx?.kind === 'snooze') {
      return {
        poseOverride: rx.elapsedMs < 1400 ? 'happy' : 'sleeping',
        offsetX: 0,
        offsetY: reducedMotion ? 2 : 2.5 - ((breathe + 1) * 0.5) * 1.8,
        tiltRad: baseTilt,
        tiltPivotRatio: 0.58,
        scaleX: 1,
        scaleY: 1,
        hideShadow: true,
        seatedClipY: quiltClip.centerY,
        quiltClip,
        nameplateOffsetY: 36,
        isDormBed: true,
        dormReaction: rx,
        spriteHeight,
      };
    }

    if (rx?.kind === 'waking' || rx?.kind === 'supervised') {
      return {
        poseOverride:
          rx.kind === 'waking'
            ? rx.elapsedMs < 650
              ? 'surprised'
              : 'dizzy'
            : 'surprised',
        offsetX: 0,
        offsetY: reducedMotion ? -6 : -8 - Math.abs(Math.sin(rx.elapsedMs * 0.015)) * 5,
        tiltRad: reducedMotion ? 0 : Math.sin(rx.elapsedMs * 0.03) * 0.07,
        tiltPivotRatio: 0.58,
        scaleX: 1.05,
        scaleY: 1.05,
        hideShadow: true,
        nameplateOffsetY: 36,
        isDormBed: true,
        dormReaction: rx,
        spriteHeight,
      };
    }

    if (options?.isHovered) {
      return {
        poseOverride: 'surprised',
        offsetX: 0,
        offsetY: reducedMotion ? -4 : -7,
        tiltRad: 0,
        tiltPivotRatio: 0.58,
        scaleX: 1.06,
        scaleY: 1.06,
        hideShadow: true,
        nameplateOffsetY: 36,
        isDormBed: true,
        isDormHoverPeek: true,
        spriteHeight,
      };
    }

    return {
      poseOverride: slot.pose,
      offsetX: 0,
      offsetY: reducedMotion ? 0 : -((breathe + 1) * 0.5) * 2.2,
      tiltRad: baseTilt,
      tiltPivotRatio: 0.58,
      scaleX: reducedMotion ? 1 : 1 + breathe * 0.012,
      scaleY: reducedMotion ? 1 : 1 - breathe * 0.016,
      hideShadow: true,
      seatedClipY: quiltClip.centerY,
      quiltClip,
      nameplateOffsetY: 36,
      isDormBed: true,
      spriteHeight,
    };
  }
  if (slot.isSwing) {
    const sway = reducedMotion ? 0 : Math.sin(nowMs * 0.0024 + phaseOffsetMs);
    return {
      poseOverride: rx?.kind === 'coaxed' ? (rx.elapsedMs < 1800 ? 'coaxed' : 'forgiven') : slot.pose,
      offsetX: sway * 4.5,
      offsetY: reducedMotion ? 0 : -Math.abs(sway) * 2.5,
      tiltRad: sway * 0.075,
      scaleX: 1,
      scaleY: 1,
      hideShadow: true,
      dormReaction: rx,
      spriteHeight: slot.spriteHeight ?? 68,
    };
  }
  return {
    poseOverride: rx?.kind === 'coaxed' ? (rx.elapsedMs < 1800 ? 'coaxed' : 'forgiven') : slot.pose,
    offsetX: 0,
    offsetY: reducedMotion ? 0 : Math.sin(nowMs * 0.003 + phaseOffsetMs) * 1.4,
    tiltRad: 0,
    scaleX: 1,
    scaleY: 1,
    hideShadow: slot.hideShadow,
    dormReaction: rx,
    spriteHeight: slot.spriteHeight ?? 74,
  };
}

function drawTopReturnPill(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  arrow: '⬆' | '⬇',
  liveUpstairsCount: number,
  isHover: boolean,
): void {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.fillStyle = isHover ? '#FFF2E6' : 'rgba(255, 249, 238, 0.95)';
  ctx.strokeStyle = isHover ? '#E07A5F' : '#C98A3A';
  ctx.lineWidth = isHover ? 2.2 : 1.5;
  ctx.shadowColor = isHover ? 'rgba(224, 122, 95, 0.45)' : 'rgba(61, 44, 33, 0.25)';
  ctx.shadowBlur = isHover ? 12 : 6;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.font = '800 12px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = '#4A3525';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const suffix =
    liveUpstairsCount > 0
      ? tx(`（🟢 主楼 ${liveUpstairsCount} 人工作中）`, ` (🟢 ${liveUpstairsCount} live)`)
      : tx('（点击返回主楼）', ' (Click to return)');
  ctx.fillText(`${arrow} 🏛️ ${tx('返回星愿浮岛主楼', 'Return to Main Studio')}${suffix}`, cx, cy + 0.5);
  ctx.restore();
}

function drawDormHotspotHint(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  label: string,
  accent: string,
  isHover: boolean,
): void {
  ctx.save();
  if (isHover) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.fillStyle = 'rgba(255, 248, 224, 0.16)';
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 18);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const cx = rect.x + rect.w / 2;
  const by = rect.y - 12;
  ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const tw = ctx.measureText(label).width + 18;
  ctx.fillStyle = isHover ? accent : 'rgba(255, 249, 238, 0.92)';
  ctx.strokeStyle = isHover ? '#FFFDF9' : accent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - tw / 2, by - 11, tw, 22, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isHover ? '#FFFFFF' : '#4A3525';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, by + 0.5);
  ctx.restore();
}

export function renderRoofScene(
  ctx: CanvasRenderingContext2D,
  isNight: boolean,
  nowMs: number,
  reducedMotion: boolean,
  backdropImg: HTMLImageElement | null,
  liveUpstairsCount: number,
  isHoveringReturn: boolean,
): void {
  ctx.save();
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      getFeatheredBackdropCanvas(backdropImg, 0.06),
      DOLLHOUSE_BOUNDS.x,
      DOLLHOUSE_BOUNDS.y,
      DOLLHOUSE_BOUNDS.width,
      DOLLHOUSE_BOUNDS.height,
    );
  } else {
    const g = ctx.createLinearGradient(0, -480, 0, 480);
    if (isNight) {
      g.addColorStop(0, '#1D224D');
      g.addColorStop(1, '#58568C');
    } else {
      g.addColorStop(0, '#98CFEE');
      g.addColorStop(1, '#DDEFD2');
    }
    ctx.fillStyle = g;
    ctx.fillRect(DOLLHOUSE_BOUNDS.x, DOLLHOUSE_BOUNDS.y, DOLLHOUSE_BOUNDS.width, DOLLHOUSE_BOUNDS.height);
  }

  // Ambient drifting flower petals (day) or glowing fireflies (night)
  if (!reducedMotion) {
    for (let i = 0; i < 12; i += 1) {
      const seed = i * 97.3;
      const px = ((seed * 13 + nowMs * (isNight ? 0.014 : 0.022)) % 1320) - 660;
      const py = isNight
        ? -120 + Math.sin(nowMs * 0.0018 + i) * 140 + (i % 4) * 70
        : ((nowMs * 0.03 + seed * 17) % 680) - 320;
      if (isNight) {
        const a = 0.35 + 0.55 * Math.abs(Math.sin(nowMs * 0.003 + i));
        ctx.fillStyle = `rgba(255, 240, 165, ${a})`;
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(nowMs * 0.002 + i);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 198, 212, 0.85)' : 'rgba(255, 232, 238, 0.8)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawTopReturnPill(ctx, ROOF_RETURN_PORTAL, '⬇', liveUpstairsCount, isHoveringReturn);
  ctx.restore();
}

export function renderDormScene(
  ctx: CanvasRenderingContext2D,
  isNight: boolean,
  nowMs: number,
  reducedMotion: boolean,
  backdropImg: HTMLImageElement | null,
  liveUpstairsCount: number,
  hoverTarget: 'return' | 'wardrobe' | 'souvenir' | null,
): void {
  ctx.save();
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      getFeatheredBackdropCanvas(backdropImg, 0.06),
      DOLLHOUSE_BOUNDS.x,
      DOLLHOUSE_BOUNDS.y,
      DOLLHOUSE_BOUNDS.width,
      DOLLHOUSE_BOUNDS.height,
    );
  } else {
    ctx.fillStyle = isNight ? '#2B2848' : '#F4E6D4';
    ctx.fillRect(DOLLHOUSE_BOUNDS.x, DOLLHOUSE_BOUNDS.y, DOLLHOUSE_BOUNDS.width, DOLLHOUSE_BOUNDS.height);
  }

  // Soft warm glow halos on the bedside moon lamps at night
  if (isNight) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const pulse = reducedMotion ? 0.2 : 0.17 + 0.05 * Math.sin(nowMs * 0.003);
    for (const bx of [-314, -104, 104, 314]) {
      const grad = ctx.createRadialGradient(bx, -102, 4, bx, -102, 68);
      grad.addColorStop(0, `rgba(255, 226, 150, ${pulse})`);
      grad.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, -102, 68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Interactive mirror & souvenir cabinet affordances
  drawDormHotspotHint(ctx, DORM_WARDROBE_PORTAL, tx('👗 点击换装衣橱', '👗 Open Wardrobe'), '#C07AA8', hoverTarget === 'wardrobe');
  drawDormHotspotHint(ctx, DORM_SOUVENIR_PORTAL, tx('📖 浮岛纪念册', '📖 Souvenir Book'), '#C98A3A', hoverTarget === 'souvenir');
  drawTopReturnPill(ctx, DORM_RETURN_PORTAL, '⬆', liveUpstairsCount, hoverTarget === 'return');
  ctx.restore();
}
