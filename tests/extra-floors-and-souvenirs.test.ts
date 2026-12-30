import { describe, expect, it } from 'vitest';
import { createDefaultRoster, VALID_SOUVENIR_IDS } from '@studio/shared';
import {
  DOLLHOUSE_HQ_NOTE_PORTAL,
  hitTestDollhouseHqNote,
  splitIdleAcrossAreas,
  type DollhouseArea,
} from '../packages/web/src/studio/dollhouse-scene.js';
import {
  DORM_RETURN_PORTAL,
  DORM_SLOTS,
  DORM_SOUVENIR_PORTAL,
  DORM_WARDROBE_PORTAL,
  ROOF_RETURN_PORTAL,
  ROOF_SLOTS,
  assignExtraFloorSlots,
  computeExtraFloorMotion,
  getDormActorPlacement,
  getRoofActorPlacement,
  hitTestDormReturnPortal,
  hitTestDormSouvenirPortal,
  hitTestDormWardrobePortal,
  hitTestExtraFloorSlot,
  hitTestRoofReturnPortal,
} from '../packages/web/src/studio/extra-floors.js';
import { getDollhousePetsState } from '../packages/web/src/studio/pet-sprites.js';
import { earnSouvenir, loadSouvenirs, SOUVENIR_DEFS } from '../packages/web/src/studio/souvenirs.js';

