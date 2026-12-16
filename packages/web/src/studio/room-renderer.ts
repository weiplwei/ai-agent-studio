import type { DayNightMode, OfficeTheme } from '@studio/shared';
import {
  GLASS_PARTITIONS,
  MAP_COLS,
  MAP_ROWS,
  ROOMS,
  TILE_H,
  TILE_W,
  tileToScreen,
  type FurnitureItem,
  type GlassPartition,
  type RoomRect,
} from './iso-map.js';
import { resolveTimePhase } from './atmosphere.js';

const THEME_PALETTES: Record<
  OfficeTheme,
  {
    plankA: string;
    plankB: string;
    plankC: string;
    seam: string;
    wallBrick: string;
    wallBrickShade: string;
    wallIndigo: string;
    wallIndigoShade: string;
    trim: string;
  }
> = {
  warm_oak: {
    plankA: '#ECCD9B',
    plankB: '#E6C38E',
    plankC: '#F0D5A8',
    seam: 'rgba(145, 98, 52, 0.19)',
    wallBrick: '#C96A55',
    wallBrickShade: '#A9523F',
    wallIndigo: '#5B62B3',
    wallIndigoShade: '#444B96',
    trim: '#6D4C36',
  },
  mint_studio: {
    plankA: '#DFECE1',
    plankB: '#D4E4D7',
    plankC: '#E7F1E8',
    seam: 'rgba(76, 118, 93, 0.16)',
    wallBrick: '#6BA38F',
    wallBrickShade: '#518573',
    wallIndigo: '#547AA5',
    wallIndigoShade: '#3E5E84',
    trim: '#4A6857',
  },
  sunset_loft: {
    plankA: '#E9C5A5',
    plankB: '#E1B996',
    plankC: '#F0D0B3',
    seam: 'rgba(138, 84, 52, 0.2)',
    wallBrick: '#C45B4B',
    wallBrickShade: '#9B4335',
    wallIndigo: '#6F5091',
    wallIndigoShade: '#533970',
    trim: '#5A3A2E',
  },
};

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.lineTo(cx, cy + h);
  ctx.lineTo(cx - w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  height: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor?: string,
): void {
  const topY = cy - height;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, topY + h / 2);
  ctx.lineTo(cx, topY + h);
  ctx.lineTo(cx, cy + h);
  ctx.lineTo(cx - w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, topY + h);
  ctx.lineTo(cx + w / 2, topY + h / 2);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.lineTo(cx, cy + h);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  drawIsoDiamond(ctx, cx, topY, w, h, topColor, strokeColor);
}

// Offscreen static floor/walls/sunlight cache for crisp 60FPS performance
let cachedLayerKey = '';
let cachedLayerCanvas: HTMLCanvasElement | null = null;
const CACHE_ORIGIN_X = 900;
const CACHE_ORIGIN_Y = 120;
const CACHE_W = 1900;
const CACHE_H = 1050;

