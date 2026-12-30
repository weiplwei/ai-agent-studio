import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDefaultRoster, DEPARTMENTS, type DepartmentId } from '@studio/shared';
import { getAtmosphereOverlay } from '../packages/web/src/studio/atmosphere.js';
import { resolveSafePoseForCharacter } from '../packages/web/src/studio/crosspet-sprites.js';
import {
  DOLLHOUSE_BOUNDS,
  DOLLHOUSE_CLUB_PORTAL,
  DOLLHOUSE_GARDEN_CAP,
  DOLLHOUSE_GARDEN_ZONE,
  DOLLHOUSE_LOUNGE_CAP,
  DOLLHOUSE_ROOMS,
  getDollhouseRoomForDepartment,
  getDollhouseSlotPosition,
  hitTestDollhouseClubPortal,
  hitTestDollhouseRoom,
  planDollhouseIdleZones,
  splitIdleMainVsClub,
} from '../packages/web/src/studio/dollhouse-scene.js';
import {
  CLUB_RETURN_PORTAL,
  hitTestClubReturnPortal,
} from '../packages/web/src/studio/recreation-club.js';
import { buildBlockedSet, isTileWalkable } from '../packages/web/src/studio/iso-map.js';
import { findNearestWalkable } from '../packages/web/src/studio/pathfinding.js';

