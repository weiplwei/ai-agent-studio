import type { DayNightMode, WeatherMode } from '@studio/shared';

export interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

export interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
}

export function resolveTimePhase(mode: DayNightMode): Exclude<DayNightMode, 'auto'> {
  if (mode !== 'auto') return mode;
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'sunset';
  return 'night';
}

export function getAtmosphereOverlay(mode: DayNightMode): {
  skyTop: string;
  skyBottom: string;
  tintColor: string | null;
  isNight: boolean;
} {
  const phase = resolveTimePhase(mode);
  switch (phase) {
    case 'morning':
      return {
        skyTop: '#CBEAF7',
        skyBottom: '#FDF3DF',
        tintColor: 'rgba(255, 224, 178, 0.08)',
        isNight: false,
      };
    case 'day':
      return {
        skyTop: '#BFE4F5',
        skyBottom: '#F8F2E4',
        tintColor: null,
        isNight: false,
      };
    case 'sunset':
      return {
        skyTop: '#F3B391',
        skyBottom: '#FBE5C8',
        tintColor: 'rgba(255, 168, 120, 0.06)',
        isNight: false,
      };
    case 'night':
      return {
        skyTop: '#1A2454',
        skyBottom: '#3A3E84',
        tintColor: null,
        isNight: true,
      };
  }
}

const STAR_SEEDS = Array.from({ length: 48 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.618) * 24634.6345;
  return {
    nx: s1 - Math.floor(s1),
    ny: (s2 - Math.floor(s2)) * 0.72,
    size: 1.1 + (i % 3) * 0.7,
    phase: i * 0.9,
    isSparkle: i % 7 === 0,
  };
});

export function renderNightSkyDecor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  nowMs: number,
  reducedMotion: boolean,
): void {
  ctx.save();

  // Twinkling starfield across upper sky
  for (const st of STAR_SEEDS) {
    const sx = st.nx * w;
    const sy = st.ny * h;
    const twinkle = reducedMotion ? 0.85 : 0.45 + 0.55 * Math.sin(nowMs * 0.0025 + st.phase);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = st.isSparkle ? '#FFF6C8' : '#E7ECFF';
    if (st.isSparkle) {
      const r = st.size * 2.1;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.quadraticCurveTo(sx, sy, sx + r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + r);
      ctx.quadraticCurveTo(sx, sy, sx - r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - r);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Luminous cream-gold moon + soft outer halo in top-right sky
  ctx.globalAlpha = 1;
  const moonX = Math.max(80, w * 0.86);
  const moonY = Math.max(76, h * 0.16);
  const halo = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 72);
  halo.addColorStop(0, 'rgba(255, 246, 200, 0.42)');
  halo.addColorStop(0.5, 'rgba(186, 198, 255, 0.16)');
  halo.addColorStop(1, 'rgba(58, 62, 132, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFF7D6';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 224, 185, 0.45)';
  ctx.beginPath();
  ctx.arc(moonX - 5, moonY - 4, 4.5, 0, Math.PI * 2);
  ctx.arc(moonX + 6, moonY + 5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Gentle pastel twilight cloud bands along lower horizon
  const cloudGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
  cloudGrad.addColorStop(0, 'rgba(90, 92, 168, 0)');
  cloudGrad.addColorStop(1, 'rgba(130, 122, 205, 0.28)');
  ctx.fillStyle = cloudGrad;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  ctx.restore();
}

export function renderWarmIndoorLamps(
  ctx: CanvasRenderingContext2D,
  lamps: Array<{ x: number; y: number; radius: number }>,
  isNight: boolean,
  isSunset: boolean,
): void {
  if (!isNight && !isSunset) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const peakAlpha = isNight ? 0.24 : 0.11;
  for (const lamp of lamps) {
    const grad = ctx.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, lamp.radius);
    grad.addColorStop(0, `rgba(255, 226, 152, ${peakAlpha})`);
    grad.addColorStop(0.55, `rgba(255, 196, 118, ${peakAlpha * 0.48})`);
    grad.addColorStop(1, 'rgba(255, 196, 118, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, lamp.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createWeatherParticles(count: number, w: number, h: number): WeatherParticle[] {
  const out: WeatherParticle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: -0.6 - Math.random() * 0.8,
      vy: 1.5 + Math.random() * 2.2,
      size: 2 + Math.random() * 3,
    });
  }
  return out;
}

export function renderWeather(
  ctx: CanvasRenderingContext2D,
  weather: WeatherMode,
  particles: WeatherParticle[],
  w: number,
  h: number,
  dt = 1 / 60,
): void {
  if (weather === 'clear') return;
  const step = Math.min(6, Math.max(0.25, dt * 60));
  ctx.save();
  for (const p of particles) {
    p.x += (weather === 'rain' ? p.vx * 1.4 : p.vx * 0.5) * step;
    p.y += (weather === 'rain' ? p.vy * 3.2 : p.vy * 0.55) * step;
    if (p.y > h) {
      p.y = -10;
      p.x = Math.random() * w;
    }
    if (p.x < 0) p.x = w;

    if (weather === 'rain') {
      ctx.strokeStyle = 'rgba(116, 179, 224, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 4, p.y + 11);
      ctx.stroke();
    } else if (weather === 'snow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    } else if (weather === 'sakura') {
      ctx.fillStyle = 'rgba(247, 168, 184, 0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.1, p.size * 0.65, p.x * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function spawnCelebrationConfetti(cx: number, cy: number): ConfettiPiece[] {
  const palette = ['#E07A5F', '#F2CC8F', '#81B29A', '#E2849B', '#4A7C9B'];
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < 42; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 4.5;
    pieces.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.5,
      color: palette[i % palette.length],
      life: 1,
    });
  }
  return pieces;
}

export function renderConfetti(
  ctx: CanvasRenderingContext2D,
  pieces: ConfettiPiece[],
  dt = 1 / 60,
): ConfettiPiece[] {
  const step = Math.min(6, Math.max(0.25, dt * 60));
  const alive: ConfettiPiece[] = [];
  for (const c of pieces) {
    c.x += c.vx * step;
    // Exact arithmetic series sum keeps gravity speed consistent at 15 FPS idle pacing.
    c.y += c.vy * step + (0.12 * step * (step - 1)) / 2;
    c.vy += 0.12 * step;
    c.life -= 0.016 * step;
    if (c.life <= 0) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, c.life);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 5, 5);
    ctx.restore();
    alive.push(c);
  }
  return alive;
}
