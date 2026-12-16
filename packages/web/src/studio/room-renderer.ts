import type { OfficeTheme } from '@studio/shared';
import {
  FURNITURE,
  MAP_COLS,
  MAP_ROWS,
  ROOMS,
  TILE_H,
  TILE_W,
  tileToScreen,
  type FurnitureItem,
  type RoomRect,
} from './iso-map.js';

const THEME_FLOOR_BASE: Record<OfficeTheme, { a: string; b: string; wall: string; wallShade: string }> = {
  warm_oak: { a: '#F5E9D6', b: '#EFE0C9', wall: '#D9B99B', wallShade: '#BA9675' },
  mint_studio: { a: '#EDF5EF', b: '#E3EFE7', wall: '#B4D3C2', wallShade: '#8EB3A0' },
  sunset_loft: { a: '#F7E7DA', b: '#F0DCCB', wall: '#D99E82', wallShade: '#B67A60' },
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
): void {
  const topY = cy - height;
  // Left face
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, topY + h / 2);
  ctx.lineTo(cx, topY + h);
  ctx.lineTo(cx, cy + h);
  ctx.lineTo(cx - w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  // Right face
  ctx.beginPath();
  ctx.moveTo(cx, topY + h);
  ctx.lineTo(cx + w / 2, topY + h / 2);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.lineTo(cx, cy + h);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  // Top face
  drawIsoDiamond(ctx, cx, topY, w, h, topColor);
}

