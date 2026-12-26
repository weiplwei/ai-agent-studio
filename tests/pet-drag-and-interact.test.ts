import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PET_PLACEMENTS_STORAGE_KEY,
  STUDIO_PETS,
  clampPetDropPosition,
  getDefaultPetFloorPos,
  getDollhousePetsState,
  getIsometricPetsState,
  getPetGrabBubble,
  getPetTreatMeta,
  loadPetPlacements,
  savePetPlacements,
  type PetArea,
  type PetId,
  type PetPlacement,
} from '../packages/web/src/studio/pet-sprites.js';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: vi.fn((k: string) => store.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => {
      store.set(k, v);
    }),
    removeItem: vi.fn((k: string) => {
      store.delete(k);
    }),
  };
  vi.stubGlobal('window', { localStorage: mockStorage });
  return { store, mockStorage };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pet drag, cross-floor relocation, persistence & treat helpers', () => {
  it('preserves default multi-floor pet counts when no placements are passed', () => {
    expect(getDollhousePetsState('main', 1000, false).length).toBe(8);
    expect(getDollhousePetsState('roof', 1000, false).length).toBe(4);
    expect(getDollhousePetsState('dorm', 1000, false).length).toBe(4);
    expect(getDollhousePetsState('club', 1000, false).length).toBe(4);
  });

  it('enforces strict zero-cloning across all 4 dollhouse areas when relocated', () => {
    const placements = new Map<PetId, PetPlacement>([
      ['shiba', { petId: 'shiba', dhArea: 'club', dhX: 120, dhY: 260, dhPatrolX: 12 }],
      ['husky', { petId: 'husky', dhArea: 'dorm', dhX: -180, dhY: -20, dhPatrolX: 8 }],
      ['british_blue', { petId: 'british_blue', dhArea: 'roof', dhX: 200, dhY: 250, dhPatrolX: 10 }],
    ]);

    const areas: PetArea[] = ['main', 'club', 'roof', 'dorm'];
    for (const [petId, targetArea, targetX, targetY] of [
      ['shiba', 'club', 120, 260],
      ['husky', 'dorm', -180, -20],
      ['british_blue', 'roof', 200, 250],
    ] as const) {
      let appearances = 0;
      for (const area of areas) {
        const list = getDollhousePetsState(area, 0, true, placements);
        const found = list.find((p) => p.def.id === petId);
        if (found) {
          appearances += 1;
          expect(area).toBe(targetArea);
          expect(found.x).toBe(targetX);
          expect(found.y).toBe(targetY);
        }
      }
      expect(appearances).toBe(1);
    }
  });

  it('clamps drop coordinates safely within each floor and room rectangle', () => {
    expect(clampPetDropPosition('main', -999, -999, { x: -100, y: 100, w: 200, h: 160 })).toEqual({
      x: -74,
      y: 214,
    });
    expect(clampPetDropPosition('main', 999, 999, { x: -100, y: 100, w: 200, h: 160 })).toEqual({
      x: 74,
      y: 250,
    });
    // Short zone (h < 60) like garden strip
    expect(clampPetDropPosition('main', 0, 500, { x: -200, y: 380, w: 400, h: 48 })).toEqual({
      x: 0,
      y: 420,
    });
    expect(clampPetDropPosition('main', -999, 999)).toEqual({ x: -520, y: 435 });
    expect(clampPetDropPosition('club', 999, -999)).toEqual({ x: 520, y: -55 });
    expect(clampPetDropPosition('roof', -999, 999)).toEqual({ x: -520, y: 338 });
    expect(clampPetDropPosition('dorm', 999, -999)).toEqual({ x: 450, y: -62 });
  });

  it('supports custom isometric tile positions via getIsometricPetsState', () => {
    const identity = (tx: number, ty: number) => ({ x: tx * 10, y: ty * 10 });
    const placements = new Map<PetId, PetPlacement>([
      ['shiba', { petId: 'shiba', isoTx: 22, isoTy: 15 }],
    ]);
    const pets = getIsometricPetsState(0, true, identity, placements);
    const shiba = pets.find((p) => p.def.id === 'shiba')!;
    expect(shiba.isoTx).toBe(22);
    expect(shiba.isoTy).toBe(15);
    expect(shiba.x).toBe(220);
    expect(shiba.y).toBe(150);
  });

  it('strictly isolates pet placement persistence from demo mode and sanitizes invalid entries', () => {
    const { store, mockStorage } = installMockLocalStorage();

    const map = new Map<PetId, PetPlacement>([
      ['shiba', { petId: 'shiba', dhArea: 'roof', dhX: 50, dhY: 240, dhPatrolX: 14, areaLabel: '☁️ 星愿天台花园' }],
    ]);
    savePetPlacements(map, true);
    expect(mockStorage.setItem).not.toHaveBeenCalled();

    savePetPlacements(map, false);
    expect(mockStorage.setItem).toHaveBeenCalledTimes(1);
    expect(loadPetPlacements(true).size).toBe(0);

    const loaded = loadPetPlacements(false);
    expect(loaded.get('shiba')).toMatchObject({
      petId: 'shiba',
      dhArea: 'roof',
      dhX: 50,
      dhY: 240,
      areaLabel: '☁️ 星愿天台花园',
    });

    store.set(
      PET_PLACEMENTS_STORAGE_KEY,
      JSON.stringify({
        unknown_pet: { dhArea: 'roof', dhX: 1, dhY: 2 },
        husky: { dhArea: 'invalid_floor', dhX: 'bad', dhY: null },
        ragdoll: { dhArea: 'dorm', dhX: 30, dhY: 320, dhPatrolX: 999 },
      }),
    );
    const sanitized = loadPetPlacements(false);
    expect(sanitized.size).toBe(1);
    expect(sanitized.get('ragdoll')).toEqual({
      petId: 'ragdoll',
      dhArea: 'dorm',
      dhX: 30,
      dhY: 320,
    });
  });

  it('provides species-appropriate treat metadata, grab bubbles, and floor fallbacks', () => {
    const shiba = STUDIO_PETS.find((p) => p.id === 'shiba')!;
    const ragdoll = STUDIO_PETS.find((p) => p.id === 'ragdoll')!;
    const penguin = STUDIO_PETS.find((p) => p.id === 'penguin')!;

    expect(getPetTreatMeta(shiba).emoji).toBe('🦴');
    expect(getPetTreatMeta(ragdoll).emoji).toBe('🐟');
    expect(getPetTreatMeta(penguin).emoji).toBe('🐟');
    expect(getPetTreatMeta(penguin).buttonLabel).toContain('小银鱼');

    expect(getPetGrabBubble(shiba, true)).toContain('晕');
    expect(getPetGrabBubble(ragdoll, false)).toContain('后颈');
    expect(getPetGrabBubble(penguin, false)).toContain('扑腾');

    expect(getDefaultPetFloorPos(shiba, 'club')).toEqual({
      baseX: 0,
      baseY: 354,
      patrolX: 16,
      height: 37,
    });
  });
});
