export function renderNoodleCupCostume(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowMs: number,
  variant: 'tomato' | 'seafood',
  reducedMotion: boolean,
): void {
  const sway = reducedMotion ? 0 : Math.sin(nowMs * 0.01) * 0.06;
  const bob = reducedMotion ? 0 : Math.abs(Math.sin(nowMs * 0.01)) * -2;

  ctx.save();
  ctx.translate(x, y + 4 + bob);
  ctx.rotate(sway);

  const cupBody = variant === 'tomato' ? '#F39C4F' : '#5EA8DC';
  const cupRim = variant === 'tomato' ? '#E56B45' : '#3E7FB4';
  const labelBg = variant === 'tomato' ? '#FFF2D6' : '#EAF6FF';

  // Tapered cozy noodle cup around torso
  ctx.fillStyle = cupBody;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, -22);
  ctx.lineTo(14, -22);
  ctx.lineTo(11, -1);
  ctx.lineTo(-11, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top rim
  ctx.fillStyle = cupRim;
  ctx.beginPath();
  ctx.roundRect(-15.5, -25, 31, 5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Belly label + cute icon (tomato slice vs wave circle, zero trademark text)
  ctx.fillStyle = labelBg;
  ctx.beginPath();
  ctx.roundRect(-9.5, -17, 19, 10, 4);
  ctx.fill();

  ctx.fillStyle = variant === 'tomato' ? '#E05252' : '#2C7AB8';
  ctx.beginPath();
  ctx.arc(0, -12, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-1, -12.7, 1, 0, Math.PI * 2);
  ctx.fill();

  // Floating musical notes while dancing
  if (!reducedMotion) {
    const floatA = ((nowMs * 0.02) % 14);
    ctx.font = '700 10px sans-serif';
    ctx.fillStyle = variant === 'tomato' ? '#E07A5F' : '#4A7C9B';
    ctx.fillText('♪', -20, -34 - floatA * 0.6);
    ctx.fillText('♫', 14, -38 - ((floatA + 7) % 14) * 0.6);
  }

  ctx.restore();
}

export function renderBonkStickEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();

  if (elapsedMs < 1700) {
    // Wooden stick bonking from upper right in rhythmic beats
    const beat = reducedMotion ? 0.5 : (elapsedMs % 420) / 420;
    const swingAngle = reducedMotion ? -0.45 : -0.85 + Math.sin(beat * Math.PI) * 0.95;

    ctx.save();
    ctx.translate(x + 18, y - 50);
    ctx.rotate(swingAngle);
    ctx.fillStyle = '#B87A4B';
    ctx.strokeStyle = '#4A311D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-3, -24, 6, 28, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Comic impact star burst when stick lands
    if (beat > 0.35 && beat < 0.72) {
      ctx.strokeStyle = '#F2B138';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4 + 0.25;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 6, y - 56 + Math.sin(a) * 6);
        ctx.lineTo(x + Math.cos(a) * 13, y - 56 + Math.sin(a) * 13);
        ctx.stroke();
      }
    }

    // Sweat drop
    ctx.fillStyle = '#6BB8E8';
    ctx.beginPath();
    ctx.arc(x - 16, y - 42, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (elapsedMs < 3300) {
    // Anger vein + puff cloud (inspired by 大肥鱼气鼓鼓)
    const sx = x + 15;
    const sy = y - 54;
    ctx.strokeStyle = '#E05252';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx - 3, sy - 3, 3, -0.3, Math.PI * 0.7);
    ctx.moveTo(sx + 2, sy + 1);
    ctx.arc(sx + 3, sy + 3, 3, Math.PI * 0.8, Math.PI * 1.8);
    ctx.stroke();

    // Little puff cloud at lower-left
    ctx.fillStyle = 'rgba(255, 250, 244, 0.92)';
    ctx.strokeStyle = '#9E8570';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x - 18, y - 16, 4.5, 0, Math.PI * 2);
    ctx.arc(x - 13, y - 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function renderWhipSupervisionEffect(
  ctx: CanvasRenderingContext2D,
  supX: number,
  supY: number,
  targetX: number,
  targetY: number,
  elapsedMs: number,
  heartTip: boolean,
  reducedMotion: boolean,
): void {
  ctx.save();

  // Miniature isometric grey laptop on the floor right next to target
  const lx = targetX + (supX > targetX ? -12 : 12);
  const ly = targetY + 4;
  ctx.fillStyle = '#CFD8E3';
  ctx.strokeStyle = '#4A5568';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx - 8, ly);
  ctx.lineTo(lx + 4, ly - 4);
  ctx.lineTo(lx + 11, ly + 1);
  ctx.lineTo(lx - 1, ly + 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Laptop upright screen
  ctx.fillStyle = '#60A5FA';
  ctx.beginPath();
  ctx.moveTo(lx - 7, ly - 1);
  ctx.lineTo(lx - 6, ly - 11);
  ctx.lineTo(lx + 4, ly - 14);
  ctx.lineTo(lx + 4, ly - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sweat drops around crying/working target
  const sweatFloat = reducedMotion ? 0 : (elapsedMs * 0.015) % 8;
  ctx.fillStyle = '#5BB3EA';
  ctx.beginPath();
  ctx.arc(targetX - 15, targetY - 40 - sweatFloat, 2.4, 0, Math.PI * 2);
  ctx.arc(targetX + 15, targetY - 36 - ((sweatFloat + 4) % 8), 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Snapping whip curve from supervisor's hand to above target
  const snap = reducedMotion ? 0.5 : Math.sin(elapsedMs * 0.014);
  const startX = supX + (targetX > supX ? 12 : -12);
  const startY = supY - 24;
  const endX = targetX + (supX > targetX ? 10 : -10);
  const endY = targetY - 30 + snap * 6;
  const ctrlX = (startX + endX) / 2;
  const ctrlY = Math.min(startY, endY) - 24 - snap * 10;

  ctx.strokeStyle = '#2B211B';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();

  if (heartTip) {
    // Pink heart tip & rising heart (homage to 大肥鱼鞭策gpt.gif)
    drawMiniHeart(ctx, endX, endY, 4.5, '#F472B6');
    const heartRise = reducedMotion ? 0 : (elapsedMs * 0.018) % 16;
    drawMiniHeart(ctx, (supX + targetX) / 2, Math.min(supY, targetY) - 56 - heartRise, 5, '#FB7185');
  } else {
    // Comic golden crack spark
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(endX - 5, endY - 4);
    ctx.lineTo(endX + 5, endY + 4);
    ctx.moveTo(endX + 5, endY - 4);
    ctx.lineTo(endX - 5, endY + 4);
    ctx.stroke();
  }

  ctx.restore();
}

function drawMiniHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.55);
  ctx.bezierCurveTo(cx - size * 1.1, cy - size * 0.15, cx - size * 0.55, cy - size, cx, cy - size * 0.35);
  ctx.bezierCurveTo(cx + size * 0.55, cy - size, cx + size * 1.1, cy - size * 0.15, cx, cy + size * 0.55);
  ctx.fill();
  ctx.restore();
}

export function renderMegaphoneBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();
  const pulse = reducedMotion ? 1 : 0.85 + Math.sin(elapsedMs * 0.02) * 0.2;
  const mx = x - 18;
  const my = y - 34;

  // Cute blue-white megaphone
  ctx.fillStyle = '#5B9BD5';
  ctx.strokeStyle = '#2B211B';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx - 11, my - 5);
  ctx.lineTo(mx - 11, my + 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Three golden sound-burst triangles (inspired by 大肥鱼喇叭.png)
  ctx.fillStyle = '#F6AD55';
  for (let i = -1; i <= 1; i++) {
    const ox = mx - 14 - Math.abs(i) * 2;
    const oy = my + i * 6;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox - 5 * pulse, oy - 2.2);
    ctx.lineTo(ox - 5 * pulse, oy + 2.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function renderCoaxHearts(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedMs: number,
  reducedMotion: boolean,
): void {
  const floatA = reducedMotion ? 4 : (elapsedMs * 0.018) % 18;
  const floatB = reducedMotion ? 10 : ((elapsedMs * 0.018) + 9) % 18;
  drawMiniHeart(ctx, x - 14, y - 48 - floatA, 4.5, '#F472B6');
  drawMiniHeart(ctx, x + 15, y - 42 - floatB, 4, '#FB7185');
}

export function renderComicBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  tone: 'slack' | 'alert' | 'bonk' | 'whip' | 'coax',
): void {
  if (!text) return;
  ctx.save();
  ctx.font =
    tone === 'slack'
      ? '600 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif'
      : '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = tone === 'slack' ? 7 : 8;
  const w = Math.min(tone === 'slack' ? 148 : 188, Math.max(44, metrics.width + padX * 2));
  const h = tone === 'slack' ? 18 : 20;
  const bx = x - w / 2;
  const by = y - h - (tone === 'slack' ? 10 : 16);

  const palette: Record<typeof tone, { bg: string; border: string; fg: string }> = {
    slack: { bg: 'rgba(255, 252, 245, 0.86)', border: 'rgba(185, 154, 123, 0.72)', fg: '#6E5644' },
    alert: { bg: '#FFF1F0', border: '#D9534F', fg: '#8A1F1D' },
    bonk: { bg: '#FFF6E5', border: '#D97706', fg: '#78350F' },
    whip: { bg: '#FFF0F6', border: '#DB2777', fg: '#831843' },
    coax: { bg: '#FDF2F8', border: '#EC4899', fg: '#9D174D' },
  };
  const colors = palette[tone];

  ctx.fillStyle = colors.bg;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 8);
  ctx.fill();
  ctx.stroke();

  // Speech pointer tail
  ctx.beginPath();
  ctx.moveTo(x - 4, by + h);
  ctx.lineTo(x + 4, by + h);
  ctx.lineTo(x, by + h + 5);
  ctx.closePath();
  ctx.fillStyle = colors.bg;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colors.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const clipped = metrics.width > w - 10 ? `${text.slice(0, 14)}…` : text;
  ctx.fillText(clipped, x, by + h / 2 + 0.5);
  ctx.restore();
}