export function renderStudioFloor(
  ctx: CanvasRenderingContext2D,
  theme: OfficeTheme,
  showDecorProps: boolean,
  activeRooms: Set<string>,
  nowMs: number,
): void {
  const palette = THEME_FLOOR_BASE[theme];
  const roomLookup = new Map<string, RoomRect>();
  for (const r of ROOMS) {
    for (let x = r.x; x < r.x + r.w; x++) {
      for (let y = r.y; y < r.y + r.h; y++) {
        roomLookup.set(`${x},${y}`, r);
      }
    }
  }

  // Draw isometric grid tiles
  for (let ty = 0; ty < MAP_ROWS; ty++) {
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const { x, y } = tileToScreen(tx, ty);
      const room = roomLookup.get(`${tx},${ty}`);
      const checker = (tx + ty) % 2 === 0;
      const fill = room ? room.floorTint : checker ? palette.a : palette.b;
      drawIsoDiamond(ctx, x, y, TILE_W, TILE_H, fill, 'rgba(130, 100, 75, 0.08)');
    }
  }

  // Draw cozy rugs & room labels
  for (const room of ROOMS) {
    if (room.rugColor) {
      const rx = room.x + 1.5;
      const ry = room.y + 1.5;
      const rw = Math.max(2, room.w - 3);
      const rh = Math.max(2, room.h - 3);
      const p0 = tileToScreen(rx, ry);
      const p1 = tileToScreen(rx + rw, ry);
      const p2 = tileToScreen(rx + rw, ry + rh);
      const p3 = tileToScreen(rx, ry + rh);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y + TILE_H / 2);
      ctx.lineTo(p1.x, p1.y + TILE_H / 2);
      ctx.lineTo(p2.x, p2.y + TILE_H / 2);
      ctx.lineTo(p3.x, p3.y + TILE_H / 2);
      ctx.closePath();
      ctx.fillStyle = room.rugColor;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Room boundary soft outline
    const c0 = tileToScreen(room.x, room.y);
    const c1 = tileToScreen(room.x + room.w, room.y);
    const c2 = tileToScreen(room.x + room.w, room.y + room.h);
    const c3 = tileToScreen(room.x, room.y + room.h);
    ctx.beginPath();
    ctx.moveTo(c0.x, c0.y);
    ctx.lineTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.closePath();
    const isHot = activeRooms.has(room.id);
    ctx.strokeStyle = isHot ? room.accent : 'rgba(125, 92, 68, 0.25)';
    ctx.lineWidth = isHot ? 2.4 : 1.2;
    ctx.stroke();
  }

  // Outer studio perimeter low cozy walls (top-left & top-right)
  for (let tx = 0; tx < MAP_COLS; tx++) {
    const p = tileToScreen(tx, 0);
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, 16, palette.wall, palette.wallShade, palette.wall);
  }
  for (let ty = 1; ty < MAP_ROWS; ty++) {
    const p = tileToScreen(0, ty);
    drawIsoBox(ctx, p.x, p.y, TILE_W, TILE_H, 16, palette.wall, palette.wallShade, palette.wall);
  }

  // Optional decorative wall windows along back wall
  if (showDecorProps) {
    for (const wx of [5, 15, 27]) {
      const wp = tileToScreen(wx, 0);
      ctx.save();
      ctx.fillStyle = '#B8E0F6';
      ctx.strokeStyle = '#8B684B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wp.x - 10, wp.y - 11);
      ctx.lineTo(wp.x + 12, wp.y - 1);
      ctx.lineTo(wp.x + 12, wp.y + 8);
      ctx.lineTo(wp.x - 10, wp.y - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Suppress unused param warning
  void nowMs;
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
    const py = labelPos.y - 24;
    ctx.fillStyle = isHot ? room.accent : 'rgba(255, 250, 240, 0.94)';
    ctx.strokeStyle = room.accent;
    ctx.lineWidth = 1.5;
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

export function renderFurnitureItem(
  ctx: CanvasRenderingContext2D,
  item: FurnitureItem,
  showDecorProps: boolean,
  isRoomBusy: boolean,
  nowMs: number,
): void {
  if (!showDecorProps && (item.kind === 'arcade' || item.kind === 'plant' || item.kind === 'cat_bed')) {
    return;
  }
  const { x, y } = tileToScreen(item.tx, item.ty);

  switch (item.kind) {
    case 'boss_desk': {
      drawIsoBox(ctx, x, y, 48, 24, 14, '#C88D55', '#9C6638', '#B47945');
      // Brass nameplate & laptop
      drawIsoBox(ctx, x - 4, y - 12, 16, 8, 2, '#4A5568', '#2D3748', '#3B475C');
      drawIsoBox(ctx, x - 7, y - 15, 12, 3, 9, '#90E0EF', '#2B6CB0', '#4A5568');
      break;
    }
    case 'desk_dual':
    case 'desk_single': {
      drawIsoBox(ctx, x, y, 40, 20, 12, '#DFBA8C', '#B68E60', '#CAA172');
      // Monitor(s)
      const pulse = isRoomBusy ? (Math.sin(nowMs * 0.006 + item.tx) + 1) * 0.5 : 0.2;
      const scrColor = isRoomBusy ? `rgba(116, 224, 184, ${0.7 + pulse * 0.3})` : '#A8C3D1';
      drawIsoBox(ctx, x - 5, y - 12, 14, 4, 10, scrColor, '#3E4C59', '#52606D');
      if (item.kind === 'desk_dual') {
        drawIsoBox(ctx, x + 8, y - 8, 13, 4, 10, scrColor, '#3E4C59', '#52606D');
      }
      // Cute coffee mug
      ctx.fillStyle = '#F28482';
      ctx.beginPath();
      ctx.arc(x - 13, y - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'whiteboard': {
      drawIsoBox(ctx, x, y, 36, 8, 26, '#F8F9FA', '#CBD5E1', '#E2E8F0');
      // Colored sticky notes on whiteboard
      ctx.fillStyle = '#FFD166';
      ctx.fillRect(x - 8, y - 20, 6, 5);
      ctx.fillStyle = '#06D6A0';
      ctx.fillRect(x, y - 18, 6, 5);
      ctx.fillStyle = '#EF476F';
      ctx.fillRect(x + 6, y - 21, 5, 5);
      break;
    }
    case 'bookshelf': {
      drawIsoBox(ctx, x, y, 34, 14, 28, '#B88456', '#8B5E34', '#A26F42');
      const colors = ['#E07A5F', '#81B29A', '#F2CC8F', '#4A7C9B'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = colors[i];
        ctx.fillRect(x - 10 + i * 5, y - 18, 4, 9);
        ctx.fillStyle = colors[(i + 2) % 4];
        ctx.fillRect(x - 10 + i * 5, y - 7, 4, 8);
      }
      break;
    }
    case 'meeting_table': {
      drawIsoBox(ctx, x, y, 64, 32, 12, '#E6C79C', '#BD9969', '#D2AF80');
      // Center centerpiece plant
      ctx.fillStyle = '#5B8E7D';
      ctx.beginPath();
      ctx.arc(x, y - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sofa': {
      drawIsoBox(ctx, x, y, 44, 22, 10, '#81B29A', '#5F8F78', '#6FA189');
      drawIsoBox(ctx, x - 6, y - 8, 36, 8, 12, '#92C3AB', '#5F8F78', '#6FA189');
      break;
    }
    case 'coffee_bar': {
      drawIsoBox(ctx, x, y, 34, 18, 16, '#C59B6D', '#8C6239', '#A67C52');
      drawIsoBox(ctx, x + 2, y - 15, 14, 8, 10, '#4A4E69', '#22223B', '#35384E');
      // Rising steam
      const steamOffset = (nowMs * 0.015) % 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + 2, y - 26 - steamOffset, 3, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'water_cooler': {
      drawIsoBox(ctx, x, y, 18, 12, 18, '#F8F9FA', '#CBD5E1', '#E2E8F0');
      drawIsoBox(ctx, x, y - 18, 14, 10, 12, '#90E0EF', '#48CAE4', '#72DDF7');
      break;
    }
    case 'snack_table': {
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
      drawIsoBox(ctx, x, y, 16, 10, 8, '#D97757', '#A65137', '#BD6245');
      ctx.fillStyle = '#4EA885';
      ctx.beginPath();
      ctx.arc(x, y - 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6DC09E';
      ctx.beginPath();
      ctx.arc(x - 5, y - 12, 6, 0, Math.PI * 2);
      ctx.arc(x + 5, y - 11, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'server_rack': {
      drawIsoBox(ctx, x, y, 24, 16, 32, '#4A5568', '#2D3748', '#3B475C');
      const blink = Math.floor(nowMs / 400) % 2 === 0;
      ctx.fillStyle = blink ? '#48BB78' : '#F6AD55';
      ctx.fillRect(x - 4, y - 20, 3, 3);
      ctx.fillStyle = !blink ? '#48BB78' : '#63B3ED';
      ctx.fillRect(x + 2, y - 14, 3, 3);
      break;
    }
    case 'drawing_board': {
      drawIsoBox(ctx, x, y, 34, 18, 14, '#FFF0F5', '#D49BAE', '#EBB8C8');
      ctx.fillStyle = '#FF9F1C';
      ctx.fillRect(x - 6, y - 10, 10, 6);
      break;
    }
    case 'qa_rig': {
      drawIsoBox(ctx, x, y, 36, 18, 13, '#CFE8DF', '#86B3A3', '#A7CEBF');
      drawIsoBox(ctx, x, y - 13, 18, 6, 12, isRoomBusy ? '#6EE7B7' : '#CBD5E1', '#334155', '#475569');
      break;
    }
    case 'arcade': {
      drawIsoBox(ctx, x, y, 22, 16, 28, '#E07A5F', '#9B4833', '#BC5E46');
      drawIsoBox(ctx, x - 2, y - 18, 14, 6, 10, '#FFE66D', '#2B2D42', '#3D405B');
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
  // Cute Shiba / Kitty mascot "Mochi" lounging near the cozy lounge
  const bob = reducedMotion ? 0 : Math.sin(nowMs * 0.004) * 1.5;
  const patrol = reducedMotion ? 0 : Math.sin(nowMs * 0.0008) * 0.9;
  const pos = tileToScreen(31.5 + patrol, 26.2);
  const x = pos.x;
  const y = pos.y + bob;

  ctx.save();
  // Soft shadow
  ctx.fillStyle = 'rgba(61,44,33,0.18)';
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 8, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = '#F4A261';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.beginPath();
  ctx.arc(x - 5, y - 4, 6, 0, Math.PI * 2);
  ctx.fill();
  // Ears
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
  // Eyes
  ctx.fillStyle = '#2B2D42';
  ctx.beginPath();
  ctx.arc(x - 7, y - 4, 1.1, 0, Math.PI * 2);
  ctx.arc(x - 3, y - 4, 1.1, 0, Math.PI * 2);
  ctx.fill();
  // Tail wag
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
