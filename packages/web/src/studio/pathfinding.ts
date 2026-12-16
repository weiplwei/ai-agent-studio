import { MAP_COLS, MAP_ROWS } from './iso-map.js';

export interface GridStep {
  tx: number;
  ty: number;
}

const DIRS: GridStep[] = [
  { tx: 1, ty: 0 },
  { tx: -1, ty: 0 },
  { tx: 0, ty: 1 },
  { tx: 0, ty: -1 },
];

export function findPath(
  start: GridStep,
  goal: GridStep,
  blocked: Set<string>,
): GridStep[] {
  const sx = Math.max(0, Math.min(MAP_COLS - 1, Math.round(start.tx)));
  const sy = Math.max(0, Math.min(MAP_ROWS - 1, Math.round(start.ty)));
  const gx = Math.max(0, Math.min(MAP_COLS - 1, Math.round(goal.tx)));
  const gy = Math.max(0, Math.min(MAP_ROWS - 1, Math.round(goal.ty)));

  if (sx === gx && sy === gy) return [];

  const startKey = `${sx},${sy}`;
  const goalKey = `${gx},${gy}`;

  const open: Array<{ x: number; y: number; g: number; f: number }> = [
    { x: sx, y: sy, g: 0, f: Math.abs(gx - sx) + Math.abs(gy - sy) },
  ];
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const closed = new Set<string>();

  let iterations = 0;
  while (open.length > 0 && iterations < 1200) {
    iterations += 1;
    open.sort((a, b) => a.f - b.f);
    const curr = open.shift()!;
    const currKey = `${curr.x},${curr.y}`;
    if (currKey === goalKey) {
      const path: GridStep[] = [];
      let trace = goalKey;
      while (trace !== startKey) {
        const [px, py] = trace.split(',').map(Number);
        path.unshift({ tx: px, ty: py });
        const prev = cameFrom.get(trace);
        if (!prev) break;
        trace = prev;
      }
      return path;
    }

    closed.add(currKey);

    for (const d of DIRS) {
      const nx = curr.x + d.tx;
      const ny = curr.y + d.ty;
      if (nx < 0 || ny < 0 || nx >= MAP_COLS || ny >= MAP_ROWS) continue;
      const nKey = `${nx},${ny}`;
      if (closed.has(nKey)) continue;
      if (blocked.has(nKey) && nKey !== goalKey) continue;

      const tentativeG = curr.g + 1;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, currKey);
        gScore.set(nKey, tentativeG);
        const f = tentativeG + Math.abs(gx - nx) + Math.abs(gy - ny);
        open.push({ x: nx, y: ny, g: tentativeG, f });
      }
    }
  }

  return [{ tx: gx, ty: gy }];
}
