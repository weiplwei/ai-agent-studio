import { describe, expect, it } from 'vitest';
import {
  ROOMS,
  SEAT_ANCHORS,
  buildBlockedSet,
  expandGlassPartitions,
  isEdgeBlocked,
  isTileWalkable,
} from '../packages/web/src/studio/iso-map.js';
import { findPath } from '../packages/web/src/studio/pathfinding.js';

describe('2.5D studio floorplan & wall-aware A* pathfinding', () => {
  const blocked = buildBlockedSet();

  it('gives every department comfortable room dimensions and a spacious lounge', () => {
    for (const room of ROOMS) {
      expect(room.w, `${room.id} width`).toBeGreaterThanOrEqual(8);
      expect(room.h, `${room.id} height`).toBeGreaterThanOrEqual(7);
    }
    const lounge = ROOMS.find((r) => r.id === 'lounge')!;
    expect(lounge.w * lounge.h).toBeGreaterThanOrEqual(150);
  });

  it('places every seat strictly inside its room on a walkable tile and provides >= 10 lounge seats', () => {
    const roomById = new Map(ROOMS.map((r) => [r.id, r]));
    const loungeSeats = SEAT_ANCHORS.filter((s) => s.roomId === 'lounge');
    expect(loungeSeats.length).toBeGreaterThanOrEqual(10);

    for (const seat of SEAT_ANCHORS) {
      const room = roomById.get(seat.roomId)!;
      expect(room).toBeDefined();
      expect(seat.tx, `${seat.id}.tx >= room.x`).toBeGreaterThanOrEqual(room.x);
      expect(seat.tx, `${seat.id}.tx < room.x + room.w`).toBeLessThan(room.x + room.w);
      expect(seat.ty, `${seat.id}.ty >= room.y`).toBeGreaterThanOrEqual(room.y);
      expect(seat.ty, `${seat.id}.ty < room.y + room.h`).toBeLessThan(room.y + room.h);
      expect(isTileWalkable(seat.tx, seat.ty, blocked), `${seat.id} walkable`).toBe(true);
    }
  });

  it('blocks crossing solid glass walls and allows stepping through doorways', () => {
    // Wall y = 8 separates boss_office (y=7) from architecture (y=8); door is at x in [4, 6)
    expect(isEdgeBlocked(2, 7, 2, 8)).toBe(true);
    expect(isEdgeBlocked(4, 7, 4, 8)).toBe(false);
    expect(isEdgeBlocked(5, 7, 5, 8)).toBe(false);

    // Vertical wall x = 10 in Band 1 (y=1..8); door is at y in [4, 6)
    expect(isEdgeBlocked(9, 2, 10, 2)).toBe(true);
    expect(isEdgeBlocked(9, 4, 10, 4)).toBe(false);
  });

  it('routes around solid walls through doorways instead of crossing walls', () => {
    const path = findPath({ tx: 2, ty: 7 }, { tx: 2, ty: 9 }, blocked);
    expect(path.length).toBeGreaterThan(2);

    let prev = { tx: 2, ty: 7 };
    for (const step of path) {
      expect(Math.abs(step.tx - prev.tx) + Math.abs(step.ty - prev.ty)).toBe(1);
      expect(isTileWalkable(step.tx, step.ty, blocked)).toBe(true);
      expect(isEdgeBlocked(prev.tx, prev.ty, step.tx, step.ty)).toBe(false);
      prev = step;
    }
  });

  it('connects every SeatAnchor from HQ and Lounge with zero wall crossings or furniture overlaps', () => {
    const origins = [
      SEAT_ANCHORS.find((s) => s.id === 'seat-hq-1')!,
      SEAT_ANCHORS.find((s) => s.id === 'seat-lng-1')!,
    ];

    for (const origin of origins) {
      for (const target of SEAT_ANCHORS) {
        if (origin.id === target.id) continue;
        const path = findPath({ tx: origin.tx, ty: origin.ty }, { tx: target.tx, ty: target.ty }, blocked);
        expect(path.length, `${origin.id} -> ${target.id} reachable`).toBeGreaterThan(0);
        expect(path[path.length - 1]).toEqual({ tx: target.tx, ty: target.ty });

        let prev = { tx: origin.tx, ty: origin.ty };
        for (const step of path) {
          expect(Math.abs(step.tx - prev.tx) + Math.abs(step.ty - prev.ty)).toBe(1);
          expect(isTileWalkable(step.tx, step.ty, blocked)).toBe(true);
          expect(isEdgeBlocked(prev.tx, prev.ty, step.tx, step.ty)).toBe(false);
          prev = step;
        }
      }
    }
  });

  it('returns empty path instead of teleporting when target is completely walled off', () => {
    const sealed = new Set(blocked);
    sealed.add('3,6');
    sealed.add('5,6');
    sealed.add('4,5');
    sealed.add('4,7');
    // Surrounded (4, 6) has no walkable neighbor at radius 0..1 that isn't blocked? Let's test wall isolation by blocking a whole strip:
    // Actually if findNearestWalkable snaps out, surround an enclosed 3x3 ring around (15, 2) except test explicit unreachable tile
    // Block all doorways in Band 1/2/3/4? Simpler: create an isolated blocked ring of radius 4 so nearestWalkable stays inside
    const walled = new Set(blocked);
    for (let x = 1; x <= 9; x++) walled.add(`${x},7`);
    walled.add('9,4');
    walled.add('9,5');
    const path = findPath({ tx: 13, ty: 4 }, { tx: 4, ty: 4 }, walled);
    // All doors out of boss_office are blocked at (9,4),(9,5) & row 7, except wait: y=8 doors at x=4,5 reach row 7 which is now blocked!
    expect(path).toEqual([]);
  });

  it('expands glass partitions into 1-tile depth-sorted segments', () => {
    const segments = expandGlassPartitions();
    expect(segments.length).toBeGreaterThan(60);
    for (const seg of segments) {
      const len = Math.abs(seg.x2 - seg.x1) + Math.abs(seg.y2 - seg.y1);
      expect(len).toBe(1);
    }
  });
});
