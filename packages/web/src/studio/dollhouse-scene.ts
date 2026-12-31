import type { DepartmentId } from '@studio/shared';
import { tx } from './i18n.js';
import { getFeatheredBackdropCanvas } from './studio-backdrop.js';

export interface DollhouseRoom {
  id: string;
  floor: 1 | 2 | 3;
  department: DepartmentId;
  alsoMaps?: DepartmentId[];
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  wallTint: string;
  rugColor: string;
  accent: string;
}

export const DOLLHOUSE_BOUNDS = {
  x: -720,
  y: -480,
  width: 1440,
  height: 960,
} as const;

export const DOLLHOUSE_ROOMS: DollhouseRoom[] = [
  // 3F (Inner pillar grid calibrated 1:1 to 2496x1664 artwork)
  {
    id: 'dh-arch',
    floor: 3,
    department: 'architecture',
    label: '架构设计',
    x: -468,
    y: -214,
    w: 244,
    h: 182,
    wallTint: '#F9ECFA',
    rugColor: '#DFD2F6',
    accent: '#8B74BD',
  },
  {
    id: 'dh-hq',
    floor: 3,
    department: 'hq',
    alsoMaps: ['boss_office', 'meeting_room'],
    label: '总指挥室 HQ',
    x: -198,
    y: -242,
    w: 396,
    h: 210,
    wallTint: '#FFF4E6',
    rugColor: '#EBD3F4',
    accent: '#D99B26',
  },
  {
    id: 'dh-research',
    floor: 3,
    department: 'research',
    label: '情报研究',
    x: 224,
    y: -214,
    w: 244,
    h: 182,
    wallTint: '#FBF1E3',
    rugColor: '#E2D4C5',
    accent: '#9C7A54',
  },
  // 2F
  {
    id: 'dh-design',
    floor: 2,
    department: 'design',
    label: '创意设计',
    x: -468,
    y: -18,
    w: 244,
    h: 184,
    wallTint: '#FFF0F5',
    rugColor: '#FAD7E4',
    accent: '#E2849B',
  },
  {
    id: 'dh-eng',
    floor: 2,
    department: 'engineering',
    label: '软件开发',
    x: -198,
    y: -18,
    w: 396,
    h: 184,
    wallTint: '#EEF8FB',
    rugColor: '#CDEBF5',
    accent: '#5B8E7D',
  },
  {
    id: 'dh-docs',
    floor: 2,
    department: 'docs',
    label: '文档知识',
    x: 224,
    y: -18,
    w: 244,
    h: 184,
    wallTint: '#FFF8E8',
    rugColor: '#F6E5BC',
    accent: '#C98A3A',
  },
  // 1F
  {
    id: 'dh-qa',
    floor: 1,
    department: 'qa',
    alsoMaps: ['security_review'],
    label: '测试与审查',
    x: -468,
    y: 176,
    w: 244,
    h: 186,
    wallTint: '#EEF5FB',
    rugColor: '#D6E6F6',
    accent: '#4A7C9B',
  },
  {
    id: 'dh-lounge',
    floor: 1,
    department: 'lounge',
    label: '咖啡休息区',
    x: -198,
    y: 176,
    w: 396,
    h: 186,
    wallTint: '#FFF3E9',
    rugColor: '#F8DFD6',
    accent: '#E07A5F',
  },
  {
    id: 'dh-devops',
    floor: 1,
    department: 'devops',
    label: '运维部署',
    x: 224,
    y: 176,
    w: 244,
    h: 186,
    wallTint: '#F2EEFC',
    rugColor: '#DFD4FA',
    accent: '#7D6AB8',
  },
];

export const DOLLHOUSE_GARDEN_ZONE: DollhouseRoom = {
  id: 'dh-garden',
  floor: 1,
  department: 'lounge',
  label: '浮岛草坪花园',
  x: -340,
  y: 368,
  w: 680,
  h: 64,
  wallTint: '#E9F5E1',
  rugColor: '#C9E4B8',
  accent: '#5A9B6A',
};

export const DOLLHOUSE_LOUNGE_CAP = 3;
export const DOLLHOUSE_GARDEN_CAP = 3;

interface RoomAnchors {
  live: Array<{ x: number; y: number }>;
  standby: Array<{ x: number; y: number }>;
}

