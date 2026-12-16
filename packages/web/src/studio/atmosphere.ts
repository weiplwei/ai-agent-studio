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
        tintColor: 'rgba(224, 122, 95, 0.14)',
        isNight: false,
      };
    case 'night':
      return {
        skyTop: '#23324D',
        skyBottom: '#394D6E',
        tintColor: 'rgba(28, 42, 74, 0.24)',
        isNight: true,
      };
  }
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
): void {
  if (weather === 'clear') return;
  ctx.save();
  for (const p of particles) {
    p.x += weather === 'rain' ? p.vx * 1.4 : p.vx * 0.5;
    p.y += weather === 'rain' ? p.vy * 3.2 : p.vy * 0.55;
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

export function renderConfetti(ctx: CanvasRenderingContext2D, pieces: ConfettiPiece[]): ConfettiPiece[] {
  const alive: ConfettiPiece[] = [];
  for (const c of pieces) {
    c.x += c.vx;
    c.y += c.vy;
    c.vy += 0.12;
    c.life -= 0.016;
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
