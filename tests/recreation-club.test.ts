import { describe, expect, it } from 'vitest';
import { createDefaultRoster } from '@studio/shared';
import {
  CLUB_ROOMS,
  computeClubActorMotion,
  createClubState,
  getBilliardsShotState,
  getClubActorPlacement,
  getPingPongRallyState,
  hitTestClubRoom,
  syncClubParticipants,
  tickClubMatches,
  triggerClubCheer,
  triggerClubRematch,
  type ClubRoomId,
} from '../packages/web/src/studio/recreation-club.js';

describe('B1 Recreation Club local entertainment & zero-fabrication invariants', () => {
  it('defines 4 distinct recreation rooms cleanly hit-testable within bounds', () => {
    expect(CLUB_ROOMS.length).toBe(4);
    for (const r of CLUB_ROOMS) {
      const hit = hitTestClubRoom(r.x + r.w / 2, r.y + r.h / 2);
      expect(hit?.id).toBe(r.id);
    }
    expect(hitTestClubRoom(-9999, -9999)).toBeNull();
  });

  it('assigns ONLY idle employees across all 4 rooms (max 3/room) and immediately excludes live agents', () => {
    const roster = createDefaultRoster();
    const actors = roster.map((r, idx) => ({
      key: `roster:${r.id}`,
      name: r.name,
      wantLounge: idx !== 1, // idx=1 is live upstairs, must NEVER appear in B1
    }));

    const state = createClubState(1000);
    syncClubParticipants(state, actors, new Map(), 1000);

    // Live employee must be excluded from B1
    expect(getClubActorPlacement(state, actors[1].key)).toBeNull();

    // Remaining 9 idle employees should fill 1v1 pairs across all 4 rooms cleanly (2-3 per room)
    for (const room of CLUB_ROOMS) {
      const rm = state.rooms[room.id];
      const count = (rm.leftKey ? 1 : 0) + (rm.rightKey ? 1 : 0) + rm.extraKeys.length;
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(3);
    }
  });

  it('never assigns a solo player to Ping-Pong OR Esports across any count/seed and supports spectators for all idle players', () => {
    const roster = createDefaultRoster();
    for (let idleCount = 0; idleCount <= roster.length; idleCount += 1) {
      const subset = roster.slice(0, idleCount).map((r) => ({
        key: `roster:${r.id}`,
        name: r.name,
        wantLounge: true,
      }));
      for (let seed = 0; seed < 12; seed += 1) {
        const st = createClubState(1000);
        st.shuffleSeed = seed;
        syncClubParticipants(st, subset, new Map(), 1000);

        for (const duelId of ['b1-pingpong', 'b1-esports'] as const) {
          const rm = st.rooms[duelId];
          const cnt = (rm.leftKey ? 1 : 0) + (rm.rightKey ? 1 : 0) + rm.extraKeys.length;
          expect(cnt, `${duelId} must never have solo player (n=${idleCount}, seed=${seed})`).not.toBe(1);
        }

        if (idleCount === 6) {
          for (const r of CLUB_ROOMS) {
            expect(st.rooms[r.id].leftKey, `${r.id} empty for n=6 seed=${seed}`).toBeTruthy();
          }
          expect(st.rooms['b1-pingpong'].rightKey).toBeTruthy();
          expect(st.rooms['b1-esports'].rightKey).toBeTruthy();
        }
      }
    }

    // All idle players: all 4 rooms have 2 players + remaining spectators/yoga extras
    const allIdle = roster.map((r) => ({ key: `roster:${r.id}`, name: r.name, wantLounge: true }));
    const stAll = createClubState(1000);
    syncClubParticipants(stAll, allIdle, new Map(), 1000);
    let totalExtra = 0;
    for (const r of CLUB_ROOMS) {
      expect(stAll.rooms[r.id].leftKey).toBeTruthy();
      expect(stAll.rooms[r.id].rightKey).toBeTruthy();
      totalExtra += stAll.rooms[r.id].extraKeys.length;
    }
    expect(totalExtra).toBe(roster.length - 8);
  });

  it('auto-pairs manually dropped Ping-Pong/Esports players, guards solo fallback, and guards empty B1 cheer', () => {
    const roster = createDefaultRoster();
    const fourIdle = roster.slice(0, 4).map((r) => ({ key: `roster:${r.id}`, name: r.name, wantLounge: true }));
    for (const roomId of ['b1-pingpong', 'b1-esports'] as const) {
      const manualFour = new Map<string, ClubRoomId>([[fourIdle[0].key, roomId]]);
      const st4 = createClubState(1000);
      syncClubParticipants(st4, fourIdle, manualFour, 1000);
      expect(st4.rooms[roomId].leftKey).toBe(fourIdle[0].key);
      expect(st4.rooms[roomId].rightKey).toBeTruthy();
    }

    // Single player forced into Ping-Pong -> vertical juggle, zero 1v1 score
    const oneIdle = [fourIdle[0]];
    const manualPp = new Map<string, ClubRoomId>([[oneIdle[0].key, 'b1-pingpong']]);
    const stPp1 = createClubState(1000);
    syncClubParticipants(stPp1, oneIdle, manualPp, 1000);
    expect(getClubActorPlacement(stPp1, oneIdle[0].key)?.duelBadge).toBe('🏓 颠球练习');
    tickClubMatches(stPp1, 10000);
    expect(stPp1.rooms['b1-pingpong'].leftScore).toBe(0);

    // Single player forced into Esports -> solo ranked, zero 1v1 score
    const manualEs = new Map<string, ClubRoomId>([[oneIdle[0].key, 'b1-esports']]);
    const stEs1 = createClubState(1000);
    syncClubParticipants(stEs1, oneIdle, manualEs, 1000);
    expect(getClubActorPlacement(stEs1, oneIdle[0].key)?.duelBadge).toBe('🎮 单人排位');
    tickClubMatches(stEs1, 10000);
    expect(stEs1.rooms['b1-esports'].leftScore).toBe(0);

    // Cheer on empty 0-player B1 does not fabricate scores
    const stEmpty = createClubState(1000);
    syncClubParticipants(stEmpty, [], new Map(), 1000);
    const cheerEmpty = triggerClubCheer(stEmpty, undefined, new Map(), 2000);
    expect(cheerEmpty.winnerKey).toBeNull();
    expect(cheerEmpty.message).toContain('全员来B1玩');
    expect(stEmpty.rooms['b1-pingpong'].leftScore + stEmpty.rooms['b1-esports'].leftScore).toBe(0);
  });

  it('computes synchronized club animations and keeps Billiards balls strictly on the green felt', () => {
    const roster = createDefaultRoster();
    const eightIdle = roster.slice(0, 8).map((r) => ({ key: `roster:${r.id}`, name: r.name, wantLounge: true }));
    const state = createClubState(1000);
    syncClubParticipants(state, eightIdle, new Map(), 1000);

    const esportsKey = state.rooms['b1-esports'].leftKey!;
    const esMotion = computeClubActorMotion(state, esportsKey, 1500, false);
    expect(esMotion?.hideShadow).toBe(true);
    expect(esMotion?.seatedClipY).toBe(-46);
    expect(esMotion?.spriteHeight).toBe(68);

    const gymKey = state.rooms['b1-gym'].leftKey!;
    const gymMotion = computeClubActorMotion(state, gymKey, 1500, false);
    expect(gymMotion).not.toBeNull();
    expect(['running', 'redhot', 'hum']).toContain(gymMotion?.poseOverride);

    for (let t = 0; t <= 4200; t += 210) {
      const shot = getBilliardsShotState(t, true, true, false);
      expect(shot.cueBallY).toBeGreaterThanOrEqual(242);
      expect(shot.cueBallY).toBeLessThanOrEqual(258);
      expect(shot.objBallY).toBeGreaterThanOrEqual(242);
      expect(shot.objBallY).toBeLessThanOrEqual(258);
      const rally = getPingPongRallyState(t, false);
      expect(rally.bx).toBeGreaterThanOrEqual(134);
      expect(rally.bx).toBeLessThanOrEqual(412);
    }
  });

  it('honors manual B1 room drops, boss cheer boosts, and rematch shuffles purely locally', () => {
    const roster = createDefaultRoster();
    const actors = roster.map((r) => ({
      key: `roster:${r.id}`,
      name: r.name,
      wantLounge: true,
    }));
    const overrides = new Map<string, ClubRoomId>([[actors[4].key, 'b1-billiards']]);
    const state = createClubState(2000);
    syncClubParticipants(state, actors, overrides, 2000);

    const claudePlace = getClubActorPlacement(state, actors[4].key);
    expect(claudePlace?.roomId).toBe('b1-billiards');

    const names = new Map(actors.map((a) => [a.key, a.name]));
    const cheerRes = triggerClubCheer(state, 'b1-pingpong', names, 2500);
    expect(cheerRes.message).toContain('+2');
    expect(state.rooms['b1-pingpong'].leftScore + state.rooms['b1-pingpong'].rightScore).toBe(2);

    const rematchRes = triggerClubRematch(state, actors, overrides, 3000);
    expect(rematchRes.message).toContain('重新分组');
    expect(overrides.size).toBe(0);
    expect(state.rooms['b1-pingpong'].leftScore).toBe(0);
    expect(state.rooms['b1-pingpong'].rightScore).toBe(0);
  });
});