describe('4-area Starlight Dollhouse split, Roof/Dorm portals & Souvenirs', () => {
  it('partitions employees across 4 pairwise-disjoint areas and always keeps live agents in Main', () => {
    const roster = createDefaultRoster();
    const actors = roster.map((r, i) => ({
      key: `roster:${r.id}`,
      department: r.department,
      isLive: i === 0,
      manualFloor: null as DollhouseArea | null,
    }));

    for (let tick = 0; tick < 8; tick += 1) {
      const s = splitIdleAcrossAreas(actors, tick, 'auto');
      expect(s.mainKeys.has(actors[0].key)).toBe(true);
      expect(s.clubKeys.size).not.toBe(1);
      const union = new Set([...s.mainKeys, ...s.roofKeys, ...s.clubKeys, ...s.dormKeys]);
      expect(union.size).toBe(actors.length);
      expect(s.mainKeys.size + s.roofKeys.size + s.clubKeys.size + s.dormKeys.size).toBe(actors.length);
    }

    for (const mode of ['roof', 'club', 'dorm', 'main'] as const) {
      const g = splitIdleAcrossAreas(actors, 0, mode);
      expect(g.mainKeys.has(actors[0].key)).toBe(true);
      const target =
        mode === 'roof' ? g.roofKeys : mode === 'club' ? g.clubKeys : mode === 'dorm' ? g.dormKeys : g.mainKeys;
      expect(target.size).toBe(mode === 'main' ? actors.length : actors.length - 1);
    }

    const emptyClub = splitIdleAcrossAreas(actors, 0, 'empty_club');
    expect(emptyClub.clubKeys.size).toBe(0);
  });

  it('exposes hit-testable portals that never swallow lower-floor Dorm actors, plus manual slot overrides and motion', () => {
    expect(ROOF_SLOTS.length).toBe(11);
    expect(DORM_SLOTS.length).toBe(11);

    expect(hitTestRoofReturnPortal(ROOF_RETURN_PORTAL.x + 20, ROOF_RETURN_PORTAL.y + 10)).toBe(true);
    expect(hitTestDormReturnPortal(DORM_RETURN_PORTAL.x + 20, DORM_RETURN_PORTAL.y + 10)).toBe(true);
    expect(hitTestDormWardrobePortal(DORM_WARDROBE_PORTAL.x + 20, DORM_WARDROBE_PORTAL.y + 20)).toBe(true);
    expect(hitTestDormSouvenirPortal(DORM_SOUVENIR_PORTAL.x + 20, DORM_SOUVENIR_PORTAL.y + 20)).toBe(true);

    // Lower-floor Dorm actors standing near mirror & cabinet must NOT lie inside upper fixture portals
    expect(hitTestDormWardrobePortal(DORM_SLOTS[5].x, DORM_SLOTS[5].y)).toBe(false);
    expect(hitTestDormSouvenirPortal(DORM_SLOTS[8].x, DORM_SLOTS[8].y)).toBe(false);
    expect(hitTestDormSouvenirPortal(DORM_SLOTS[10].x, DORM_SLOTS[10].y)).toBe(false);

    const keys = createDefaultRoster().map((r) => `roster:${r.id}`);
    expect(getRoofActorPlacement(keys, keys[0])).toBeTruthy();
    expect(getDormActorPlacement(keys, keys[0])?.isSleeping).toBe(true);

    // Manual override pins keys[0] onto slot 9 without colliding with any other actor
    const override = new Map<string, number>([[keys[0], 9]]);
    const mapped = assignExtraFloorSlots(keys, ROOF_SLOTS, override);
    expect(mapped.get(keys[0])).toBe(9);
    expect(new Set(mapped.values()).size).toBe(keys.length);

    expect(hitTestExtraFloorSlot(DORM_SLOTS, DORM_SLOTS[2].x, DORM_SLOTS[2].y - 34)).toBe(2);

    // Center-outward bed ordering, taller sleeper proportions & alternating pillow tilts
    expect(Math.abs(DORM_SLOTS[0].x)).toBeLessThanOrEqual(5);
    for (let i = 0; i < 5; i += 1) {
      expect(DORM_SLOTS[i].isSleeping).toBe(true);
      expect(DORM_SLOTS[i].spriteHeight ?? 0).toBeGreaterThanOrEqual(90);
      expect(Math.abs(DORM_SLOTS[i].sleepTiltRad ?? 0)).toBeGreaterThan(0.1);
    }
    const bedTilts = DORM_SLOTS.slice(0, 5).map((s) => Math.sign(s.sleepTiltRad ?? 0));
    expect(bedTilts.some((s) => s < 0) && bedTilts.some((s) => s > 0)).toBe(true);

    // Normal sleep: curved quilt clip, alternating head tilt, gentle breathing bob, reduced-motion safe
    const sleepMotion = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false);
    const sleepMotionLater = computeExtraFloorMotion(DORM_SLOTS[0], 3050, 0, false);
    const sleepMotionReduced = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, true);
    expect(sleepMotion.hideShadow).toBe(true);
    expect(sleepMotion.isDormBed).toBe(true);
    expect(sleepMotion.quiltClip).toEqual({
      centerY: DORM_SLOTS[0].y - 30,
      edgeY: DORM_SLOTS[0].y - 24,
    });
    expect(sleepMotion.seatedClipY).toBe(DORM_SLOTS[0].y - 30);
    expect(sleepMotion.tiltPivotRatio ?? 0).toBeGreaterThan(0);
    expect(sleepMotion.nameplateOffsetY ?? 0).toBeGreaterThan(0);
    expect(sleepMotion.tiltRad).not.toBe(0);
    expect(sleepMotion.offsetY).not.toBe(sleepMotionLater.offsetY);
    expect(sleepMotionReduced.offsetY).toBe(0);

    // Hover peek: un-clips, straightens head, switches to surprised & pops upward
    const hoverPeek = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false, { isHovered: true });
    expect(hoverPeek.quiltClip).toBeUndefined();
    expect(hoverPeek.seatedClipY).toBeUndefined();
    expect(hoverPeek.tiltRad).toBe(0);
    expect(hoverPeek.poseOverride).toBe('surprised');
    expect(hoverPeek.isDormHoverPeek).toBe(true);
    expect(hoverPeek.offsetY).toBeLessThan(0);

    // Bedtime reactions: coaxed/snooze stay tucked, waking/supervised un-clip and jump up
    const coaxed = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false, {
      dormReaction: { kind: 'coaxed', elapsedMs: 500, bubbleText: '💗' },
    });
    expect(coaxed.quiltClip).toBeDefined();
    expect(coaxed.poseOverride).toBe('coaxed');

    const snooze = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false, {
      dormReaction: { kind: 'snooze', elapsedMs: 400, bubbleText: '🌙' },
    });
    expect(snooze.quiltClip).toBeDefined();
    expect(snooze.poseOverride).toBe('happy');

    const waking = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false, {
      dormReaction: { kind: 'waking', elapsedMs: 300, bubbleText: '⏰' },
    });
    expect(waking.quiltClip).toBeUndefined();
    expect(waking.offsetY).toBeLessThan(0);

    const supervised = computeExtraFloorMotion(DORM_SLOTS[0], 1000, 0, false, {
      dormReaction: { kind: 'supervised', elapsedMs: 300, bubbleText: '⚡' },
    });
    expect(supervised.quiltClip).toBeUndefined();
    expect(supervised.offsetY).toBeLessThan(0);

    // Empty HQ quick-jump note hit-testing
    expect(
      hitTestDollhouseHqNote(
        DOLLHOUSE_HQ_NOTE_PORTAL.x + DOLLHOUSE_HQ_NOTE_PORTAL.w / 2,
        DOLLHOUSE_HQ_NOTE_PORTAL.y + DOLLHOUSE_HQ_NOTE_PORTAL.h / 2,
      ),
    ).toBe(true);
    expect(
      hitTestDollhouseHqNote(
        DOLLHOUSE_HQ_NOTE_PORTAL.x - 40,
        DOLLHOUSE_HQ_NOTE_PORTAL.y + 10,
      ),
    ).toBe(false);

    const swingMotion = computeExtraFloorMotion(ROOF_SLOTS[3], 1000, 0, false);
    expect(swingMotion.hideShadow).toBe(true);
    expect(Math.abs(swingMotion.tiltRad)).toBeGreaterThan(0);

    expect(getDollhousePetsState('roof', 1000, false).length).toBe(4);
    expect(getDollhousePetsState('dorm', 1000, false).length).toBe(4);
  });

  it('tracks 12 local souvenirs and strictly isolates demo mode from persistence', () => {
    expect(SOUVENIR_DEFS.length).toBe(12);
    for (const def of SOUVENIR_DEFS) {
      expect(VALID_SOUVENIR_IDS.has(def.id)).toBe(true);
    }
    expect(loadSouvenirs(true)).toEqual([]);
    const r1 = earnSouvenir([], 'party', true);
    expect(r1.added).toBe(true);
    expect(r1.next).toEqual(['party']);
    const r2 = earnSouvenir(r1.next, 'party', true);
    expect(r2.added).toBe(false);
    expect(r2.next.length).toBe(1);
    const r3 = earnSouvenir(r2.next, 'pet_carrier', true);
    expect(r3.added).toBe(true);
    const r4 = earnSouvenir(r3.next, 'pet_feeder', true);
    expect(r4.added).toBe(true);
    expect(r4.next).toEqual(['party', 'pet_carrier', 'pet_feeder']);
  });
});
