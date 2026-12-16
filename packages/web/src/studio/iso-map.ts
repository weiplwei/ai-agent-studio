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
    | 'coffee_bar'
    | 'water_cooler'
    | 'snack_table'
    | 'plant'
    | 'server_rack'
    | 'drawing_board'
    | 'qa_rig'
    | 'arcade'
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
export const MAP_ROWS = 28;

export const ROOMS: RoomRect[] = [
  {
    id: 'boss_office',
    x: 1,
    y: 1,
    w: 9,
    h: 7,
    label: '老板办公室',
    accent: '#D97757',
    floorTint: '#F8EAD8',
    rugColor: '#E5B299',
  },
  {
    id: 'hq',
    x: 11,
    y: 1,
    w: 11,
    h: 7,
    label: '总指挥中心 HQ',
    accent: '#E07A5F',
    floorTint: '#F5E7CE',
    rugColor: '#E8C589',
  },
  {
    id: 'meeting_room',
    x: 23,
    y: 1,
    w: 12,
    h: 7,
    label: '会议室',
    accent: '#D49B4B',
    floorTint: '#FAF1DC',
    rugColor: '#DFC79A',
  },
  {
    id: 'architecture',
    x: 1,
    y: 9,
    w: 9,
    h: 8,
    label: '架构设计部',
    accent: '#4A7C9B',
    floorTint: '#E9F1F5',
    rugColor: '#BFD6E3',
  },
  {
    id: 'engineering',
    x: 11,
    y: 9,
    w: 14,
    h: 8,
    label: '软件开发部',
    accent: '#5B8E7D',
    floorTint: '#EAF3ED',
    rugColor: '#BBD8C9',
  },
  {
    id: 'design',
    x: 26,
    y: 9,
    w: 9,
    h: 8,
    label: '创意设计部',
    accent: '#E2849B',
    floorTint: '#FCEFF3',
    rugColor: '#F3C5D2',
  },
  {
    id: 'research',
    x: 1,
    y: 18,
    w: 8,
    h: 9,
    label: '情报研究部',
    accent: '#7B6D8D',
    floorTint: '#F0ECF5',
    rugColor: '#CCC2DB',
  },
  {
    id: 'qa',
    x: 10,
    y: 18,
    w: 8,
    h: 9,
    label: '测试与 QA 部',
    accent: '#4EA885',
    floorTint: '#E6F5EE',
    rugColor: '#B4DFCB',
  },
  {
    id: 'security_review',
    x: 19,
    y: 18,
    w: 7,
    h: 4,
    label: '代码审查与安全部',
    accent: '#C86D51',
    floorTint: '#F7ECE8',
  },
  {
    id: 'docs',
    x: 19,
    y: 23,
    w: 7,
    h: 4,
    label: '文档与知识部',
    accent: '#B58E52',
    floorTint: '#F8F2E4',
  },
  {
    id: 'devops',
    x: 27,
    y: 18,
    w: 8,
    h: 4,
    label: '运维与部署部',
    accent: '#5C768D',
    floorTint: '#ECF1F6',
  },
  {
    id: 'lounge',
    x: 27,
    y: 23,
    w: 8,
    h: 4,
    label: '温馨休息区',
    accent: '#8DAA6D',
    floorTint: '#EEF6E7',
    rugColor: '#C5DCAC',
  },
];