const ROOM_ANCHORS: Record<string, RoomAnchors> = {
  'dh-arch': {
    live: [
      { x: -358, y: -56 },
      { x: -292, y: -56 },
    ],
    standby: [
      { x: -412, y: -56 },
      { x: -286, y: -56 },
    ],
  },
  'dh-hq': {
    live: [
      { x: 0, y: -58 },
      { x: -96, y: -56 },
      { x: 96, y: -56 },
    ],
    standby: [
      { x: -134, y: -56 },
      { x: 134, y: -56 },
    ],
  },
  'dh-research': {
    live: [
      { x: 356, y: -56 },
      { x: 288, y: -56 },
    ],
    standby: [
      { x: 404, y: -56 },
      { x: 286, y: -56 },
    ],
  },
  'dh-design': {
    live: [
      { x: -348, y: 142 },
      { x: -284, y: 142 },
    ],
    standby: [
      { x: -414, y: 142 },
      { x: -284, y: 142 },
    ],
  },
  'dh-eng': {
    live: [
      { x: -84, y: 142 },
      { x: 84, y: 142 },
      { x: 0, y: 144 },
    ],
    standby: [
      { x: 0, y: 140 },
      { x: -150, y: 142 },
    ],
  },
  'dh-docs': {
    live: [
      { x: 332, y: 142 },
      { x: 398, y: 142 },
    ],
    standby: [
      { x: 312, y: 142 },
      { x: 402, y: 142 },
    ],
  },
  'dh-qa': {
    live: [
      { x: -384, y: 338 },
      { x: -292, y: 338 },
    ],
    standby: [
      { x: -404, y: 338 },
      { x: -292, y: 338 },
    ],
  },
  'dh-lounge': {
    live: [
      { x: -110, y: 338 },
      { x: -6, y: 336 },
      { x: 98, y: 338 },
    ],
    standby: [
      { x: -110, y: 338 },
      { x: -6, y: 336 },
      { x: 98, y: 338 },
    ],
  },
  'dh-devops': {
    live: [
      { x: 382, y: 338 },
      { x: 294, y: 338 },
    ],
    standby: [
      { x: 292, y: 338 },
      { x: 386, y: 338 },
    ],
  },
  'dh-garden': {
    live: [
      { x: -216, y: 404 },
      { x: 88, y: 406 },
      { x: 244, y: 404 },
    ],
    standby: [
      { x: -216, y: 404 },
      { x: 88, y: 406 },
      { x: 244, y: 404 },
    ],
  },
};

export function getDollhouseRoomForDepartment(dept: DepartmentId): DollhouseRoom {
  const direct = DOLLHOUSE_ROOMS.find((r) => r.department === dept || r.alsoMaps?.includes(dept));
  return direct ?? DOLLHOUSE_ROOMS[1];
}

export function getDollhouseRoomById(roomId: string): DollhouseRoom | undefined {
  if (roomId === DOLLHOUSE_GARDEN_ZONE.id) return DOLLHOUSE_GARDEN_ZONE;
  return DOLLHOUSE_ROOMS.find((r) => r.id === roomId);
}

export function hitTestDollhouseRoom(worldX: number, worldY: number): DollhouseRoom | null {
  for (const r of DOLLHOUSE_ROOMS) {
    if (worldX >= r.x && worldX <= r.x + r.w && worldY >= r.y && worldY <= r.y + r.h) {
      return r;
    }
  }
  if (
    worldX >= DOLLHOUSE_GARDEN_ZONE.x &&
    worldX <= DOLLHOUSE_GARDEN_ZONE.x + DOLLHOUSE_GARDEN_ZONE.w &&
    worldY >= DOLLHOUSE_GARDEN_ZONE.y &&
    worldY <= DOLLHOUSE_GARDEN_ZONE.y + DOLLHOUSE_GARDEN_ZONE.h + 4
  ) {
    return DOLLHOUSE_GARDEN_ZONE;
  }
  return null;
}

export function getDollhouseSlotPosition(
  roomId: string,
  slotIndex: number,
  totalInRoom = 1,
  mode: 'live' | 'standby' = 'live',
): { x: number; y: number } {
  const anchors = ROOM_ANCHORS[roomId]?.[mode] ?? ROOM_ANCHORS['dh-lounge'].standby;
  const idx = Math.max(0, slotIndex);
  const base = anchors[idx % anchors.length];
  if (idx < anchors.length) {
    return { x: base.x, y: base.y };
  }
  // Gentle horizontal nudge only when overflow exceeds room capacity
  const room = getDollhouseRoomById(roomId) ?? DOLLHOUSE_ROOMS[7];
  const overflowOrder = Math.floor(idx / anchors.length);
  const offset = (overflowOrder % 2 === 1 ? 18 : -18) * Math.ceil(overflowOrder / 2);
  const minX = room.x + 28;
  const maxX = room.x + room.w - 28;
  const clampedX = Math.max(minX, Math.min(maxX, base.x + offset));
  const staggerY = totalInRoom > anchors.length && idx % 2 === 1 ? -4 : 0;
  return { x: clampedX, y: base.y + staggerY };
}

const STANDBY_ROOM_ORDER = [
  'dh-docs',
  'dh-research',
  'dh-design',
  'dh-arch',
  'dh-eng',
  'dh-qa',
  'dh-devops',
  'dh-hq',
] as const;

/**
 * Distributes idle standby employees cleanly across Café Lounge (max 3),
 * Lawn Meadow (max 2-3), and unoccupied room standby corners (<=1-2 per room),
 * while live agents always own their real department room exclusively.
 */
