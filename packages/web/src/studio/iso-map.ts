import type { DepartmentId } from '@studio/shared';

export interface IsoPoint {
  x: number;
  y: number;
}

export interface RoomRect {
  id: DepartmentId;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  accent: string;
  floorTint: string;
  rugColor?: string;
  /** Clear floor tile where the room's floor-level plaque sits */
  labelTile?: { tx: number; ty: number };
}

export interface PartitionDoor {
  /** Inclusive integer grid coordinate where the door opens */
  start: number;
  /** Exclusive integer grid coordinate where the door ends */
  end: number;
}

export interface GlassPartition {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Optional doorway intervals [start, end) along the wall axis */
  doors?: PartitionDoor[];
}

export interface GlassWallTileSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
}

export interface FurnitureItem {
  id: string;
  kind:
    | 'boss_desk'
    | 'desk_dual'
    | 'desk_single'
    | 'whiteboard'
    | 'bookshelf'
    | 'meeting_table'
    | 'sofa'
    | 'sofa_corner'
    | 'coffee_bar'
    | 'water_cooler'
    | 'snack_table'
    | 'plant'
    | 'server_rack'
    | 'drawing_board'
    | 'qa_rig'
    | 'arcade'
    | 'pinball'
    | 'foosball'
    | 'vending_machine'
    | 'cat_bed';
  tx: number;
  ty: number;
  roomId: DepartmentId;
  facing?: 'se' | 'sw';
}

export interface SeatAnchor {
  id: string;
  roomId: DepartmentId;
  tx: number;
  ty: number;
  kind: 'work' | 'meeting' | 'lounge';
}

export const MAP_COLS = 36;
export const MAP_ROWS = 32;

export const ROOMS: RoomRect[] = [
  // Band 1: y = 1..7 (h = 7)
  {
    id: 'boss_office',
    x: 1,
    y: 1,
    w: 9,
    h: 7,
    label: '老板办公室',
    accent: '#D97757',
    floorTint: '#F2DCBE',
    rugColor: '#D98E73',
    labelTile: { tx: 7, ty: 7 },
  },
  {
    id: 'hq',
    x: 10,
    y: 1,
    w: 13,
    h: 7,
    label: '总指挥中心 HQ',
    accent: '#E07A5F',
    floorTint: '#F3DFC1',
    rugColor: '#E4B86D',
    labelTile: { tx: 16, ty: 6 },
  },
  {
    id: 'meeting_room',
    x: 23,
    y: 1,
    w: 12,
    h: 7,
    label: '会议室',
    accent: '#D49B4B',
    floorTint: '#F6E8CC',
    rugColor: '#CFAF7D',
    labelTile: { tx: 29, ty: 6 },
  },

  // Band 2: y = 8..15 (h = 8)
  {
    id: 'architecture',
    x: 1,
    y: 8,
    w: 9,
    h: 8,
    label: '架构设计部',
    accent: '#4A7C9B',
    floorTint: '#EAE3D5',
    rugColor: '#8EB5CC',
    labelTile: { tx: 3, ty: 14 },
  },
  {
    id: 'engineering',
    x: 10,
    y: 8,
    w: 15,
    h: 8,
    label: '软件开发部',
    accent: '#5B8E7D',
    floorTint: '#EDE4D3',
    rugColor: '#88BEA6',
    labelTile: { tx: 17, ty: 14 },
  },
  {
    id: 'design',
    x: 25,
    y: 8,
    w: 10,
    h: 8,
    label: '创意设计部',
    accent: '#E2849B',
    floorTint: '#F4E6E8',
    rugColor: '#E8A5B8',
    labelTile: { tx: 30, ty: 14 },
  },

  // Band 3: y = 16..22 (h = 7)
  {
    id: 'research',
    x: 1,
    y: 16,
    w: 9,
    h: 7,
    label: '情报研究部',
    accent: '#7B6D8D',
    floorTint: '#ECE6EE',
    rugColor: '#B19FC8',
    labelTile: { tx: 5, ty: 21 },
  },
  {
    id: 'qa',
    x: 10,
    y: 16,
    w: 9,
    h: 7,
    label: '测试与 QA 部',
    accent: '#4EA885',
    floorTint: '#E1ECE7',
    rugColor: '#84C9AB',
    labelTile: { tx: 14, ty: 21 },
  },
  {
    id: 'security_review',
    x: 19,
    y: 16,
    w: 8,
    h: 7,
    label: '代码审查与安全部',
    accent: '#C86D51',
    floorTint: '#EFE3DC',
    rugColor: '#D69984',
    labelTile: { tx: 23, ty: 21 },
  },
  {
    id: 'devops',
    x: 27,
    y: 16,
    w: 8,
    h: 7,
    label: '运维与部署部',
    accent: '#5C768D',
    floorTint: '#DFE6EE',
    rugColor: '#91ABC2',
    labelTile: { tx: 31, ty: 21 },
  },

  // Band 4: y = 23..30 (h = 8) — Spacious Bottom Wing with Docs + Full-Width Break Lounge
  {
    id: 'docs',
    x: 1,
    y: 23,
    w: 10,
    h: 8,
    label: '文档与知识部',
    accent: '#B58E52',
    floorTint: '#F3EBD8',
    rugColor: '#D1B27A',
    labelTile: { tx: 6, ty: 29 },
  },
  {
    id: 'lounge',
    x: 11,
    y: 23,
    w: 24,
    h: 8,
    label: '温馨休息区',
    accent: '#8DAA6D',
    floorTint: '#E8F0DF',
    rugColor: '#A9C887',
    labelTile: { tx: 23, ty: 29 },
  },
];