export const FURNITURE: FurnitureItem[] = [
  // Boss Office
  { id: 'f-boss-desk', kind: 'boss_desk', tx: 4, ty: 3, roomId: 'boss_office' },
  { id: 'f-boss-book', kind: 'bookshelf', tx: 2, ty: 2, roomId: 'boss_office' },
  { id: 'f-boss-plant', kind: 'plant', tx: 8, ty: 2, roomId: 'boss_office' },
  // HQ
  { id: 'f-hq-desk1', kind: 'desk_dual', tx: 14, ty: 3, roomId: 'hq' },
  { id: 'f-hq-wb', kind: 'whiteboard', tx: 19, ty: 2, roomId: 'hq' },
  { id: 'f-hq-plant', kind: 'plant', tx: 12, ty: 2, roomId: 'hq' },
  // Meeting Room
  { id: 'f-meet-tbl', kind: 'meeting_table', tx: 28, ty: 4, roomId: 'meeting_room' },
  { id: 'f-meet-wb', kind: 'whiteboard', tx: 26, ty: 2, roomId: 'meeting_room' },
  { id: 'f-meet-plant', kind: 'plant', tx: 33, ty: 2, roomId: 'meeting_room' },
  // Architecture
  { id: 'f-arch-desk', kind: 'desk_dual', tx: 4, ty: 12, roomId: 'architecture' },
  { id: 'f-arch-wb', kind: 'whiteboard', tx: 7, ty: 10, roomId: 'architecture' },
  { id: 'f-arch-book', kind: 'bookshelf', tx: 2, ty: 10, roomId: 'architecture' },
  // Engineering
  { id: 'f-eng-d1', kind: 'desk_dual', tx: 13, ty: 11, roomId: 'engineering' },
  { id: 'f-eng-d2', kind: 'desk_dual', tx: 18, ty: 11, roomId: 'engineering' },
  { id: 'f-eng-d3', kind: 'desk_dual', tx: 13, ty: 14, roomId: 'engineering' },
  { id: 'f-eng-d4', kind: 'desk_dual', tx: 21, ty: 14, roomId: 'engineering' },
  { id: 'f-eng-plant', kind: 'plant', tx: 23, ty: 10, roomId: 'engineering' },
  // Design
  { id: 'f-des-board', kind: 'drawing_board', tx: 29, ty: 12, roomId: 'design' },
  { id: 'f-des-desk', kind: 'desk_single', tx: 32, ty: 14, roomId: 'design' },
  { id: 'f-des-plant', kind: 'plant', tx: 27, ty: 10, roomId: 'design' },
  // Research
  { id: 'f-res-book1', kind: 'bookshelf', tx: 2, ty: 19, roomId: 'research' },
  { id: 'f-res-book2', kind: 'bookshelf', tx: 4, ty: 19, roomId: 'research' },
  { id: 'f-res-desk', kind: 'desk_dual', tx: 4, ty: 22, roomId: 'research' },
  // QA
  { id: 'f-qa-rig1', kind: 'qa_rig', tx: 12, ty: 21, roomId: 'qa' },
  { id: 'f-qa-rig2', kind: 'qa_rig', tx: 15, ty: 23, roomId: 'qa' },
  // Security Review
  { id: 'f-sec-desk', kind: 'desk_single', tx: 22, ty: 19, roomId: 'security_review' },
  // Docs
  { id: 'f-docs-desk', kind: 'desk_single', tx: 22, ty: 24, roomId: 'docs' },
  { id: 'f-docs-book', kind: 'bookshelf', tx: 20, ty: 24, roomId: 'docs' },
  // DevOps
  { id: 'f-ops-srv', kind: 'server_rack', tx: 33, ty: 19, roomId: 'devops' },
  { id: 'f-ops-desk', kind: 'desk_dual', tx: 29, ty: 19, roomId: 'devops' },
  // Cozy Lounge
  { id: 'f-lng-sofa', kind: 'sofa', tx: 29, ty: 24, roomId: 'lounge' },
  { id: 'f-lng-coffee', kind: 'coffee_bar', tx: 33, ty: 24, roomId: 'lounge' },
  { id: 'f-lng-cooler', kind: 'water_cooler', tx: 31, ty: 24, roomId: 'lounge' },
  { id: 'f-lng-snack', kind: 'snack_table', tx: 28, ty: 26, roomId: 'lounge' },
  { id: 'f-lng-arcade', kind: 'arcade', tx: 34, ty: 26, roomId: 'lounge' },
  { id: 'f-lng-cat', kind: 'cat_bed', tx: 32, ty: 26, roomId: 'lounge' },
];