export function planDollhouseIdleZones(
  actors: Array<{
    key: string;
    department: DepartmentId;
    isLive: boolean;
    manualZoneId: string | null;
  }>,
  rotationTick: number,
): Map<string, string> {
  const result = new Map<string, string>();
  const liveOccupied = new Set<string>();
  const roomCounts = new Map<string, number>();
  const bumpCount = (zoneId: string) => roomCounts.set(zoneId, (roomCounts.get(zoneId) ?? 0) + 1);

  for (const a of actors) {
    if (!a.isLive) continue;
    const targetRoom = getDollhouseRoomForDepartment(a.department).id;
    result.set(a.key, targetRoom);
    liveOccupied.add(targetRoom);
    bumpCount(targetRoom);
  }

  const idleActors = actors.filter((a) => !a.isLive);
  const remainingIdle: typeof idleActors = [];

  for (const a of idleActors) {
    const manual = a.manualZoneId;
    if (manual && getDollhouseRoomById(manual) && !liveOccupied.has(manual)) {
      result.set(a.key, manual);
      bumpCount(manual);
    } else {
      remainingIdle.push(a);
    }
  }

  if (remainingIdle.length === 0) return result;

  // Deterministic circular shift so idle characters naturally rotate spots across cycles
  const n = remainingIdle.length;
  const shift = ((rotationTick % n) + n) % n;
  const rotated = [...remainingIdle.slice(shift), ...remainingIdle.slice(0, shift)];

  const unassigned: typeof idleActors = [];
  for (const a of rotated) {
    const loungeCount = roomCounts.get('dh-lounge') ?? 0;
    const gardenCount = roomCounts.get('dh-garden') ?? 0;
    if (loungeCount < DOLLHOUSE_LOUNGE_CAP) {
      result.set(a.key, 'dh-lounge');
      bumpCount('dh-lounge');
    } else if (gardenCount < Math.min(2, DOLLHOUSE_GARDEN_CAP)) {
      result.set(a.key, 'dh-garden');
      bumpCount('dh-garden');
    } else {
      unassigned.push(a);
    }
  }

  // Assign remaining idle employees to unoccupied home department room first (<=1), then other free rooms
  const stillLeft: typeof idleActors = [];
  for (const a of unassigned) {
    const homeId = getDollhouseRoomForDepartment(a.department).id;
    if (homeId !== 'dh-lounge' && !liveOccupied.has(homeId) && (roomCounts.get(homeId) ?? 0) === 0) {
      result.set(a.key, homeId);
      bumpCount(homeId);
    } else {
      stillLeft.push(a);
    }
  }

  for (const a of stillLeft) {
    let chosen: string | null = null;
    for (const candidate of STANDBY_ROOM_ORDER) {
      if (!liveOccupied.has(candidate) && (roomCounts.get(candidate) ?? 0) === 0) {
        chosen = candidate;
        break;
      }
    }
    if (!chosen && (roomCounts.get('dh-garden') ?? 0) < DOLLHOUSE_GARDEN_CAP) {
      chosen = 'dh-garden';
    }
    if (!chosen) {
      for (const candidate of STANDBY_ROOM_ORDER) {
        if (!liveOccupied.has(candidate) && (roomCounts.get(candidate) ?? 0) < 2) {
          chosen = candidate;
          break;
        }
      }
    }
    const finalZone = chosen ?? 'dh-garden';
    result.set(a.key, finalZone);
    bumpCount(finalZone);
  }

  return result;
}

/**
 * Strict zero-cloning split: each employee appears EITHER upstairs in Main Building
 * OR downstairs in B1 Underground Club, never in both simultaneously.
 * Live agents ALWAYS stay in Main Building.
 */
export type DollhouseFloor = -2 | -1 | 0 | 1 | 2 | 3 | 4;
export type DollhouseArea = 'main' | 'roof' | 'club' | 'dorm';
export type AreaGatherMode = 'auto' | 'main' | 'roof' | 'club' | 'dorm' | 'empty_club';

export type ClubAttendanceMode = 'auto' | 'all' | 'empty';

const AUTO_CLUB_RATIOS = [0.65, 0.45, 0.85, 0, 0.6, 1, 0.35, 0.75] as const;

export function splitIdleMainVsClub(
  actors: Array<{
    key: string;
    department: DepartmentId;
    isLive: boolean;
    manualFloor: 'main' | 'club' | null;
  }>,
  rotationTick: number,
  attendanceMode: ClubAttendanceMode = 'auto',
): { mainKeys: Set<string>; clubKeys: Set<string> } {
  const mainKeys = new Set<string>();
  const clubKeys = new Set<string>();

  const idlePool: typeof actors = [];
  for (const a of actors) {
    if (a.isLive) {
      mainKeys.add(a.key);
    } else if (a.manualFloor === 'main') {
      mainKeys.add(a.key);
    } else if (a.manualFloor === 'club') {
      clubKeys.add(a.key);
    } else {
      idlePool.push(a);
    }
  }

  const n = idlePool.length;
  if (n > 0) {
    if (attendanceMode === 'all') {
      for (const a of idlePool) clubKeys.add(a.key);
    } else if (attendanceMode === 'empty') {
      for (const a of idlePool) mainKeys.add(a.key);
    } else {
      const totalIdleCount = actors.filter((a) => !a.isLive).length;
      const idxR =
        ((rotationTick % AUTO_CLUB_RATIOS.length) + AUTO_CLUB_RATIOS.length) %
        AUTO_CLUB_RATIOS.length;
      const ratio = AUTO_CLUB_RATIOS[idxR];
      const targetClubTotal =
        totalIdleCount < 2 ? 0 : Math.min(totalIdleCount, Math.round(totalIdleCount * ratio));
      const needClub = Math.max(0, targetClubTotal - clubKeys.size);
      const shift = ((rotationTick % n) + n) % n;
      const rotated = [...idlePool.slice(shift), ...idlePool.slice(0, shift)];

      rotated.forEach((a, idx) => {
        if (idx < needClub) {
          clubKeys.add(a.key);
        } else {
          mainKeys.add(a.key);
        }
      });
    }
  }

  return { mainKeys, clubKeys };
}

