import { MAP_COLS, MAP_ROWS, isEdgeBlocked, isTileWalkable } from './iso-map.js';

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

export function findNearestWalkable(
  tx: number,
  ty: number,
  blocked: Set<string>,
  maxRadius = 4,
): GridStep | null {
  const cx = Math.max(1, Math.min(MAP_COLS - 2, Math.round(tx)));
  const cy = Math.max(1, Math.min(MAP_ROWS - 2, Math.round(ty)));
  if (isTileWalkable(cx, cy, blocked)) {
    return { tx: cx, ty: cy };
  }

  const visited = new Set<string>([`${cx},${cy}`]);
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: cx, y: cy, dist: 0 }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.dist >= maxRadius) continue;
    for (const d of DIRS) {
      const nx = curr.x + d.tx;
      const ny = curr.y + d.ty;
      if (nx < 1 || nx > MAP_COLS - 2 || ny < 1 || ny > MAP_ROWS - 2) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (isTileWalkable(nx, ny, blocked)) {
        return { tx: nx, ty: ny };
      }
      queue.push({ x: nx, y: ny, dist: curr.dist + 1 });
    }
  }
  return null;
}

export function findPath(
  start: GridStep,
  goal: GridStep,
  blocked: Set<string>,
): GridStep[] {
  const snappedStart = findNearestWalkable(start.tx, start.ty, blocked);
  const snappedGoal = findNearestWalkable(goal.tx, goal.ty, blocked);
  if (!snappedStart || !snappedGoal) return [];

  const sx = snappedStart.tx;
  const sy = snappedStart.ty;
  const gx = snappedGoal.tx;
  const gy = snappedGoal.ty;

  if (sx === gx && sy === gy) return [];

  const startKey = `${sx},${sy}`;
  const goalKey = `${gx},${gy}`;

  const open: Array<{ x: number; y: number; g: number; f: number }> = [
    { x: sx, y: sy, g: 0, f: Math.abs(gx - sx) + Math.abs(gy - sy) },
  ];
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const closed = new Set<string>();

  const maxIterations = MAP_COLS * MAP_ROWS * 4;
  let iterations = 0;

  while (open.length > 0 && iterations < maxIterations) {
    iterations += 1;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    const currKey = `${curr.x},${curr.y}`;
    if (closed.has(currKey)) continue;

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
      if (!isTileWalkable(nx, ny, blocked)) continue;
      if (isEdgeBlocked(curr.x, curr.y, nx, ny)) continue;

      const nKey = `${nx},${ny}`;
      if (closed.has(nKey)) continue;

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

  // Never teleport diagonally through walls if no valid path exists
  return [];
}