export const SEAT_ANCHORS: SeatAnchor[] = [
  { id: 'seat-hq-1', roomId: 'hq', tx: 14, ty: 4, kind: 'work' },
  { id: 'seat-hq-2', roomId: 'hq', tx: 17, ty: 4, kind: 'work' },
  { id: 'seat-meet-1', roomId: 'meeting_room', tx: 27, ty: 5, kind: 'meeting' },
  { id: 'seat-meet-2', roomId: 'meeting_room', tx: 29, ty: 5, kind: 'meeting' },
  { id: 'seat-meet-3', roomId: 'meeting_room', tx: 31, ty: 5, kind: 'meeting' },
  { id: 'seat-arch-1', roomId: 'architecture', tx: 4, ty: 13, kind: 'work' },
  { id: 'seat-arch-2', roomId: 'architecture', tx: 7, ty: 12, kind: 'work' },
  { id: 'seat-eng-1', roomId: 'engineering', tx: 13, ty: 12, kind: 'work' },
  { id: 'seat-eng-2', roomId: 'engineering', tx: 18, ty: 12, kind: 'work' },
  { id: 'seat-eng-3', roomId: 'engineering', tx: 13, ty: 15, kind: 'work' },
  { id: 'seat-eng-4', roomId: 'engineering', tx: 21, ty: 15, kind: 'work' },
  { id: 'seat-des-1', roomId: 'design', tx: 29, ty: 13, kind: 'work' },
  { id: 'seat-des-2', roomId: 'design', tx: 32, ty: 15, kind: 'work' },
  { id: 'seat-res-1', roomId: 'research', tx: 4, ty: 23, kind: 'work' },
  { id: 'seat-res-2', roomId: 'research', tx: 6, ty: 21, kind: 'work' },
  { id: 'seat-qa-1', roomId: 'qa', tx: 12, ty: 22, kind: 'work' },
  { id: 'seat-qa-2', roomId: 'qa', tx: 15, ty: 24, kind: 'work' },
  { id: 'seat-sec-1', roomId: 'security_review', tx: 22, ty: 20, kind: 'work' },
  { id: 'seat-docs-1', roomId: 'docs', tx: 22, ty: 25, kind: 'work' },
  { id: 'seat-ops-1', roomId: 'devops', tx: 29, ty: 20, kind: 'work' },
  { id: 'seat-lng-1', roomId: 'lounge', tx: 28, ty: 25, kind: 'lounge' },
  { id: 'seat-lng-2', roomId: 'lounge', tx: 30, ty: 26, kind: 'lounge' },
  { id: 'seat-lng-3', roomId: 'lounge', tx: 33, ty: 25, kind: 'lounge' },
  { id: 'seat-lng-4', roomId: 'lounge', tx: 26, ty: 22, kind: 'lounge' },
  { id: 'seat-lng-5', roomId: 'lounge', tx: 21, ty: 8, kind: 'lounge' },
  { id: 'seat-lng-6', roomId: 'lounge', tx: 14, ty: 8, kind: 'lounge' },
  { id: 'seat-lng-7', roomId: 'lounge', tx: 10, ty: 15, kind: 'lounge' },
  { id: 'seat-lng-8', roomId: 'lounge', tx: 18, ty: 17, kind: 'lounge' },
  { id: 'seat-lng-9', roomId: 'lounge', tx: 25, ty: 17, kind: 'lounge' },
  { id: 'seat-lng-10', roomId: 'lounge', tx: 9, ty: 24, kind: 'lounge' },
  { id: 'seat-boss-1', roomId: 'boss_office', tx: 4, ty: 4, kind: 'work' },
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

export function buildBlockedSet(): Set<string> {
  const blocked = new Set<string>();
  for (const item of FURNITURE) {
    blocked.add(`${item.tx},${item.ty}`);
  }
  return blocked;
}