export const DOLLHOUSE_CLUB_PORTAL = {
  x: 344,
  y: 372,
  w: 190,
  h: 44,
} as const;

export function hitTestDollhouseClubPortal(worldX: number, worldY: number): boolean {
  return (
    worldX >= DOLLHOUSE_CLUB_PORTAL.x &&
    worldX <= DOLLHOUSE_CLUB_PORTAL.x + DOLLHOUSE_CLUB_PORTAL.w &&
    worldY >= DOLLHOUSE_CLUB_PORTAL.y &&
    worldY <= DOLLHOUSE_CLUB_PORTAL.y + DOLLHOUSE_CLUB_PORTAL.h
  );
}

export const DOLLHOUSE_HQ_NOTE_PORTAL = {
  x: -104,
  y: -90,
  w: 208,
  h: 28,
} as const;

export function hitTestDollhouseHqNote(worldX: number, worldY: number): boolean {
  return (
    worldX >= DOLLHOUSE_HQ_NOTE_PORTAL.x &&
    worldX <= DOLLHOUSE_HQ_NOTE_PORTAL.x + DOLLHOUSE_HQ_NOTE_PORTAL.w &&
    worldY >= DOLLHOUSE_HQ_NOTE_PORTAL.y &&
    worldY <= DOLLHOUSE_HQ_NOTE_PORTAL.y + DOLLHOUSE_HQ_NOTE_PORTAL.h
  );
}

const AUTO_AREA_PLANS: Array<{ club: number; roof: number; dorm: number }> = [
  { club: 4, roof: 2, dorm: 1 },
  { club: 2, roof: 2, dorm: 2 },
  { club: 6, roof: 1, dorm: 1 },
  { club: 0, roof: 3, dorm: 2 },
  { club: 4, roof: 1, dorm: 2 },
  { club: 8, roof: 1, dorm: 0 },
  { club: 2, roof: 3, dorm: 3 },
  { club: 0, roof: 1, dorm: 2 },
];

/**
 * Distributes employees strictly across 4 pairwise-disjoint areas (Zero-Cloning):
 * live working agents ALWAYS stay in Main Building.
 */
export function splitIdleAcrossAreas(
  actors: Array<{
    key: string;
    department: DepartmentId;
    isLive: boolean;
    manualFloor: DollhouseArea | null;
  }>,
  rotationTick: number,
  gatherMode: AreaGatherMode = 'auto',
): {
  mainKeys: Set<string>;
  roofKeys: Set<string>;
  clubKeys: Set<string>;
  dormKeys: Set<string>;
} {
  const mainKeys = new Set<string>();
  const roofKeys = new Set<string>();
  const clubKeys = new Set<string>();
  const dormKeys = new Set<string>();

  const idlePool: typeof actors = [];
  for (const a of actors) {
    if (a.isLive) {
      mainKeys.add(a.key);
    } else if (a.manualFloor === 'main') {
      mainKeys.add(a.key);
    } else if (a.manualFloor === 'roof') {
      roofKeys.add(a.key);
    } else if (a.manualFloor === 'club') {
      clubKeys.add(a.key);
    } else if (a.manualFloor === 'dorm') {
      dormKeys.add(a.key);
    } else {
      idlePool.push(a);
    }
  }

  const n = idlePool.length;
  if (n > 0) {
    if (gatherMode === 'roof') {
      for (const a of idlePool) roofKeys.add(a.key);
    } else if (gatherMode === 'club') {
      for (const a of idlePool) clubKeys.add(a.key);
    } else if (gatherMode === 'dorm') {
      for (const a of idlePool) dormKeys.add(a.key);
    } else if (gatherMode === 'main') {
      for (const a of idlePool) mainKeys.add(a.key);
    } else {
      const idxP = ((rotationTick % AUTO_AREA_PLANS.length) + AUTO_AREA_PLANS.length) % AUTO_AREA_PLANS.length;
      const plan = AUTO_AREA_PLANS[idxP];
      const shift = ((rotationTick % n) + n) % n;
      const rotated = [...idlePool.slice(shift), ...idlePool.slice(0, shift)];

      // Never auto-send a solo 1-person club (keep club count 0 or >= 2 when possible)
      let wantClub =
        gatherMode === 'empty_club' ? 0 : Math.max(0, plan.club - clubKeys.size);
      if (wantClub === 1) wantClub = 0;
      if (clubKeys.size + wantClub === 1 && wantClub > 0) wantClub = 0;
      if (wantClub > rotated.length) wantClub = rotated.length >= 2 ? rotated.length : 0;

      let cursor = 0;
      for (let i = 0; i < wantClub && cursor < rotated.length; i += 1) {
        clubKeys.add(rotated[cursor++].key);
      }

      const wantRoof = Math.max(0, plan.roof - roofKeys.size);
      for (let i = 0; i < wantRoof && cursor < rotated.length; i += 1) {
        roofKeys.add(rotated[cursor++].key);
      }

      const wantDorm = Math.max(0, plan.dorm - dormKeys.size);
      for (let i = 0; i < wantDorm && cursor < rotated.length; i += 1) {
        dormKeys.add(rotated[cursor++].key);
      }

      while (cursor < rotated.length) {
        mainKeys.add(rotated[cursor++].key);
      }
    }
  }

  return { mainKeys, roofKeys, clubKeys, dormKeys };
}