/**
 * Exact integer grid-edge glass partitions separating all 12 rooms.
 * Walls sit on exact tile boundaries (x = const or y = const) with T-junction closure.
 */
export const GLASS_PARTITIONS: GlassPartition[] = [
  // Band 1 vertical dividers (y = 1..8)
  { x1: 10, y1: 1, x2: 10, y2: 8, doors: [{ start: 4, end: 6 }] },
  { x1: 23, y1: 1, x2: 23, y2: 8, doors: [{ start: 4, end: 6 }] },

  // Band 1 / Band 2 horizontal glass wall (y = 8)
  {
    x1: 1,
    y1: 8,
    x2: 35,
    y2: 8,
    doors: [
      { start: 4, end: 6 },
      { start: 15, end: 18 },
      { start: 28, end: 30 },
    ],
  },

  // Band 2 vertical dividers (y = 8..16)
  { x1: 10, y1: 8, x2: 10, y2: 16, doors: [{ start: 11, end: 13 }] },
  { x1: 25, y1: 8, x2: 25, y2: 16, doors: [{ start: 11, end: 13 }] },

  // Band 2 / Band 3 horizontal glass wall (y = 16)
  {
    x1: 1,
    y1: 16,
    x2: 35,
    y2: 16,
    doors: [
      { start: 4, end: 6 },
      { start: 13, end: 16 },
      { start: 21, end: 23 },
      { start: 29, end: 31 },
    ],
  },

  // Band 3 vertical dividers (y = 16..23)
  { x1: 10, y1: 16, x2: 10, y2: 23, doors: [{ start: 18, end: 20 }] },
  { x1: 19, y1: 16, x2: 19, y2: 23, doors: [{ start: 18, end: 20 }] },
  { x1: 27, y1: 16, x2: 27, y2: 23, doors: [{ start: 18, end: 20 }] },

  // Band 3 / Band 4 horizontal glass wall (y = 23)
  {
    x1: 1,
    y1: 23,
    x2: 35,
    y2: 23,
    doors: [
      { start: 4, end: 6 },
      { start: 13, end: 16 },
      { start: 21, end: 24 },
      { start: 29, end: 32 },
    ],
  },

  // Band 4 vertical divider (y = 23..31)
  { x1: 11, y1: 23, x2: 11, y2: 31, doors: [{ start: 26, end: 28 }] },
];