function getOrBuildStaticLayer(
  theme: OfficeTheme,
  dayNightMode: DayNightMode,
  showDecorProps: boolean,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const phase = resolveTimePhase(dayNightMode);
  const key = `${theme}:${phase}:${showDecorProps ? 1 : 0}`;
  if (cachedLayerCanvas && cachedLayerKey === key) {
    return cachedLayerCanvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = CACHE_W;
  canvas.height = CACHE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.translate(CACHE_ORIGIN_X, CACHE_ORIGIN_Y);
  const pal = THEME_PALETTES[theme];

  const roomLookup = new Map<string, RoomRect>();
  for (const r of ROOMS) {
    for (let x = r.x; x < r.x + r.w; x++) {
      for (let y = r.y; y < r.y + r.h; y++) {
        roomLookup.set(`${x},${y}`, r);
      }
    }
  }

  // 1. Floor tiles: honey oak planks across main rooms, slate in devops/qa, checkered tile in lounge
  for (let ty = 0; ty < MAP_ROWS; ty++) {
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const { x, y } = tileToScreen(tx, ty);
      const room = roomLookup.get(`${tx},${ty}`);
      const hash = (tx * 7 + ty * 13) % 3;
      let fill = hash === 0 ? pal.plankA : hash === 1 ? pal.plankB : pal.plankC;

      if (room?.id === 'lounge') {
        fill = (tx + ty) % 2 === 0 ? '#F4EFE4' : '#D5E5CC';
      } else if (room?.id === 'devops' || room?.id === 'qa') {
        fill = (tx + ty) % 2 === 0 ? '#DCE4EC' : '#D2DCE6';
      } else if (room?.id === 'design') {
        fill = (tx + ty) % 2 === 0 ? '#F6E8EC' : '#EFE0E5';
      }

      drawIsoDiamond(ctx, x, y, TILE_W, TILE_H, fill, pal.seam);

      // Subtle wood plank seam diagonal highlight on main wood floors
      if (!room || (room.id !== 'lounge' && room.id !== 'devops' && room.id !== 'qa')) {
        ctx.strokeStyle = 'rgba(255, 250, 235, 0.25)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - TILE_W * 0.22, y + TILE_H * 0.35);
        ctx.lineTo(x + TILE_W * 0.22, y + TILE_H * 0.65);
        ctx.stroke();
      }
    }
  }

  // 2. Woven department rugs with double stitched border
  for (const room of ROOMS) {
    if (!room.rugColor) continue;
    const rx = room.x + 1.2;
    const ry = room.y + 1.2;
    const rw = Math.max(2, room.w - 2.4);
    const rh = Math.max(2, room.h - 2.4);
    const p0 = tileToScreen(rx, ry);
    const p1 = tileToScreen(rx + rw, ry);
    const p2 = tileToScreen(rx + rw, ry + rh);
    const p3 = tileToScreen(rx, ry + rh);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y + TILE_H / 2);
    ctx.lineTo(p1.x, p1.y + TILE_H / 2);
    ctx.lineTo(p2.x, p2.y + TILE_H / 2);
    ctx.lineTo(p3.x, p3.y + TILE_H / 2);
    ctx.closePath();
    ctx.fillStyle = room.rugColor;
    ctx.globalAlpha = 0.42;
    ctx.fill();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#FFF9EE';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Tall isometric studio back walls (brick left wing + indigo creative right wing)
  const wallH = 44;
  for (let tx = 0; tx < MAP_COLS; tx++) {
    const p = tileToScreen(tx, 0);
    const isCreativeWing = tx >= 22;
    const topC = isCreativeWing ? pal.wallIndigo : pal.wallBrick;
    const shadeC = isCreativeWing ? pal.wallIndigoShade : pal.wallBrickShade;
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, wallH, '#FAF0E1', shadeC, topC);

    // Brick / pixel-art wall accent courses
    ctx.fillStyle = isCreativeWing ? 'rgba(255,255,255,0.12)' : 'rgba(92, 36, 28, 0.16)';
    if (tx % 2 === 0) {
      ctx.fillRect(p.x + 2, p.y - 28, 10, 4);
      ctx.fillRect(p.x + 8, p.y - 16, 10, 4);
    }
    // Baseboard trim
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, 5, '#8B6242', pal.trim, '#755237');
  }

  for (let ty = 1; ty < MAP_ROWS; ty++) {
    const p = tileToScreen(0, ty);
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, wallH, '#FAF0E1', pal.wallBrickShade, pal.wallBrick);
    ctx.fillStyle = 'rgba(92, 36, 28, 0.16)';
    if (ty % 2 === 0) {
      ctx.fillRect(p.x - 14, p.y - 26, 10, 4);
      ctx.fillRect(p.x - 8, p.y - 14, 10, 4);
    }
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, 5, '#8B6242', pal.trim, '#755237');
  }

  // 4. Multi-pane tall studio windows + diagonal sunlight beams / warm night glow
  if (showDecorProps) {
    const isNight = phase === 'night';
    const windowSky = isNight ? '#1D2B4A' : phase === 'sunset' ? '#F6B88D' : '#BEE6FA';
    const beamColor = isNight ? 'rgba(255, 224, 150, 0.08)' : phase === 'sunset' ? 'rgba(255, 196, 130, 0.18)' : 'rgba(255, 252, 224, 0.19)';

    // Back-right windows (along ty = 0)
    for (const wx of [4, 14, 26, 31]) {
      const wp = tileToScreen(wx, 0);
      ctx.save();
      ctx.fillStyle = windowSky;
      ctx.strokeStyle = '#333C4A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wp.x - 14, wp.y - 34);
      ctx.lineTo(wp.x + 18, wp.y - 19);
      ctx.lineTo(wp.x + 18, wp.y + 4);
      ctx.lineTo(wp.x - 14, wp.y - 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Window mullions
      ctx.beginPath();
      ctx.moveTo(wp.x + 2, wp.y - 26.5);
      ctx.lineTo(wp.x + 2, wp.y - 3.5);
      ctx.moveTo(wp.x - 14, wp.y - 22.5);
      ctx.lineTo(wp.x + 18, wp.y - 7.5);
      ctx.stroke();

      // Cast sunlight / moonlight pool onto floor
      ctx.fillStyle = beamColor;
      ctx.beginPath();
      ctx.moveTo(wp.x - 14, wp.y + 8);
      ctx.lineTo(wp.x + 18, wp.y + 23);
      ctx.lineTo(wp.x - 18, wp.y + 62);
      ctx.lineTo(wp.x - 50, wp.y + 47);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Back-left windows (along tx = 0)
    for (const wy of [4, 12, 21]) {
      const wp = tileToScreen(0, wy);
      ctx.save();
      ctx.fillStyle = windowSky;
      ctx.strokeStyle = '#333C4A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wp.x - 18, wp.y - 19);
      ctx.lineTo(wp.x + 14, wp.y - 34);
      ctx.lineTo(wp.x + 14, wp.y - 11);
      ctx.lineTo(wp.x - 18, wp.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(wp.x - 2, wp.y - 26.5);
      ctx.lineTo(wp.x - 2, wp.y - 3.5);
      ctx.stroke();

      ctx.fillStyle = beamColor;
      ctx.beginPath();
      ctx.moveTo(wp.x - 18, wp.y + 16);
      ctx.lineTo(wp.x + 14, wp.y + 1);
      ctx.lineTo(wp.x + 54, wp.y + 42);
      ctx.lineTo(wp.x + 22, wp.y + 57);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Framed pixel-art posters on indigo creative wall
    for (const px of [23, 29]) {
      const pp = tileToScreen(px, 0);
      ctx.save();
      ctx.fillStyle = '#FFE8A3';
      ctx.strokeStyle = '#2B2D42';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pp.x - 8, pp.y - 32);
      ctx.lineTo(pp.x + 8, pp.y - 24);
      ctx.lineTo(pp.x + 8, pp.y - 10);
      ctx.lineTo(pp.x - 8, pp.y - 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E07A5F';
      ctx.fillRect(pp.x - 3, pp.y - 24, 6, 6);
      ctx.restore();
    }
  }

  cachedLayerKey = key;
  cachedLayerCanvas = canvas;
  return canvas;
}

export function renderStudioFloor(
  ctx: CanvasRenderingContext2D,
  theme: OfficeTheme,
  dayNightMode: DayNightMode,
  showDecorProps: boolean,
  activeRooms: Set<string>,
  nowMs: number,
): void {
  const staticCanvas = getOrBuildStaticLayer(theme, dayNightMode, showDecorProps);
  if (staticCanvas) {
    ctx.drawImage(staticCanvas, -CACHE_ORIGIN_X, -CACHE_ORIGIN_Y);
  }

  // Dynamic glowing room outline when an agent is active in that room
  for (const room of ROOMS) {
    if (!activeRooms.has(room.id)) continue;
    const c0 = tileToScreen(room.x, room.y);
    const c1 = tileToScreen(room.x + room.w, room.y);
    const c2 = tileToScreen(room.x + room.w, room.y + room.h);
    const c3 = tileToScreen(room.x, room.y + room.h);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(c0.x, c0.y);
    ctx.lineTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.closePath();
    ctx.strokeStyle = room.accent;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }
  void nowMs;
}

/** Sleek industrial charcoal-framed glass partitions between departments */
export function renderGlassPartitionSegment(
  ctx: CanvasRenderingContext2D,
  seg: GlassPartition,
): void {
  const isVerticalInGrid = Math.abs(seg.x1 - seg.x2) < 0.01;
  const start = isVerticalInGrid ? seg.y1 : seg.x1;
  const end = isVerticalInGrid ? seg.y2 : seg.x2;

  const drawSub = (a: number, b: number) => {
    if (b <= a) return;
    const pA = isVerticalInGrid ? tileToScreen(seg.x1, a) : tileToScreen(a, seg.y1);
    const pB = isVerticalInGrid ? tileToScreen(seg.x1, b) : tileToScreen(b, seg.y1);
    const h = 28;

    ctx.save();
    // Glass pane fill
    ctx.fillStyle = 'rgba(165, 216, 242, 0.24)';
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - h);
    ctx.lineTo(pB.x, pB.y - h);
    ctx.lineTo(pB.x, pB.y);
    ctx.lineTo(pA.x, pA.y);
    ctx.closePath();
    ctx.fill();

    // Diagonal glass reflection highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pA.x + (pB.x - pA.x) * 0.25, pA.y + (pB.y - pA.y) * 0.25 - h + 4);
    ctx.lineTo(pA.x + (pB.x - pA.x) * 0.45, pA.y + (pB.y - pA.y) * 0.45 - 4);
    ctx.stroke();

    // Charcoal steel top/bottom frame
    ctx.strokeStyle = '#2E3440';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y - h);
    ctx.lineTo(pB.x, pB.y - h);
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();

    // Vertical mullions every ~2 tiles
    const steps = Math.max(1, Math.round((b - a) / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mx = pA.x + (pB.x - pA.x) * t;
      const my = pA.y + (pB.y - pA.y) * t;
      ctx.beginPath();
      ctx.moveTo(mx, my - h);
      ctx.lineTo(mx, my);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (seg.doorStart !== undefined && seg.doorEnd !== undefined) {
    drawSub(start, seg.doorStart);
    drawSub(seg.doorEnd, end);
  } else {
    drawSub(start, end);
  }
}

export function renderRoomLabels(ctx: CanvasRenderingContext2D, activeRooms: Set<string>): void {
  for (const room of ROOMS) {
    const isHot = activeRooms.has(room.id);
    const labelPos = tileToScreen(room.x + room.w * 0.5, room.y + 0.35);
    ctx.save();
    ctx.font = '700 11px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    const textW = ctx.measureText(room.label).width;
    const pillW = textW + 16;
    const pillH = 20;
    const px = labelPos.x - pillW / 2;
    const py = labelPos.y - 26;
    ctx.fillStyle = isHot ? room.accent : 'rgba(255, 250, 240, 0.94)';
    ctx.strokeStyle = room.accent;
    ctx.lineWidth = 1.6;
    roundRect(ctx, px, py, pillW, pillH, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHot ? '#fff' : '#4a3525';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(room.label, labelPos.x, py + pillH / 2 + 0.5);
    ctx.restore();
  }
}

function drawContactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(61, 44, 33, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSwivelChair(ctx: CanvasRenderingContext2D, x: number, y: number, color = '#334155'): void {
  // Base star + seat + backrest
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x - 5, y + 10, 10, 2);
  drawIsoBox(ctx, x, y + 4, 14, 7, 5, color, '#1E293B', '#334155');
  drawIsoBox(ctx, x + 3, y - 3, 6, 6, 9, color, '#1E293B', '#334155');
}

export function renderFurnitureItem(
  ctx: CanvasRenderingContext2D,
  item: FurnitureItem,
  showDecorProps: boolean,
  isRoomBusy: boolean,
  nowMs: number,
): void {
  if (!showDecorProps && (item.kind === 'arcade' || item.kind === 'pinball' || item.kind === 'plant' || item.kind === 'cat_bed')) {
    return;
  }
  const { x, y } = tileToScreen(item.tx, item.ty);

  switch (item.kind) {
    case 'boss_desk': {
      drawContactShadow(ctx, x, y, 28, 14);
      drawSwivelChair(ctx, x + 6, y - 6, '#9B3B2B');
      drawIsoBox(ctx, x, y, 52, 26, 14, '#B97844', '#855029', '#9E6235');
      // Under-desk cabinet + brass trim
      drawIsoBox(ctx, x - 10, y + 1, 14, 10, 11, '#A66A3B', '#744422', '#8B542C');
      // Dual executive laptop + desk lamp
      drawIsoBox(ctx, x - 3, y - 12, 16, 8, 2, '#475569', '#1E293B', '#334155');
      drawIsoBox(ctx, x - 6, y - 15, 13, 3, 10, '#BAE6FD', '#2563EB', '#3B82F6');
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(x + 14, y - 13, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'desk_dual':
    case 'desk_single': {
      drawContactShadow(ctx, x, y, 24, 12);
      // Ergonomic swivel chair behind desk
      drawSwivelChair(ctx, x + 4, y + 6, '#3B4252');
      // Under-desk PC tower with LED
      drawIsoBox(ctx, x + 13, y + 2, 10, 12, 11, '#334155', '#1E293B', '#283142');
      ctx.fillStyle = isRoomBusy ? '#34D399' : '#60A5FA';
      ctx.fillRect(x + 14, y - 4, 2, 2);
      // Desk surface (white/oak modern studio desk)
      drawIsoBox(ctx, x, y, 42, 21, 12, '#F3EDE2', '#C9BBA8', '#DFD3C3');
      // Monitors with active glowing screens
      const pulse = isRoomBusy ? (Math.sin(nowMs * 0.006 + item.tx) + 1) * 0.5 : 0.25;
      const scrColor = isRoomBusy ? `rgba(103, 232, 249, ${0.75 + pulse * 0.25})` : '#94A3B8';
      drawIsoBox(ctx, x - 6, y - 12, 15, 4, 11, scrColor, '#1E293B', '#334155');
      // Mini code lines on screen
      if (isRoomBusy) {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x - 10, y - 19, 7, 1.5);
        ctx.fillRect(x - 10, y - 16, 5, 1.5);
      }
      if (item.kind === 'desk_dual') {
        drawIsoBox(ctx, x + 8, y - 7, 14, 4, 11, scrColor, '#1E293B', '#334155');
      }
      // Keyboard + coffee mug
      drawIsoBox(ctx, x - 2, y - 4, 12, 5, 1.2, '#475569', '#334155', '#1E293B');
      ctx.fillStyle = '#E07A5F';
      ctx.beginPath();
      ctx.arc(x - 14, y - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'whiteboard': {
      drawContactShadow(ctx, x, y, 18, 6);
      drawIsoBox(ctx, x, y, 38, 8, 28, '#FFFFFF', '#94A3B8', '#CBD5E1');
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(x - 10, y - 22, 6, 5);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(x - 1, y - 20, 7, 5);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(x + 7, y - 23, 5, 5);
      // Diagram connector line
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 14);
      ctx.lineTo(x + 8, y - 11);
      ctx.stroke();
      break;
    }
    case 'bookshelf': {
      drawContactShadow(ctx, x, y, 20, 9);
      drawIsoBox(ctx, x, y, 36, 14, 30, '#8B5E34', '#5C3D22', '#734E2D');
      const colors = ['#E07A5F', '#4EA885', '#F2CC8F', '#4A7C9B', '#E2849B'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = colors[i];
        ctx.fillRect(x - 12 + i * 5, y - 20, 4, 9);
        ctx.fillStyle = colors[(i + 2) % 5];
        ctx.fillRect(x - 12 + i * 5, y - 9, 4, 8);
      }
      break;
    }
    case 'meeting_table': {
      drawContactShadow(ctx, x, y, 34, 17);
      drawIsoBox(ctx, x, y, 66, 33, 12, '#EAD6B5', '#B99A6C', '#D2B588');
      // Conference centerpiece + notebooks
      drawIsoBox(ctx, x - 12, y - 6, 9, 6, 1.5, '#FFFDF8', '#CBD5E1', '#E2E8F0');
      drawIsoBox(ctx, x + 10, y + 1, 9, 6, 1.5, '#FFFDF8', '#CBD5E1', '#E2E8F0');
      ctx.fillStyle = '#4EA885';
      ctx.beginPath();
      ctx.arc(x, y - 4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sofa':
    case 'sofa_corner': {
      drawContactShadow(ctx, x, y, 26, 13);
      const isLeather = item.kind === 'sofa';
      const topC = isLeather ? '#4A5568' : '#7DB399';
      const leftC = isLeather ? '#2D3748' : '#588C73';
      const rightC = isLeather ? '#3B4659' : '#699E85';
      drawIsoBox(ctx, x, y, 48, 22, 10, topC, leftC, rightC);
      drawIsoBox(ctx, x - 6, y - 8, 40, 8, 12, topC, leftC, rightC);
      // Throw pillow
      ctx.fillStyle = '#F4D35E';
      ctx.beginPath();
      ctx.arc(x - 11, y - 8, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'foosball': {
      drawContactShadow(ctx, x, y, 26, 14);
      // Legs + wood cabinet + green pitch + player rods
      drawIsoBox(ctx, x, y, 42, 22, 13, '#2E9F65', '#B97844', '#D29258');
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.6;
      for (const off of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(x - 14, y - 8 + off * 0.5);
        ctx.lineTo(x + 14, y - 14 + off * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(x - 5, y - 12, 3, 3);
      ctx.fillStyle = '#3B82F6';
      ctx.fillRect(x + 4, y - 10, 3, 3);
      break;
    }
    case 'vending_machine': {
      drawContactShadow(ctx, x, y, 16, 9);
      drawIsoBox(ctx, x, y, 24, 15, 36, '#E2E8F0', '#CBD5E1', '#F8FAFC');
      // Illuminated snack glass window
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x + 1, y - 28, 10, 18);
      const snacks = ['#F59E0B', '#EF4444', '#10B981', '#3B82F6'];
      for (let r = 0; r < 3; r++) {
        ctx.fillStyle = snacks[r % snacks.length];
        ctx.fillRect(x + 2, y - 25 + r * 5, 8, 3);
      }
      break;
    }
    case 'pinball': {
      drawContactShadow(ctx, x, y, 18, 10);
      drawIsoBox(ctx, x, y, 26, 16, 16, '#F59E0B', '#B45309', '#D97706');
      drawIsoBox(ctx, x - 4, y - 16, 14, 12, 16, '#38BDF8', '#1D4ED8', '#2563EB');
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(x + 2, y - 12, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'coffee_bar': {
      drawContactShadow(ctx, x, y, 19, 10);
      drawIsoBox(ctx, x, y, 34, 18, 16, '#C59B6D', '#8C6239', '#A67C52');
      drawIsoBox(ctx, x + 2, y - 15, 14, 8, 10, '#4A4E69', '#22223B', '#35384E');
      const steamOffset = (nowMs * 0.015) % 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x + 2, y - 26 - steamOffset, 3, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'water_cooler': {
      drawContactShadow(ctx, x, y, 11, 6);
      drawIsoBox(ctx, x, y, 18, 12, 18, '#F8F9FA', '#CBD5E1', '#E2E8F0');
      drawIsoBox(ctx, x, y - 18, 14, 10, 12, '#90E0EF', '#48CAE4', '#72DDF7');
      break;
    }
    case 'snack_table': {
      drawContactShadow(ctx, x, y, 18, 10);
      drawIsoBox(ctx, x, y, 32, 18, 10, '#F4D35E', '#D4A837', '#E6BF4A');
      ctx.fillStyle = '#E07A5F';
      ctx.beginPath();
      ctx.arc(x - 4, y - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F78C6B';
      ctx.beginPath();
      ctx.arc(x + 5, y - 1, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'plant': {
      drawContactShadow(ctx, x, y, 11, 6);
      drawIsoBox(ctx, x, y, 16, 10, 9, '#D97757', '#A65137', '#BD6245');
      ctx.fillStyle = '#3E9472';
      ctx.beginPath();
      ctx.arc(x, y - 10, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#63C29B';
      ctx.beginPath();
      ctx.arc(x - 6, y - 15, 6.5, 0, Math.PI * 2);
      ctx.arc(x + 6, y - 14, 6.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'server_rack': {
      drawContactShadow(ctx, x, y, 15, 9);
      drawIsoBox(ctx, x, y, 24, 16, 34, '#334155', '#1E293B', '#283142');
      const blink = Math.floor(nowMs / 350) % 2 === 0;
      ctx.fillStyle = blink ? '#34D399' : '#FBBF24';
      ctx.fillRect(x - 5, y - 24, 3, 3);
      ctx.fillStyle = !blink ? '#34D399' : '#60A5FA';
      ctx.fillRect(x + 2, y - 18, 3, 3);
      ctx.fillStyle = '#A78BFA';
      ctx.fillRect(x - 5, y - 12, 3, 3);
      break;
    }
    case 'drawing_board': {
      drawContactShadow(ctx, x, y, 20, 11);
      drawIsoBox(ctx, x, y, 36, 18, 15, '#FFF1F6', '#D49BAE', '#EBB8C8');
      ctx.fillStyle = '#FB923C';
      ctx.fillRect(x - 6, y - 11, 11, 7);
      break;
    }
    case 'qa_rig': {
      drawContactShadow(ctx, x, y, 21, 11);
      drawIsoBox(ctx, x, y, 38, 18, 13, '#CFE8DF', '#86B3A3', '#A7CEBF');
      drawIsoBox(ctx, x, y - 13, 18, 6, 12, isRoomBusy ? '#34D399' : '#94A3B8', '#1E293B', '#334155');
      break;
    }
    case 'arcade': {
      drawContactShadow(ctx, x, y, 14, 9);
      drawIsoBox(ctx, x, y, 22, 16, 30, '#E07A5F', '#9B4833', '#BC5E46');
      drawIsoBox(ctx, x - 2, y - 20, 14, 6, 10, '#FFE66D', '#1E293B', '#334155');
      break;
    }
    case 'cat_bed': {
      ctx.fillStyle = '#F2CC8F';
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D49B4B';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
  }
}

export function renderStudioPet(
  ctx: CanvasRenderingContext2D,
  nowMs: number,
  reducedMotion: boolean,
): void {
  const bob = reducedMotion ? 0 : Math.sin(nowMs * 0.004) * 1.5;
  const patrol = reducedMotion ? 0 : Math.sin(nowMs * 0.0008) * 0.9;
  const pos = tileToScreen(27.5 + patrol, 26.2);
  const x = pos.x;
  const y = pos.y + bob;

  ctx.save();
  ctx.fillStyle = 'rgba(61,44,33,0.18)';
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 8, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F4A261';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 5, y - 4, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 8);
  ctx.lineTo(x - 7, y - 14);
  ctx.lineTo(x - 4, y - 9);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 9);
  ctx.lineTo(x - 1, y - 14);
  ctx.lineTo(x + 1, y - 8);
  ctx.fill();
  ctx.fillStyle = '#2B2D42';
  ctx.beginPath();
  ctx.arc(x - 7, y - 4, 1.1, 0, Math.PI * 2);
  ctx.arc(x - 3, y - 4, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F4A261';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + 6, y);
  ctx.quadraticCurveTo(x + 12, y - 5 + bob * 1.5, x + 10, y - 8);
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