describe('Night atmosphere lighting, Starlight Dollhouse & grab/drop invariants', () => {
  it('uses warm-interior night lighting without darkening characters with a dark tint veil', () => {
    const night = getAtmosphereOverlay('night');
    expect(night.isNight).toBe(true);
    expect(night.tintColor).toBeNull();
  });

  it('keeps all 9 Dollhouse rooms cleanly inside DOLLHOUSE_BOUNDS and maps every department', () => {
    expect(DOLLHOUSE_ROOMS.length).toBe(9);
    expect(DOLLHOUSE_BOUNDS.width / DOLLHOUSE_BOUNDS.height).toBeCloseTo(1.5, 2);

    for (const r of DOLLHOUSE_ROOMS) {
      expect(r.x).toBeGreaterThanOrEqual(DOLLHOUSE_BOUNDS.x);
      expect(r.y).toBeGreaterThanOrEqual(DOLLHOUSE_BOUNDS.y);
      expect(r.x + r.w).toBeLessThanOrEqual(DOLLHOUSE_BOUNDS.x + DOLLHOUSE_BOUNDS.width);
      expect(r.y + r.h).toBeLessThanOrEqual(DOLLHOUSE_BOUNDS.y + DOLLHOUSE_BOUNDS.height);

      // Every indoor live & standby anchor keeps its nameplate strictly inside the room floor
      for (const mode of ['live', 'standby'] as const) {
        const pos = getDollhouseSlotPosition(r.id, 0, 1, mode);
        expect(pos.y + 24).toBeLessThanOrEqual(r.y + r.h);
      }
    }

    const hq = getDollhouseRoomForDepartment('hq');
    expect(hq.floor).toBe(3);
    expect(hq.id).toBe('dh-hq');

    const lounge = getDollhouseRoomForDepartment('lounge');
    expect(lounge.floor).toBe(1);
    expect(lounge.id).toBe('dh-lounge');

    for (const dept of Object.keys(DEPARTMENTS) as DepartmentId[]) {
      const mapped = getDollhouseRoomForDepartment(dept);
      expect(mapped).toBeDefined();
      const centerHit = hitTestDollhouseRoom(mapped.x + mapped.w / 2, mapped.y + mapped.h / 2);
      expect(centerHit?.id).toBe(mapped.id);
    }

    const gardenHit = hitTestDollhouseRoom(
      DOLLHOUSE_GARDEN_ZONE.x + DOLLHOUSE_GARDEN_ZONE.w / 2,
      DOLLHOUSE_GARDEN_ZONE.y + 20,
    );
    expect(gardenHit?.id).toBe('dh-garden');
    expect(hitTestDollhouseRoom(-9999, -9999)).toBeNull();
  });

  it('caps Café Lounge and Lawn Garden and spreads all 10 idle employees cleanly without crowding', () => {
    const roster = createDefaultRoster();
    const actors = roster.map((r) => ({
      key: `roster:${r.id}`,
      department: r.department,
      isLive: false,
      manualZoneId: null,
    }));

    const plan = planDollhouseIdleZones(actors, 0);
    const counts = new Map<string, number>();
    for (const zone of plan.values()) {
      counts.set(zone, (counts.get(zone) ?? 0) + 1);
    }
    expect(counts.get('dh-lounge') ?? 0).toBeLessThanOrEqual(DOLLHOUSE_LOUNGE_CAP);
    expect(counts.get('dh-garden') ?? 0).toBeLessThanOrEqual(DOLLHOUSE_GARDEN_CAP);
    for (const [zone, count] of counts.entries()) {
      if (zone !== 'dh-lounge' && zone !== 'dh-garden') {
        expect(count).toBeLessThanOrEqual(2);
      }
    }

    // Live agent exclusively claims its room and evicts idle standby visitors
    const liveActors = actors.map((a, i) => (i === 0 ? { ...a, isLive: true } : a));
    const livePlan = planDollhouseIdleZones(liveActors, 1);
    const hqZone = livePlan.get(liveActors[0].key);
    expect(hqZone).toBe('dh-hq');
    for (let i = 1; i < liveActors.length; i += 1) {
      expect(livePlan.get(liveActors[i].key)).not.toBe('dh-hq');
    }

    // Verify all 3 café lounge slots sit cleanly inside the café room without clipping
    const lounge = getDollhouseRoomForDepartment('lounge');
    const seen = new Set<string>();
    for (let i = 0; i < DOLLHOUSE_LOUNGE_CAP; i += 1) {
      const pos = getDollhouseSlotPosition('dh-lounge', i, DOLLHOUSE_LOUNGE_CAP, 'standby');
      expect(pos.x).toBeGreaterThanOrEqual(lounge.x + 20);
      expect(pos.x).toBeLessThanOrEqual(lounge.x + lounge.w - 20);
      expect(pos.y + 24).toBeLessThanOrEqual(lounge.y + lounge.h);
      seen.add(`${Math.round(pos.x)},${Math.round(pos.y)}`);
    }
    expect(seen.size).toBe(DOLLHOUSE_LOUNGE_CAP);
  });

  it('bundles valid HD 2496x1664 Dollhouse + B1 Club + Roof + Dorm WebP backdrops and 8 transparent pet WebPs', () => {
    const bgDir = path.resolve(process.cwd(), 'packages', 'web', 'public', 'studio-bg');
    for (const name of [
      'dollhouse_day',
      'dollhouse_night',
      'dollhouse_club_day',
      'dollhouse_club_night',
      'dollhouse_roof_day',
      'dollhouse_roof_night',
      'dollhouse_dorm_day',
      'dollhouse_dorm_night',
    ] as const) {
      const file = path.join(bgDir, `${name}.webp`);
      expect(fs.existsSync(file), `${name}.webp missing`).toBe(true);
      const buf = fs.readFileSync(file);
      expect(buf.length, `${name}.webp too small`).toBeGreaterThan(50_000);
      expect(buf.length, `${name}.webp exceeds 2.5 MB`).toBeLessThan(2_500_000);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      if (buf.subarray(12, 16).toString('ascii') === 'VP8X') {
        const width = 1 + buf.readUIntLE(24, 3);
        const height = 1 + buf.readUIntLE(27, 3);
        expect(width).toBe(2496);
        expect(height).toBe(1664);
      }
    }

    const petDir = path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'pets');
    for (const pet of [
      'husky',
      'golden',
      'ragdoll',
      'shiba',
      'calico',
      'british_blue',
      'orange_tabby',
      'penguin',
    ] as const) {
      const file = path.join(petDir, `${pet}.webp`);
      expect(fs.existsSync(file), `${pet}.webp missing`).toBe(true);
      const buf = fs.readFileSync(file);
      expect(buf.length).toBeGreaterThan(5_000);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
  });

  it('enforces strict zero-cloning between Main Building and B1 Club and exposes hit-testable portals', () => {
    const roster = createDefaultRoster();
    const actors = roster.map((r, i) => ({
      key: `roster:${r.id}`,
      department: r.department,
      isLive: i === 0,
      manualFloor: null as 'main' | 'club' | null,
    }));

    const split = splitIdleMainVsClub(actors, 0);
    expect(split.mainKeys.has(actors[0].key)).toBe(true);
    expect(split.clubKeys.has(actors[0].key)).toBe(false);
    expect(split.mainKeys.size + split.clubKeys.size).toBe(actors.length);
    for (const k of split.clubKeys) {
      expect(split.mainKeys.has(k)).toBe(false);
    }

    // 'all': every idle employee joins B1, live agent strictly stays in Main Building
    const splitAll = splitIdleMainVsClub(actors, 0, 'all');
    expect(splitAll.mainKeys.has(actors[0].key)).toBe(true);
    expect(splitAll.clubKeys.size).toBe(actors.length - 1);

    // 'empty': 0 employees in B1
    const splitEmpty = splitIdleMainVsClub(actors, 0, 'empty');
    expect(splitEmpty.clubKeys.size).toBe(0);
    expect(splitEmpty.mainKeys.size).toBe(actors.length);

    // 'auto' naturally hits both 0 and all idle across rotation ticks while keeping live upstairs
    const countsAcrossTicks = Array.from({ length: 8 }, (_, t) => splitIdleMainVsClub(actors, t, 'auto').clubKeys.size);
    expect(countsAcrossTicks).toContain(0);
    expect(countsAcrossTicks).toContain(actors.length - 1);

    expect(
      hitTestDollhouseClubPortal(
        DOLLHOUSE_CLUB_PORTAL.x + DOLLHOUSE_CLUB_PORTAL.w / 2,
        DOLLHOUSE_CLUB_PORTAL.y + DOLLHOUSE_CLUB_PORTAL.h / 2,
      ),
    ).toBe(true);
    expect(hitTestDollhouseClubPortal(-999, -999)).toBe(false);

    expect(
      hitTestClubReturnPortal(
        CLUB_RETURN_PORTAL.x + CLUB_RETURN_PORTAL.w / 2,
        CLUB_RETURN_PORTAL.y + CLUB_RETURN_PORTAL.h / 2,
      ),
    ).toBe(true);
    expect(hitTestClubReturnPortal(-999, -999)).toBe(false);
  });

  it('resolves lifted float pose safely across characters and snaps drops onto walkable tiles', () => {
    expect(resolveSafePoseForCharacter('gemini', 'float')).toBe('float');
    expect(resolveSafePoseForCharacter('gemini-magician', 'float')).toBe('float');
    expect(resolveSafePoseForCharacter('gemini-antigravity', 'float')).toBe('float');
    expect(resolveSafePoseForCharacter('gemini-navigator', 'float')).toBe('float');
    expect(resolveSafePoseForCharacter('gemini-winter', 'float')).toBe('float');
    expect(resolveSafePoseForCharacter('claude', 'float')).toBe('surprised');
    expect(resolveSafePoseForCharacter('claude-antlers', 'sorry')).toBe('sorry');
    expect(resolveSafePoseForCharacter('deepseek', 'float')).toBe('surprised');
    expect(resolveSafePoseForCharacter('hunyuan', 'float')).toBe('surprised');

    const blocked = buildBlockedSet();
    const safeFromFurniture = findNearestWalkable(14, 24, blocked);
    expect(safeFromFurniture).not.toBeNull();
    expect(isTileWalkable(safeFromFurniture!.tx, safeFromFurniture!.ty, blocked)).toBe(true);

    const safeFromOutside = findNearestWalkable(0, 0, blocked);
    expect(safeFromOutside).not.toBeNull();
    expect(isTileWalkable(safeFromOutside!.tx, safeFromOutside!.ty, blocked)).toBe(true);
  });
});