export const FURNITURE: FurnitureItem[] = [
  // Boss Office (x: 1..9, y: 1..7)
  { id: 'f-boss-book', kind: 'bookshelf', tx: 2, ty: 2, roomId: 'boss_office', facing: 'se' },
  { id: 'f-boss-desk', kind: 'boss_desk', tx: 4, ty: 3, roomId: 'boss_office' },
  { id: 'f-boss-sofa', kind: 'sofa', tx: 6, ty: 5, roomId: 'boss_office', facing: 'sw' },
  { id: 'f-boss-plant', kind: 'plant', tx: 8, ty: 2, roomId: 'boss_office' },

  // HQ (x: 10..22, y: 1..7)
  { id: 'f-hq-plant', kind: 'plant', tx: 11, ty: 2, roomId: 'hq' },
  { id: 'f-hq-desk1', kind: 'desk_dual', tx: 13, ty: 3, roomId: 'hq' },
  { id: 'f-hq-wb', kind: 'whiteboard', tx: 16, ty: 2, roomId: 'hq' },
  { id: 'f-hq-desk2', kind: 'desk_dual', tx: 18, ty: 3, roomId: 'hq' },
  { id: 'f-hq-cooler', kind: 'water_cooler', tx: 21, ty: 2, roomId: 'hq' },

  // Meeting Room (x: 23..34, y: 1..7)
  { id: 'f-meet-plant', kind: 'plant', tx: 24, ty: 2, roomId: 'meeting_room' },
  { id: 'f-meet-wb', kind: 'whiteboard', tx: 27, ty: 2, roomId: 'meeting_room' },
  { id: 'f-meet-tbl', kind: 'meeting_table', tx: 29, ty: 4, roomId: 'meeting_room' },
  { id: 'f-meet-vending', kind: 'vending_machine', tx: 33, ty: 2, roomId: 'meeting_room' },

  // Architecture (x: 1..9, y: 8..15)
  { id: 'f-arch-book', kind: 'bookshelf', tx: 2, ty: 9, roomId: 'architecture', facing: 'sw' },
  { id: 'f-arch-wb', kind: 'whiteboard', tx: 6, ty: 9, roomId: 'architecture' },
  { id: 'f-arch-desk', kind: 'desk_dual', tx: 4, ty: 11, roomId: 'architecture' },
  { id: 'f-arch-desk2', kind: 'desk_single', tx: 7, ty: 12, roomId: 'architecture' },

  // Engineering (x: 10..24, y: 8..15)
  { id: 'f-eng-d1', kind: 'desk_dual', tx: 13, ty: 10, roomId: 'engineering' },
  { id: 'f-eng-d2', kind: 'desk_dual', tx: 19, ty: 10, roomId: 'engineering' },
  { id: 'f-eng-d3', kind: 'desk_dual', tx: 13, ty: 13, roomId: 'engineering' },
  { id: 'f-eng-foos', kind: 'foosball', tx: 17, ty: 12, roomId: 'engineering' },
  { id: 'f-eng-d4', kind: 'desk_dual', tx: 21, ty: 13, roomId: 'engineering' },
  { id: 'f-eng-plant', kind: 'plant', tx: 23, ty: 9, roomId: 'engineering' },

  // Design (x: 25..34, y: 8..15)
  { id: 'f-des-plant', kind: 'plant', tx: 26, ty: 9, roomId: 'design' },
  { id: 'f-des-board', kind: 'drawing_board', tx: 28, ty: 11, roomId: 'design' },
  { id: 'f-des-desk', kind: 'desk_dual', tx: 31, ty: 12, roomId: 'design' },
  { id: 'f-des-book', kind: 'bookshelf', tx: 33, ty: 9, roomId: 'design', facing: 'se' },

  // Research (x: 1..9, y: 16..22)
  { id: 'f-res-book1', kind: 'bookshelf', tx: 2, ty: 17, roomId: 'research', facing: 'sw' },
  { id: 'f-res-book2', kind: 'bookshelf', tx: 7, ty: 17, roomId: 'research', facing: 'se' },
  { id: 'f-res-desk', kind: 'desk_dual', tx: 4, ty: 19, roomId: 'research' },
  { id: 'f-res-desk2', kind: 'desk_single', tx: 7, ty: 19, roomId: 'research' },
  { id: 'f-res-plant', kind: 'plant', tx: 2, ty: 21, roomId: 'research' },

  // QA (x: 10..18, y: 16..22)
  { id: 'f-qa-wb', kind: 'whiteboard', tx: 14, ty: 17, roomId: 'qa' },
  { id: 'f-qa-rig1', kind: 'qa_rig', tx: 12, ty: 19, roomId: 'qa' },
  { id: 'f-qa-rig2', kind: 'qa_rig', tx: 16, ty: 19, roomId: 'qa' },
  { id: 'f-qa-plant', kind: 'plant', tx: 11, ty: 21, roomId: 'qa' },

  // Security Review (x: 19..26, y: 16..22)
  { id: 'f-sec-book', kind: 'bookshelf', tx: 20, ty: 17, roomId: 'security_review', facing: 'sw' },
  { id: 'f-sec-desk', kind: 'desk_dual', tx: 22, ty: 19, roomId: 'security_review' },
  { id: 'f-sec-desk2', kind: 'desk_single', tx: 25, ty: 19, roomId: 'security_review' },
  { id: 'f-sec-plant', kind: 'plant', tx: 25, ty: 17, roomId: 'security_review' },

  // DevOps (x: 27..34, y: 16..22)
  { id: 'f-ops-srv2', kind: 'server_rack', tx: 31, ty: 17, roomId: 'devops' },
  { id: 'f-ops-srv', kind: 'server_rack', tx: 33, ty: 17, roomId: 'devops' },
  { id: 'f-ops-desk', kind: 'desk_dual', tx: 29, ty: 19, roomId: 'devops' },
  { id: 'f-ops-desk2', kind: 'desk_single', tx: 32, ty: 19, roomId: 'devops' },

  // Docs (x: 1..10, y: 23..30)
  { id: 'f-docs-book', kind: 'bookshelf', tx: 2, ty: 24, roomId: 'docs', facing: 'sw' },
  { id: 'f-docs-book2', kind: 'bookshelf', tx: 8, ty: 24, roomId: 'docs', facing: 'se' },
  { id: 'f-docs-desk', kind: 'desk_dual', tx: 4, ty: 26, roomId: 'docs' },
  { id: 'f-docs-desk2', kind: 'desk_single', tx: 7, ty: 26, roomId: 'docs' },
  { id: 'f-docs-plant', kind: 'plant', tx: 2, ty: 29, roomId: 'docs' },

  // Spacious Cozy Arcade & Break Lounge (x: 11..34, y: 23..30)
  // Zone A: Sofa & Cat Nap Corner (left)
  { id: 'f-lng-plant1', kind: 'plant', tx: 12, ty: 24, roomId: 'lounge' },
  { id: 'f-lng-sofa1', kind: 'sofa_corner', tx: 13, ty: 25, roomId: 'lounge', facing: 'se' },
  { id: 'f-lng-snack', kind: 'snack_table', tx: 16, ty: 26, roomId: 'lounge' },
  { id: 'f-lng-cat', kind: 'cat_bed', tx: 13, ty: 28, roomId: 'lounge' },
  // Zone B: Café & Social Sofa (center)
  { id: 'f-lng-coffee', kind: 'coffee_bar', tx: 20, ty: 25, roomId: 'lounge' },
  { id: 'f-lng-cooler', kind: 'water_cooler', tx: 23, ty: 25, roomId: 'lounge' },
  { id: 'f-lng-sofa2', kind: 'sofa', tx: 21, ty: 27, roomId: 'lounge', facing: 'se' },
  // Zone C: Foosball & Arcade Corner (right)
  { id: 'f-lng-foos', kind: 'foosball', tx: 27, ty: 25, roomId: 'lounge' },
  { id: 'f-lng-vending', kind: 'vending_machine', tx: 32, ty: 24, roomId: 'lounge' },
  { id: 'f-lng-pinball', kind: 'pinball', tx: 30, ty: 27, roomId: 'lounge' },
  { id: 'f-lng-arcade', kind: 'arcade', tx: 33, ty: 27, roomId: 'lounge' },
  { id: 'f-lng-plant2', kind: 'plant', tx: 33, ty: 29, roomId: 'lounge' },
];