export function getDollhouseFloorCamera(
  floor: DollhouseFloor,
  viewW: number,
  viewH: number,
  isDemo: boolean,
): { x: number; y: number; zoom: number } {
  const safeW = Math.max(220, viewW - (viewW < 640 ? 24 : 72));
  const topPad = (viewW < 860 ? 96 : 80) + (isDemo ? 38 : 0);
  const bottomPad = viewW < 860 ? 84 : 76;
  const availH = Math.max(220, viewH - topPad - bottomPad);

  if (floor === 0 || floor === -1 || floor === -2 || floor === 4) {
    const zoom = Math.max(
      0.28,
      Math.min(1.18, Math.min(safeW / DOLLHOUSE_BOUNDS.width, availH / DOLLHOUSE_BOUNDS.height)),
    );
    return { x: 0, y: (topPad - bottomPad) * 0.5, zoom };
  }

  const targetY = floor === 3 ? -135 : floor === 2 ? 74 : 268;
  const zoom = Math.max(0.45, Math.min(1.42, Math.min(safeW / 1080, availH / 260)));
  return {
    x: 0,
    y: (topPad - bottomPad) * 0.5 - targetY * zoom,
    zoom,
  };
}

export function getDollhouseLampCenters(): Array<{ x: number; y: number; radius: number }> {
  return DOLLHOUSE_ROOMS.map((r) => ({
    x: r.x + r.w / 2,
    y: r.y + 78,
    radius: r.id === 'dh-lounge' || r.id === 'dh-hq' ? 210 : 170,
  }));
}

