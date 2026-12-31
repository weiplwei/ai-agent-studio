import type { FestivalId, FestivalMode, StudioLanguage } from '@studio/shared';
import type { CrossPetPose } from './crosspet-sprites.js';

export interface FestivalInfo {
  id: FestivalId;
  pose: CrossPetPose;
  icon: string;
  zhLabel: string;
  enLabel: string;
  zhGreeting: string;
  enGreeting: string;
  palette: string[];
  kind: 'confetti' | 'lantern' | 'snow' | 'osmanthus' | 'leaf' | 'spooky';
}

export const FESTIVAL_CATALOG: Record<FestivalId, FestivalInfo> = {
  newyear: {
    id: 'newyear',
    pose: 'fest_newyear',
    icon: '🎆',
    zhLabel: '元旦',
    enLabel: 'New Year',
    zhGreeting: '元旦快乐',
    enGreeting: 'Happy New Year',
    palette: ['#F25F5C', '#FFE066', '#70C1B3', '#FFB5A7', '#F4A261'],
    kind: 'confetti',
  },
  spring: {
    id: 'spring',
    pose: 'fest_spring',
    icon: '🧧',
    zhLabel: '春节',
    enLabel: 'Lunar New Year',
    zhGreeting: '新春大吉',
    enGreeting: 'Lunar New Year',
    palette: ['#E63946', '#F4A261', '#FFD166', '#FF6B6B'],
    kind: 'lantern',
  },
  lantern: {
    id: 'lantern',
    pose: 'fest_lantern',
    icon: '🏮',
    zhLabel: '元宵',
    enLabel: 'Lantern Festival',
    zhGreeting: '元宵喜乐',
    enGreeting: 'Lantern Festival',
    palette: ['#FF9F1C', '#FFBF69', '#E76F51', '#FFE8A3'],
    kind: 'lantern',
  },
  dragonboat: {
    id: 'dragonboat',
    pose: 'fest_dragonboat',
    icon: '🎋',
    zhLabel: '端午',
    enLabel: 'Dragon Boat',
    zhGreeting: '端午安康',
    enGreeting: 'Dragon Boat Day',
    palette: ['#52B788', '#74C69D', '#95D5B2', '#E9C46A'],
    kind: 'leaf',
  },
  midautumn: {
    id: 'midautumn',
    pose: 'fest_midautumn',
    icon: '🥮',
    zhLabel: '中秋',
    enLabel: 'Mid-Autumn',
    zhGreeting: '中秋团圆',
    enGreeting: 'Mid-Autumn',
    palette: ['#F4C95D', '#FFE89E', '#E9A83B', '#FFF5D6'],
    kind: 'osmanthus',
  },
  national: {
    id: 'national',
    pose: 'fest_national',
    icon: '🎊',
    zhLabel: '国庆',
    enLabel: 'Golden Week',
    zhGreeting: '欢度佳节',
    enGreeting: 'Golden Week',
    palette: ['#E63946', '#FFB703', '#FB8500', '#FFD166'],
    kind: 'confetti',
  },
  halloween: {
    id: 'halloween',
    pose: 'fest_halloween',
    icon: '🎃',
    zhLabel: '万圣',
    enLabel: 'Halloween',
    zhGreeting: '不给糖就捣蛋',
    enGreeting: 'Happy Halloween',
    palette: ['#F77F00', '#9D4EDD', '#FCBF49', '#C77DFF'],
    kind: 'spooky',
  },
  christmas: {
    id: 'christmas',
    pose: 'fest_christmas',
    icon: '🎄',
    zhLabel: '圣诞',
    enLabel: 'Christmas',
    zhGreeting: '圣诞快乐',
    enGreeting: 'Merry Christmas',
    palette: ['#FFFFFF', '#E63946', '#52B788', '#FFD166'],
    kind: 'snow',
  },
};

export const FESTIVAL_ORDER: FestivalId[] = [
  'newyear',
  'spring',
  'lantern',
  'dragonboat',
  'midautumn',
  'national',
  'halloween',
  'christmas',
];

// Accurate lunar holiday windows [month, day] inclusive for 2026–2030 (zero runtime dependencies)
const LUNAR_WINDOWS: Record<
  number,
  Array<{ id: FestivalId; start: [number, number]; end: [number, number] }>
> = {
  2026: [
    { id: 'spring', start: [2, 16], end: [2, 22] },
    { id: 'lantern', start: [3, 2], end: [3, 4] },
    { id: 'dragonboat', start: [6, 18], end: [6, 20] },
    { id: 'midautumn', start: [9, 24], end: [9, 26] },
  ],
  2027: [
    { id: 'spring', start: [2, 5], end: [2, 11] },
    { id: 'lantern', start: [2, 19], end: [2, 21] },
    { id: 'dragonboat', start: [6, 8], end: [6, 10] },
    { id: 'midautumn', start: [9, 14], end: [9, 16] },
  ],
  2028: [
    { id: 'spring', start: [1, 25], end: [1, 31] },
    { id: 'lantern', start: [2, 8], end: [2, 10] },
    { id: 'dragonboat', start: [5, 27], end: [5, 29] },
    { id: 'midautumn', start: [10, 2], end: [10, 4] },
  ],
  2029: [
    { id: 'spring', start: [2, 12], end: [2, 18] },
    { id: 'lantern', start: [2, 26], end: [2, 28] },
    { id: 'dragonboat', start: [6, 15], end: [6, 17] },
    { id: 'midautumn', start: [9, 21], end: [9, 23] },
  ],
  2030: [
    { id: 'spring', start: [2, 2], end: [2, 8] },
    { id: 'lantern', start: [2, 16], end: [2, 18] },
    { id: 'dragonboat', start: [6, 4], end: [6, 6] },
    { id: 'midautumn', start: [9, 11], end: [9, 13] },
  ],
};