export const SEAT_ANCHORS: SeatAnchor[] = [
  // Work desks (always aligned directly in front of the workstation at desk.ty + 1)
  { id: 'seat-boss-1', roomId: 'boss_office', tx: 4, ty: 4, kind: 'work' },
  { id: 'seat-hq-1', roomId: 'hq', tx: 13, ty: 4, kind: 'work' },
  { id: 'seat-hq-2', roomId: 'hq', tx: 18, ty: 4, kind: 'work' },
  { id: 'seat-meet-1', roomId: 'meeting_room', tx: 28, ty: 5, kind: 'meeting' },
  { id: 'seat-meet-2', roomId: 'meeting_room', tx: 29, ty: 5, kind: 'meeting' },
  { id: 'seat-meet-3', roomId: 'meeting_room', tx: 30, ty: 5, kind: 'meeting' },
  { id: 'seat-arch-1', roomId: 'architecture', tx: 4, ty: 12, kind: 'work' },
  { id: 'seat-arch-2', roomId: 'architecture', tx: 7, ty: 13, kind: 'work' },
  { id: 'seat-eng-1', roomId: 'engineering', tx: 13, ty: 11, kind: 'work' },
  { id: 'seat-eng-2', roomId: 'engineering', tx: 19, ty: 11, kind: 'work' },
  { id: 'seat-eng-3', roomId: 'engineering', tx: 13, ty: 14, kind: 'work' },
  { id: 'seat-eng-4', roomId: 'engineering', tx: 21, ty: 14, kind: 'work' },
  { id: 'seat-des-1', roomId: 'design', tx: 28, ty: 12, kind: 'work' },
  { id: 'seat-des-2', roomId: 'design', tx: 31, ty: 13, kind: 'work' },
  { id: 'seat-res-1', roomId: 'research', tx: 4, ty: 20, kind: 'work' },
  { id: 'seat-res-2', roomId: 'research', tx: 7, ty: 20, kind: 'work' },
  { id: 'seat-qa-1', roomId: 'qa', tx: 12, ty: 20, kind: 'work' },
  { id: 'seat-qa-2', roomId: 'qa', tx: 16, ty: 20, kind: 'work' },
  { id: 'seat-sec-1', roomId: 'security_review', tx: 22, ty: 20, kind: 'work' },
  { id: 'seat-sec-2', roomId: 'security_review', tx: 25, ty: 20, kind: 'work' },
  { id: 'seat-ops-1', roomId: 'devops', tx: 29, ty: 20, kind: 'work' },
  { id: 'seat-ops-2', roomId: 'devops', tx: 32, ty: 20, kind: 'work' },
  { id: 'seat-docs-1', roomId: 'docs', tx: 4, ty: 27, kind: 'work' },
  { id: 'seat-docs-2', roomId: 'docs', tx: 7, ty: 27, kind: 'work' },

  // 12 spacious lounge seats strictly inside lounge (x: 11..34, y: 23..30), well separated
  { id: 'seat-lng-1', roomId: 'lounge', tx: 12, ty: 26, kind: 'lounge' },
  { id: 'seat-lng-2', roomId: 'lounge', tx: 14, ty: 27, kind: 'lounge' },
  { id: 'seat-lng-3', roomId: 'lounge', tx: 17, ty: 25, kind: 'lounge' },
  { id: 'seat-lng-4', roomId: 'lounge', tx: 17, ty: 28, kind: 'lounge' },
  { id: 'seat-lng-5', roomId: 'lounge', tx: 19, ty: 26, kind: 'lounge' },
  { id: 'seat-lng-6', roomId: 'lounge', tx: 20, ty: 28, kind: 'lounge' },
  { id: 'seat-lng-7', roomId: 'lounge', tx: 23, ty: 26, kind: 'lounge' },
  { id: 'seat-lng-8', roomId: 'lounge', tx: 24, ty: 28, kind: 'lounge' },
  { id: 'seat-lng-9', roomId: 'lounge', tx: 26, ty: 26, kind: 'lounge' },
  { id: 'seat-lng-10', roomId: 'lounge', tx: 28, ty: 28, kind: 'lounge' },
  { id: 'seat-lng-11', roomId: 'lounge', tx: 31, ty: 25, kind: 'lounge' },
  { id: 'seat-lng-12', roomId: 'lounge', tx: 31, ty: 28, kind: 'lounge' },
];