function drawStarGem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke = '#6B4E71',
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawArchedWindow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  phase: 'morning' | 'day' | 'sunset' | 'night',
  isGrand = false,
): void {
  ctx.save();
  const r = w / 2;
  ctx.beginPath();
  ctx.arc(cx, topY + r, r, Math.PI, 0);
  ctx.lineTo(cx + r, topY + h);
  ctx.lineTo(cx - r, topY + h);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, topY, 0, topY + h);
  if (phase === 'night') {
    grad.addColorStop(0, '#2B3A7A');
    grad.addColorStop(1, '#5F66AE');
  } else if (phase === 'sunset') {
    grad.addColorStop(0, '#E89298');
    grad.addColorStop(1, '#FFE1B5');
  } else if (phase === 'morning') {
    grad.addColorStop(0, '#96D5F7');
    grad.addColorStop(1, '#FFF3D4');
  } else {
    grad.addColorStop(0, '#8AD0F5');
    grad.addColorStop(1, '#EBF8FF');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  if (phase === 'night') {
    ctx.fillStyle = '#FFF7D0';
    for (const [ox, oy, sr] of [
      [-w * 0.22, h * 0.26, 2],
      [w * 0.18, h * 0.34, 2.4],
      [0, h * 0.18, 1.8],
      [-w * 0.14, h * 0.56, 1.6],
      [w * 0.24, h * 0.62, 1.8],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox, topY + oy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Soft puffy cloud hints
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.14, topY + h * 0.62, w * 0.22, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.16, topY + h * 0.45, w * 0.18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mullions & arched trim
  ctx.strokeStyle = isGrand ? '#C58F4B' : '#A98A7A';
  ctx.lineWidth = isGrand ? 3 : 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, topY + h);
  ctx.moveTo(cx - r, topY + h * 0.52);
  ctx.lineTo(cx + r, topY + h * 0.52);
  if (isGrand) {
    ctx.moveTo(cx - r * 0.5, topY + h * 0.28);
    ctx.lineTo(cx + r * 0.5, topY + h * 0.28);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRoomProps(ctx: CanvasRenderingContext2D, r: DollhouseRoom, isNight: boolean): void {
  const cx = r.x + r.w / 2;
  const floorY = r.y + r.h - 20;

  // Woven pastel rug
  ctx.save();
  ctx.fillStyle = r.rugColor;
  ctx.strokeStyle = 'rgba(130, 102, 84, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, floorY + 2, r.w * 0.34, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Warm hanging pendant lantern(s)
  const lampXs = r.w > 420 ? [cx - 125, cx + 125] : [cx - 88, cx + 88];
  for (const lx of lampXs) {
    ctx.save();
    ctx.strokeStyle = '#7D5C49';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lx, r.y + 24);
    ctx.lineTo(lx, r.y + 44);
    ctx.stroke();

    if (isNight) {
      const glow = ctx.createRadialGradient(lx, r.y + 52, 2, lx, r.y + 52, 58);
      glow.addColorStop(0, 'rgba(255, 224, 140, 0.55)');
      glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, r.y + 52, 58, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isNight ? '#FFE599' : '#FFD98E';
    ctx.strokeStyle = '#7D5C49';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(lx - 9, r.y + 42, 18, 13, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Room-specific cozy anime furniture silhouettes (drawn cleanly behind characters)
  ctx.save();
  ctx.strokeStyle = '#6B4E42';
  ctx.lineWidth = 1.6;

  if (r.id === 'dh-hq') {
    // Velvet curtains + grand executive desk
    ctx.fillStyle = '#9D83CE';
    ctx.beginPath();
    ctx.roundRect(cx - 115, r.y + 40, 34, 96, 6);
    ctx.roundRect(cx + 81, r.y + 40, 34, 96, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#C98F5B';
    ctx.beginPath();
    ctx.roundRect(cx - 110, floorY - 46, 220, 44, 8);
    ctx.fill();
    ctx.stroke();
    drawStarGem(ctx, cx, floorY - 24, 10, '#A5F3FC', '#8F5C0C');
  } else if (r.id === 'dh-arch') {
    // Drafting board + miniature castle model
    ctx.fillStyle = '#D9AD7C';
    ctx.beginPath();
    ctx.roundRect(r.x + 28, floorY - 62, 74, 48, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(r.x + 36, floorY - 56, 58, 34);
    ctx.strokeStyle = '#6D8BD9';
    ctx.strokeRect(r.x + 42, floorY - 50, 44, 22);

    ctx.strokeStyle = '#6B4E42';
    ctx.fillStyle = '#EAD8F2';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 92, floorY - 46, 58, 42, 6);
    ctx.fill();
    ctx.stroke();
  } else if (r.id === 'dh-research') {
    // Bookshelf & golden telescope
    ctx.fillStyle = '#A66F47';
    ctx.beginPath();
    ctx.roundRect(r.x + 26, floorY - 112, 86, 108, 6);
    ctx.fill();
    ctx.stroke();
    const bookColors = ['#F28482', '#84A59D', '#F6BD60', '#8E9AAF'];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 5; b++) {
        ctx.fillStyle = bookColors[(row + b) % bookColors.length];
        ctx.fillRect(r.x + 34 + b * 14, floorY - 104 + row * 32, 11, 22);
      }
    }
    ctx.fillStyle = '#E9B949';
    ctx.beginPath();
    ctx.moveTo(r.x + r.w - 110, floorY - 44);
    ctx.lineTo(r.x + r.w - 46, floorY - 82);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#D49B27';
    ctx.stroke();
    ctx.lineWidth = 1.6;
  } else if (r.id === 'dh-design') {
    // Canvas easel
    ctx.fillStyle = '#D49A6A';
    ctx.fillRect(r.x + 62, floorY - 36, 6, 34);
    ctx.fillRect(r.x + 98, floorY - 36, 6, 34);
    ctx.fillStyle = '#FFEAF4';
    ctx.beginPath();
    ctx.roundRect(r.x + 48, floorY - 98, 72, 64, 5);
    ctx.fill();
    ctx.strokeStyle = '#6B4E42';
    ctx.stroke();
  } else if (r.id === 'dh-eng') {
    // Twin pastel-monitor coding desks
    for (const dx of [-135, 35]) {
      ctx.fillStyle = '#FAF2E6';
      ctx.beginPath();
      ctx.roundRect(cx + dx, floorY - 38, 100, 36, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isNight ? '#7DD3FC' : '#93C5FD';
      ctx.beginPath();
      ctx.roundRect(cx + dx + 18, floorY - 76, 64, 36, 5);
      ctx.fill();
      ctx.stroke();
    }
  } else if (r.id === 'dh-docs') {
    // Tall library shelf & cozy floor lamp
    ctx.fillStyle = '#A66F47';
    ctx.beginPath();
    ctx.roundRect(r.x + 30, floorY - 112, 92, 108, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F7CA63';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 86, floorY - 46, 54, 44, 10);
    ctx.fill();
    ctx.stroke();
  } else if (r.id === 'dh-qa') {
    // QA gear wall & workbench
    ctx.fillStyle = '#CADBE8';
    ctx.beginPath();
    ctx.roundRect(r.x + 32, floorY - 42, 150, 40, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(r.x + r.w - 60, floorY - 96, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (r.id === 'dh-lounge') {
    // Coral cozy sofa + coffee machine counter
    ctx.fillStyle = '#EA8C72';
    ctx.beginPath();
    ctx.roundRect(r.x + 34, floorY - 56, 134, 52, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F6F0E4';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 134, floorY - 44, 102, 42, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8C5E45';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 112, floorY - 78, 52, 34, 6);
    ctx.fill();
    ctx.stroke();
  } else if (r.id === 'dh-devops') {
    // Dual glowing pastel server racks
    for (const dx of [r.x + r.w - 148, r.x + r.w - 88]) {
      ctx.fillStyle = '#6A659E';
      ctx.beginPath();
      ctx.roundRect(dx, floorY - 106, 48, 104, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7DD3FC';
      ctx.fillRect(dx + 10, floorY - 92, 28, 6);
      ctx.fillRect(dx + 10, floorY - 76, 28, 6);
      ctx.fillStyle = '#A7F3D0';
      ctx.fillRect(dx + 10, floorY - 60, 28, 6);
    }
  }
  ctx.restore();
}

export function renderDollhouseScene(
  ctx: CanvasRenderingContext2D,
  phase: 'morning' | 'day' | 'sunset' | 'night',
  activeRooms: Set<string>,
  nowMs: number,
  reducedMotion: boolean,
  customBackdrop?: HTMLImageElement | null,
  clubPlayerCount = 0,
  isHoveringClubPortal = false,
  hqNote: { label: string; isHover: boolean } | null = null,
  cameraZoom = 1,
): void {
  const isNight = phase === 'night';

  // Soft elliptical floating-island drop shadow beneath the sky island
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(0, 422, 60, 0, 422, 640);
  if (isNight) {
    shadowGrad.addColorStop(0, 'rgba(10, 12, 34, 0.42)');
    shadowGrad.addColorStop(0.55, 'rgba(16, 18, 48, 0.18)');
    shadowGrad.addColorStop(1, 'rgba(16, 18, 48, 0)');
  } else {
    shadowGrad.addColorStop(0, 'rgba(92, 74, 108, 0.22)');
    shadowGrad.addColorStop(0.55, 'rgba(110, 92, 126, 0.09)');
    shadowGrad.addColorStop(1, 'rgba(110, 92, 126, 0)');
  }
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 422, 640, 74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (customBackdrop) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const feathered = getFeatheredBackdropCanvas(customBackdrop, 0.065);
    ctx.drawImage(
      feathered,
      DOLLHOUSE_BOUNDS.x,
      DOLLHOUSE_BOUNDS.y,
      DOLLHOUSE_BOUNDS.width,
      DOLLHOUSE_BOUNDS.height,
    );
    ctx.restore();
  } else {
    ctx.save();

    // 1. Floating pastel clouds beneath island
    const drift = reducedMotion ? 0 : Math.sin(nowMs * 0.0007) * 6;
    ctx.fillStyle = isNight ? 'rgba(130, 128, 206, 0.52)' : 'rgba(255, 250, 255, 0.85)';
    for (const [cx, cy, rx, ry] of [
      [-520, 395, 160, 42],
      [-240, 415, 210, 48],
      [80, 412, 230, 50],
      [390, 405, 190, 44],
      [580, 390, 130, 36],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx + drift, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Mossy rock sky-island base
    ctx.fillStyle = isNight ? '#574E7D' : '#8E7B9C';
    ctx.strokeStyle = '#533E4E';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-670, 355, 1340, 42, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#78B67A';
    ctx.beginPath();
    ctx.roundRect(-680, 342, 1360, 22, 11);
    ctx.fill();
    ctx.stroke();

    // 3. Cat-ear pastel purple roof + winged star crest
    ctx.fillStyle = '#9D88D9';
    ctx.strokeStyle = '#5B436E';
    ctx.lineWidth = 3;
    // Left cat ear
    ctx.beginPath();
    ctx.moveTo(-530, -290);
    ctx.lineTo(-470, -405);
    ctx.lineTo(-340, -320);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F7B8CC';
    ctx.beginPath();
    ctx.moveTo(-495, -310);
    ctx.lineTo(-462, -378);
    ctx.lineTo(-385, -326);
    ctx.closePath();
    ctx.fill();

    // Right cat ear
    ctx.fillStyle = '#9D88D9';
    ctx.beginPath();
    ctx.moveTo(530, -290);
    ctx.lineTo(470, -405);
    ctx.lineTo(340, -320);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F7B8CC';
    ctx.beginPath();
    ctx.moveTo(495, -310);
    ctx.lineTo(462, -378);
    ctx.lineTo(385, -326);
    ctx.closePath();
    ctx.fill();

    // Main arched roof body
    ctx.fillStyle = '#9884D8';
    ctx.beginPath();
    ctx.moveTo(-660, -286);
    ctx.quadraticCurveTo(0, -430, 660, -286);
    ctx.lineTo(652, -268);
    ctx.lineTo(-652, -268);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream building shell behind rooms
    ctx.fillStyle = '#F7E7D5';
    ctx.beginPath();
    ctx.roundRect(-646, -288, 1292, 642, 16);
    ctx.fill();
    ctx.stroke();

    // Central star emblem on roof
    drawStarGem(ctx, 0, -365, 24, '#B5F3FF', '#C58F2B');

    // 4. Individual pastel rooms, windows, warm lamps & furniture
    for (const room of DOLLHOUSE_ROOMS) {
      ctx.fillStyle = room.wallTint;
      ctx.strokeStyle = '#9B7C6C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(room.x, room.y, room.w, room.h, 8);
      ctx.fill();
      ctx.stroke();

      // Wood floor strip
      ctx.fillStyle = '#E8C59E';
      ctx.fillRect(room.x + 2, room.y + room.h - 28, room.w - 4, 26);

      // Arched exterior window
      drawArchedWindow(
        ctx,
        room.x + room.w / 2,
        room.y + 34,
        room.id === 'dh-hq' ? 116 : 82,
        room.id === 'dh-hq' ? 110 : 88,
        phase,
        room.id === 'dh-hq',
      );

      drawRoomProps(ctx, room, isNight);
    }

    ctx.restore();
  }

  // Stage Spotlight Contrast: soft dim veil on standby rooms vs warm inner glow on live working rooms
  ctx.save();
  for (const room of DOLLHOUSE_ROOMS) {
    const isHot = activeRooms.has(room.department) || (room.alsoMaps?.some((d) => activeRooms.has(d)) ?? false);
    if (!isHot) {
      ctx.fillStyle = isNight ? 'rgba(18, 22, 52, 0.24)' : 'rgba(54, 44, 64, 0.08)';
      ctx.beginPath();
      ctx.roundRect(room.x + 2, room.y + 2, room.w - 4, room.h - 4, 8);
      ctx.fill();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rCx = room.x + room.w / 2;
      const rCy = room.y + room.h * 0.52;
      const spot = ctx.createRadialGradient(rCx, rCy, 16, rCx, rCy, room.w * 0.65);
      spot.addColorStop(0, isNight ? 'rgba(255, 226, 150, 0.22)' : 'rgba(255, 240, 190, 0.20)');
      spot.addColorStop(1, 'rgba(255, 232, 166, 0)');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.roundRect(room.x + 2, room.y + 2, room.w - 4, room.h - 4, 8);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.shadowColor = room.accent;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = 'rgba(255, 236, 180, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(room.x + 3, room.y + 3, room.w - 6, room.h - 6, 8);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // Embedded beam room plaques (high-contrast palette + subtle inverse-zoom legibility)
  ctx.save();
  const safeZoom = Math.max(0.55, Math.min(1.5, cameraZoom || 1));
  const plaqueFontPx = Math.max(11.5, Math.min(14, Math.round((11.5 / safeZoom) * 2) / 2));
  const plaqueH = Math.round(plaqueFontPx + 10);
  for (const room of DOLLHOUSE_ROOMS) {
    const isHot = activeRooms.has(room.department) || (room.alsoMaps?.some((d) => activeRooms.has(d)) ?? false);
    ctx.font = `700 ${plaqueFontPx}px "PingFang SC", "Microsoft YaHei UI", sans-serif`;
    const txt = isHot ? tx(`● 工作中 · ${room.label}`, `● Working · ${room.label}`) : `◆ ${room.label}`;
    const tw = ctx.measureText(txt).width + 18;
    const bx = room.id === 'dh-hq' ? room.x + 12 : room.x + 10;
    const by = room.id === 'dh-hq' ? room.y + 32 : room.y + 5;

    ctx.globalAlpha = isHot ? 1 : 0.94;
    ctx.shadowColor = 'rgba(42, 30, 22, 0.24)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1.5;
    // High-contrast sage working badge (WCAG AA > 6:1) vs crisp cream standby badge
    ctx.fillStyle = isHot ? '#2E6A56' : 'rgba(255, 250, 240, 0.96)';
    ctx.strokeStyle = isHot ? '#86D3B3' : room.accent;
    ctx.lineWidth = isHot ? 1.6 : 1.3;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, plaqueH, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();

    ctx.fillStyle = isHot ? '#FFFFFF' : '#4A3525';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + tw / 2, by + plaqueH / 2 + 0.5);
  }

  // Clickable B1 Underground Club entrance signpost on 1F right flower meadow
  const cp = DOLLHOUSE_CLUB_PORTAL;
  const cx = cp.x + cp.w / 2;
  const floatOff = !reducedMotion && isHoveringClubPortal ? -2 : 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8B5E3C';
  ctx.fillRect(cx - 5, cp.y + cp.h - 4, 10, 12);
  ctx.shadowColor = isHoveringClubPortal ? 'rgba(224, 122, 95, 0.55)' : 'rgba(61, 44, 33, 0.28)';
  ctx.shadowBlur = isHoveringClubPortal ? 12 : 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = isHoveringClubPortal ? '#FFF2E6' : 'rgba(255, 249, 238, 0.96)';
  ctx.strokeStyle = isHoveringClubPortal ? '#E07A5F' : '#C98A3A';
  ctx.lineWidth = isHoveringClubPortal ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.roundRect(cp.x, cp.y + floatOff, cp.w, cp.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 11px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = '#4A3525';
  ctx.fillText(tx('⬇ 🎮 B1 潮玩会所', '⬇ 🎮 B1 Recreation Club'), cx, cp.y + floatOff + 14);
  ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = clubPlayerCount > 0 ? '#C0563B' : '#7A6250';
  const subTxt =
    clubPlayerCount > 0
      ? tx(`🔥 ${clubPlayerCount} 人激战中 · 点击下楼`, `🔥 ${clubPlayerCount} playing · Click`)
      : tx('🌙 暂无人游玩 · 点击进入', '🌙 Empty · Click to visit');
  ctx.fillText(subTxt, cx, cp.y + floatOff + 30);

  if (hqNote) {
    const np = DOLLHOUSE_HQ_NOTE_PORTAL;
    const nCx = np.x + np.w / 2;
    const nLift = !reducedMotion && hqNote.isHover ? -1.5 : 0;
    ctx.save();
    ctx.shadowColor = hqNote.isHover ? 'rgba(224, 122, 95, 0.42)' : 'rgba(61, 44, 33, 0.2)';
    ctx.shadowBlur = hqNote.isHover ? 10 : 5;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = hqNote.isHover ? '#FFF2E6' : 'rgba(255, 249, 234, 0.96)';
    ctx.strokeStyle = hqNote.isHover ? '#E07A5F' : '#D4A15A';
    ctx.lineWidth = hqNote.isHover ? 2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(np.x, np.y + nLift, np.w, np.h, 12);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();

    // Subtle pushpin dot on top edge
    ctx.fillStyle = '#E07A5F';
    ctx.beginPath();
    ctx.arc(nCx, np.y + nLift + 1.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    ctx.fillStyle = '#5C402B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hqNote.label, nCx, np.y + nLift + np.h / 2 + 1);
    ctx.restore();
  }

  ctx.restore();
}