function mdKey(month: number, day: number): number {
  return month * 100 + day;
}

export function detectCalendarFestival(date: Date = new Date()): FestivalId | null {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const md = mdKey(m, d);

  // Fixed Gregorian festival windows
  if (md >= 1231 || md <= 103) return 'newyear';
  if (md >= 1223 && md <= 1226) return 'christmas';
  if (md >= 1030 && md <= 1101) return 'halloween';

  // Check lunar festivals first during early October so Mid-Autumn 2028 isn't shadowed
  const lunar = LUNAR_WINDOWS[y];
  if (lunar) {
    for (const win of lunar) {
      if (md >= mdKey(win.start[0], win.start[1]) && md <= mdKey(win.end[0], win.end[1])) {
        return win.id;
      }
    }
  }

  if (md >= 1001 && md <= 1007) return 'national';
  return null;
}

export function resolveActiveFestival(
  mode: FestivalMode | undefined = 'auto',
  date: Date = new Date(),
): FestivalInfo | null {
  if (mode === 'off') return null;
  if (mode && mode !== 'auto' && FESTIVAL_CATALOG[mode]) {
    return FESTIVAL_CATALOG[mode];
  }
  const detected = detectCalendarFestival(date);
  return detected ? FESTIVAL_CATALOG[detected] : null;
}

export function getFestivalLabel(info: FestivalInfo, lang: StudioLanguage): string {
  return lang === 'en' ? info.enLabel : info.zhLabel;
}

export function getFestivalGreeting(info: FestivalInfo, lang: StudioLanguage): string {
  return lang === 'en' ? info.enGreeting : info.zhGreeting;
}

const DECOR_SEEDS = Array.from({ length: 22 }, (_, i) => {
  const s1 = Math.sin(i * 19.31 + 1.7) * 43758.5453;
  const s2 = Math.sin(i * 73.17 + 2.3) * 24634.6345;
  return {
    nx: s1 - Math.floor(s1),
    ny: s2 - Math.floor(s2),
    speed: 0.55 + (i % 5) * 0.18,
    size: 4 + (i % 4) * 1.6,
    phase: i * 1.13,
    colorIdx: i,
  };
});

/**
 * Lightweight zero-token ambient festival particles rendered softly over the sky edges.
 */
export function renderFestivalDecor(
  ctx: CanvasRenderingContext2D,
  festival: FestivalInfo | null,
  w: number,
  h: number,
  nowMs: number,
  reducedMotion: boolean,
): void {
  if (!festival || w <= 0 || h <= 0) return;

  ctx.save();
  const t = reducedMotion ? 0 : nowMs * 0.001;

  for (const s of DECOR_SEEDS) {
    const color = festival.palette[s.colorIdx % festival.palette.length];
    if (festival.kind === 'lantern') {
      // Gentle rising warm lanterns along left & right sky margins
      const sideX = s.nx < 0.5 ? s.nx * 0.34 * w : (0.66 + (s.nx - 0.5) * 0.34) * w;
      const x = sideX + Math.sin(t * 0.7 + s.phase) * 12;
      const y = h - (((s.ny * h + t * 18 * s.speed) % (h + 60)) - 30);
      const glow = ctx.createRadialGradient(x, y, 2, x, y, s.size * 3.1);
      glow.addColorStop(0, `${color}66`);
      glow.addColorStop(1, `${color}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, s.size * 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.85;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, s.size * 0.85, s.size * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE89E';
      ctx.fillRect(x - s.size * 0.35, y + s.size * 0.85, s.size * 0.7, 2.2);
      ctx.globalAlpha = 1;
      continue;
    }

    const driftX = Math.sin(t * 1.1 + s.phase) * 18;
    const x = (s.nx * w + driftX + w) % w;
    const y = ((s.ny * h + t * 28 * s.speed) % (h + 24)) - 12;

    if (festival.kind === 'confetti') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 1.8 + s.phase);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = color;
      ctx.fillRect(-s.size * 0.55, -s.size * 0.3, s.size * 1.1, s.size * 0.6);
      ctx.restore();
    } else if (festival.kind === 'snow') {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = s.colorIdx % 4 === 0 ? '#FFE89E' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, s.size * 0.52, 0, Math.PI * 2);
      ctx.fill();
    } else if (festival.kind === 'osmanthus' || festival.kind === 'leaf') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 1.2 + s.phase);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.size * 0.75, s.size * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (festival.kind === 'spooky') {
      ctx.globalAlpha = 0.62 + 0.3 * Math.sin(t * 2.5 + s.phase);
      ctx.fillStyle = color;
      const r = s.size * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.7, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.7, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}