export const TILE_W = 46;
export const TILE_H = 23;

export function tileToScreen(tx: number, ty: number): IsoPoint {
  return {
    x: (tx - ty) * (TILE_W / 2),
    y: (tx + ty) * (TILE_H / 2),
  };
}

export function screenToTile(sx: number, sy: number): IsoPoint {
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  return {
    x: (sx / halfW + sy / halfH) / 2,
    y: (sy / halfH - sx / halfW) / 2,
  };
}

export const WORLD_BOUNDS = (() => {
  const minX = tileToScreen(0, MAP_ROWS).x - 36;
  const maxX = tileToScreen(MAP_COLS, 0).x + 36;
  const minY = tileToScreen(0, 0).y - 56;
  const maxY = tileToScreen(MAP_COLS, MAP_ROWS).y + 42;
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
})();

export function getFurnitureFootprint(item: FurnitureItem): Array<{ tx: number; ty: number }> {
  switch (item.kind) {
    case 'meeting_table':
      return [
        { tx: item.tx - 1, ty: item.ty },
        { tx: item.tx, ty: item.ty },
        { tx: item.tx + 1, ty: item.ty },
      ];
    case 'boss_desk':
    case 'sofa':
    case 'sofa_corner':
    case 'foosball':
      return [
        { tx: item.tx, ty: item.ty },
        { tx: item.tx + 1, ty: item.ty },
      ];
    default:
      return [{ tx: item.tx, ty: item.ty }];
  }
}

export function buildBlockedSet(): Set<string> {
  const blocked = new Set<string>();
  for (const item of FURNITURE) {
    for (const cell of getFurnitureFootprint(item)) {
      blocked.add(`${cell.tx},${cell.ty}`);
    }
  }
  return blocked;
}

export function isTileWalkable(tx: number, ty: number, blocked: Set<string>): boolean {
  if (tx < 1 || tx > MAP_COLS - 2 || ty < 1 || ty > MAP_ROWS - 2) return false;
  return !blocked.has(`${tx},${ty}`);
}

/**
 * Checks whether stepping directly from cardinal tile (ax, ay) to (bx, by) crosses a solid glass wall.
 */
export function isEdgeBlocked(ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return true;

  if (dy === 0) {
    // Crossing vertical boundary between col min(ax, bx) and col max(ax, bx) at row = ay
    const wallX = Math.max(ax, bx);
    const row = ay;
    for (const p of GLASS_PARTITIONS) {
      if (p.x1 === p.x2 && p.x1 === wallX && row >= p.y1 && row < p.y2) {
        const isDoor = p.doors?.some((d) => row >= d.start && row < d.end) ?? false;
        if (!isDoor) return true;
      }
    }
    return false;
  }

  // Crossing horizontal boundary between row min(ay, by) and row max(ay, by) at col = ax
  const wallY = Math.max(ay, by);
  const col = ax;
  for (const p of GLASS_PARTITIONS) {
    if (p.y1 === p.y2 && p.y1 === wallY && col >= p.x1 && col < p.x2) {
      const isDoor = p.doors?.some((d) => col >= d.start && col < d.end) ?? false;
      if (!isDoor) return true;
    }
  }
  return false;
}

/**
 * Splits every glass partition (skipping doorways) into 1-tile segments with accurate depth keys.
 */
export function expandGlassPartitions(): GlassWallTileSegment[] {
  const segments: GlassWallTileSegment[] = [];
  for (const p of GLASS_PARTITIONS) {
    const isVert = p.x1 === p.x2;
    const start = isVert ? p.y1 : p.x1;
    const end = isVert ? p.y2 : p.x2;
    for (let pos = start; pos < end; pos += 1) {
      const inDoor = p.doors?.some((d) => pos >= d.start && pos < d.end) ?? false;
      if (inDoor) continue;
      if (isVert) {
        segments.push({
          x1: p.x1,
          y1: pos,
          x2: p.x1,
          y2: pos + 1,
          depth: p.x1 + (pos + 0.5),
        });
      } else {
        segments.push({
          x1: pos,
          y1: p.y1,
          x2: pos + 1,
          y2: p.y1,
          depth: pos + 0.5 + p.y1,
        });
      }
    }
  }
  return segments;
}
