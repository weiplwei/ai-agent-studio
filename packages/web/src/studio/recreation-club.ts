import type { ChibiClubMotion } from './chibi-renderer.js';
import { getClubRoomLabel, tx } from './i18n.js';
import { getFeatheredBackdropCanvas } from './studio-backdrop.js';

export type ClubRoomId = 'b1-esports' | 'b1-pingpong' | 'b1-billiards' | 'b1-gym';

export interface ClubRoomDef {
  id: ClubRoomId;
  icon: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  accent: string;
  wallTop: string;
  wallBottom: string;
  floorColor: string;
  rugColor: string;
  slots: [
    { x: number; y: number; facingLeft: boolean },
    { x: number; y: number; facingLeft: boolean },
    { x: number; y: number; facingLeft: boolean },
  ];
}

export const CLUB_ROOMS: ClubRoomDef[] = [
  {
    id: 'b1-esports',
    icon: '🎮',
    label: '🎮 电竞开黑房',
    subtitle: '5V5 峡谷切磋',
    x: -542,
    y: -336,
    w: 522,
    h: 326,
    accent: '#7C6CE0',
    wallTop: '#EDE7FA',
    wallBottom: '#DCD2F5',
    floorColor: '#EADBC8',
    rugColor: '#D6CCF7',
    slots: [
      { x: -386, y: -56, facingLeft: true },
      { x: -164, y: -56, facingLeft: false },
      { x: -274, y: -62, facingLeft: false },
    ],
  },
  {
    id: 'b1-pingpong',
    icon: '🏓',
    label: '🏓 乒乓球对战室',
    subtitle: 'Spin Smash Rally',
    x: 22,
    y: -336,
    w: 522,
    h: 326,
    accent: '#E07A5F',
    wallTop: '#FFF2EB',
    wallBottom: '#F9DFD2',
    floorColor: '#EBD3B4',
    rugColor: '#BEE3DB',
    slots: [
      { x: 126, y: -32, facingLeft: false },
      { x: 428, y: -32, facingLeft: true },
      { x: 194, y: -12, facingLeft: false },
    ],
  },
  {
    id: 'b1-billiards',
    icon: '🎱',
    label: '🎱 星空台球厅',
    subtitle: '9-Ball Lounge',
    x: -542,
    y: 28,
    w: 522,
    h: 336,
    accent: '#3D8C70',
    wallTop: '#ECF7F1',
    wallBottom: '#D6ECE0',
    floorColor: '#DFC3A0',
    rugColor: '#CDE4D8',
    slots: [
      { x: -424, y: 304, facingLeft: false },
      { x: -116, y: 304, facingLeft: true },
      { x: -274, y: 312, facingLeft: false },
    ],
  },
  {
    id: 'b1-gym',
    icon: '🏋️',
    label: '🏋️ 元气健身房',
    subtitle: 'Cardio & Dumbbell',
    x: 22,
    y: 28,
    w: 522,
    h: 336,
    accent: '#D99B26',
    wallTop: '#FFF8E8',
    wallBottom: '#F7E9C8',
    floorColor: '#EAD7BD',
    rugColor: '#F3DFBE',
    slots: [
      { x: 118, y: 298, facingLeft: false },
      { x: 422, y: 298, facingLeft: true },
      { x: 266, y: 314, facingLeft: false },
    ],
  },
];

export const CLUB_RETURN_PORTAL = {
  x: -175,
  y: -448,
  w: 350,
  h: 34,
} as const;

export function hitTestClubReturnPortal(worldX: number, worldY: number): boolean {
  return (
    worldX >= CLUB_RETURN_PORTAL.x &&
    worldX <= CLUB_RETURN_PORTAL.x + CLUB_RETURN_PORTAL.w &&
    worldY >= CLUB_RETURN_PORTAL.y &&
    worldY <= CLUB_RETURN_PORTAL.y + CLUB_RETURN_PORTAL.h
  );
}

export interface ClubRoomMatch {
  roomId: ClubRoomId;
  leftKey: string | null;
  rightKey: string | null;
  extraKeys: string[];
  leftScore: number;
  rightScore: number;
  nextPointAt: number;
  burstText: string | null;
  burstColor: string;
  burstUntil: number;
  cheerSide: 'left' | 'right' | null;
}

export interface ClubMatchState {
  rooms: Record<ClubRoomId, ClubRoomMatch>;
  winsByKey: Record<string, number>;
  shuffleSeed: number;
  lastParticipantSig: string;
}

export interface ClubParticipantInput {
  key: string;
  name: string;
  wantLounge: boolean;
}

export function createClubState(nowMs = Date.now()): ClubMatchState {
  const mk = (roomId: ClubRoomId, offsetMs: number): ClubRoomMatch => ({
    roomId,
    leftKey: null,
    rightKey: null,
    extraKeys: [],
    leftScore: 0,
    rightScore: 0,
    nextPointAt: nowMs + offsetMs,
    burstText: null,
    burstColor: '#E07A5F',
    burstUntil: 0,
    cheerSide: null,
  });
  return {
    rooms: {
      'b1-esports': mk('b1-esports', 4200),
      'b1-pingpong': mk('b1-pingpong', 5100),
      'b1-billiards': mk('b1-billiards', 6000),
      'b1-gym': mk('b1-gym', 4800),
    },
    winsByKey: {},
    shuffleSeed: 0,
    lastParticipantSig: '',
  };
}

export function getClubRoomById(roomId: string): ClubRoomDef | undefined {
  return CLUB_ROOMS.find((r) => r.id === roomId);
}

export function hitTestClubRoom(worldX: number, worldY: number): ClubRoomDef | null {
  for (const r of CLUB_ROOMS) {
    if (worldX >= r.x && worldX <= r.x + r.w && worldY >= r.y && worldY <= r.y + r.h) {
      return r;
    }
  }
  return null;
}

/**
 * Assigns ONLY genuinely idle employees into the 4 B1 recreation rooms (2-3 per room, zero live agents).
 */
export function syncClubParticipants(
  state: ClubMatchState,
  actors: ClubParticipantInput[],
  manualRoomOverrides: Map<string, ClubRoomId>,
  nowMs: number,
): void {
  const idle = actors.filter((a) => a.wantLounge);
  const overrideParts = idle
    .map((a) => `${a.key}=${manualRoomOverrides.get(a.key) ?? ''}`)
    .join(',');
  const sig = `${state.shuffleSeed}|${overrideParts}`;
  if (sig === state.lastParticipantSig) return;
  state.lastParticipantSig = sig;

  const prevLeftRight = new Map<ClubRoomId, { left: string | null; right: string | null }>();
  for (const r of CLUB_ROOMS) {
    prevLeftRight.set(r.id, { left: state.rooms[r.id].leftKey, right: state.rooms[r.id].rightKey });
    state.rooms[r.id].leftKey = null;
    state.rooms[r.id].rightKey = null;
    state.rooms[r.id].extraKeys = [];
  }

  const assigned = new Set<string>();
  const placeInRoom = (roomId: ClubRoomId, key: string) => {
    const rm = state.rooms[roomId];
    if (!rm.leftKey) rm.leftKey = key;
    else if (!rm.rightKey) rm.rightKey = key;
    else rm.extraKeys.push(key);
    assigned.add(key);
  };

  // 1. Honor explicit user drag-and-drop placement into a B1 room (max 4 per room so full-party spectators fit)
  for (const a of idle) {
    const forced = manualRoomOverrides.get(a.key);
    if (!forced) continue;
    const rm = state.rooms[forced];
    const currentCount = (rm.leftKey ? 1 : 0) + (rm.rightKey ? 1 : 0) + rm.extraKeys.length;
    if (currentCount < 4) {
      placeInRoom(forced, a.key);
    }
  }

  // 2. Enforce strict 2-player pairing for BOTH b1-pingpong AND b1-esports (never 1 solo auto-assigned player!),
  // while b1-billiards and b1-gym naturally support 1, 2, or 3+ players.
  const remaining = idle.filter((a) => !assigned.has(a.key));
  const n = remaining.length;
  const shift = n > 0 ? ((state.shuffleSeed % n) + n) % n : 0;
  const pool = [...remaining.slice(shift), ...remaining.slice(0, shift)];

  const countOf = (rid: ClubRoomId) => {
    const rm = state.rooms[rid];
    return (rm.leftKey ? 1 : 0) + (rm.rightKey ? 1 : 0) + rm.extraKeys.length;
  };

  const pairBase: ClubRoomId[] = ['b1-pingpong', 'b1-esports'];
  const pShift = ((state.shuffleSeed % pairBase.length) + pairBase.length) % pairBase.length;
  const pairOrder = [...pairBase.slice(pShift), ...pairBase.slice(0, pShift)];

  const soloBase: ClubRoomId[] = ['b1-billiards', 'b1-gym'];
  const sShift = ((state.shuffleSeed % soloBase.length) + soloBase.length) % soloBase.length;
  const soloOkOrder = [...soloBase.slice(sShift), ...soloBase.slice(0, sShift)];

  // Auto-pair any manually-dropped solo ping-pong / esports player whenever a peer is available
  for (const prid of pairOrder) {
    if (countOf(prid) === 1 && pool.length >= 1) {
      placeInRoom(prid, pool.shift()!.key);
    }
  }

  // Open first 2-player arena ONLY as a 2-player 1v1 pair
  if (countOf(pairOrder[0]) === 0 && pool.length >= 2) {
    if (!(idle.length === 2 && state.shuffleSeed % 3 === 2)) {
      placeInRoom(pairOrder[0], pool.shift()!.key);
      placeInRoom(pairOrder[0], pool.shift()!.key);
    }
  }

  // Open second 2-player arena ONLY as a 2-player 1v1 pair
  if (countOf(pairOrder[1]) === 0 && pool.length >= 2) {
    if (idle.length >= 5 || (idle.length === 4 && state.shuffleSeed % 2 === 0)) {
      placeInRoom(pairOrder[1], pool.shift()!.key);
      placeInRoom(pairOrder[1], pool.shift()!.key);
    }
  }

  // Fill solo-friendly rooms first, then pair them up, then route 9th+ overflow to yoga-mat / spectators
  const overflowOrder: ClubRoomId[] = ['b1-gym', ...pairOrder, 'b1-billiards'];
  for (const a of pool) {
    let target: ClubRoomId | null = soloOkOrder.find((rid) => countOf(rid) === 0) ?? null;
    if (!target) {
      target = soloOkOrder.find((rid) => countOf(rid) < 2) ?? null;
    }
    if (!target) {
      let bestCount = 99;
      for (const rid of overflowOrder) {
        const cnt = countOf(rid);
        if (cnt < bestCount) {
          bestCount = cnt;
          target = rid;
        }
      }
    }
    if (target) placeInRoom(target, a.key);
  }

  // Reset scores cleanly only when a room's duo changes
  for (const r of CLUB_ROOMS) {
    const rm = state.rooms[r.id];
    const prev = prevLeftRight.get(r.id);
    if (prev && (prev.left !== rm.leftKey || prev.right !== rm.rightKey)) {
      rm.leftScore = 0;
      rm.rightScore = 0;
      rm.burstText = null;
      rm.nextPointAt = nowMs + 4200 + Math.random() * 2400;
    }
  }
}

export function getClubActorPlacement(
  state: ClubMatchState,
  actorKey: string,
): {
  roomId: ClubRoomId;
  x: number;
  y: number;
  facingLeft: boolean;
  duelBadge: string | null;
} | null {
  for (const roomDef of CLUB_ROOMS) {
    const rm = state.rooms[roomDef.id];
    const isDuelRoom = roomDef.id === 'b1-pingpong' || roomDef.id === 'b1-esports';
    const isSoloFallback = isDuelRoom && !(rm.leftKey && rm.rightKey);
    if (rm.leftKey === actorKey) {
      const s = roomDef.slots[0];
      const badge = isSoloFallback
        ? roomDef.id === 'b1-pingpong'
          ? '🏓 颠球练习'
          : '🎮 单人排位'
        : roomDef.id === 'b1-gym'
          ? `🏃 ${rm.leftScore}组`
          : `${roomDef.icon} ${rm.leftScore}分`;
      return { roomId: roomDef.id, x: s.x, y: s.y, facingLeft: s.facingLeft, duelBadge: badge };
    }
    if (rm.rightKey === actorKey) {
      const s = roomDef.slots[1];
      const badge = isSoloFallback
        ? roomDef.id === 'b1-pingpong'
          ? '🏓 颠球练习'
          : '🎮 单人排位'
        : roomDef.id === 'b1-gym'
          ? `🏃 ${rm.rightScore}组`
          : `${roomDef.icon} ${rm.rightScore}分`;
      return { roomId: roomDef.id, x: s.x, y: s.y, facingLeft: s.facingLeft, duelBadge: badge };
    }
    const extraIdx = rm.extraKeys.indexOf(actorKey);
    if (extraIdx >= 0) {
      const base = roomDef.slots[2];
      const staggerX = extraIdx === 0 ? 0 : extraIdx % 2 === 1 ? -46 : 46;
      return {
        roomId: roomDef.id,
        x: base.x + staggerX,
        y: base.y,
        facingLeft: base.facingLeft,
        duelBadge: roomDef.id === 'b1-gym' ? '💪 撸铁中' : '🍿 围观助威',
      };
    }
  }
  return null;
}

export function expireClubBursts(state: ClubMatchState, clockNow: number): void {
  for (const def of CLUB_ROOMS) {
    const rm = state.rooms[def.id];
    if (rm.burstText && clockNow > rm.burstUntil) {
      rm.burstText = null;
      rm.cheerSide = null;
    }
  }
}

export function tickClubMatches(state: ClubMatchState, nowMs: number): void {
  expireClubBursts(state, nowMs);
  for (const def of CLUB_ROOMS) {
    const rm = state.rooms[def.id];
    if (!rm.leftKey && !rm.rightKey) continue;
    if ((def.id === 'b1-pingpong' || def.id === 'b1-esports') && !(rm.leftKey && rm.rightKey)) continue;
    if (nowMs < rm.nextPointAt) continue;

    rm.nextPointAt = nowMs + 4500 + Math.random() * 2500;
    const scoreLeft = !rm.rightKey ? true : Math.random() < 0.52;
    if (scoreLeft) rm.leftScore += 1;
    else rm.rightScore += 1;

    const maxPts = def.id === 'b1-pingpong' ? 11 : def.id === 'b1-gym' ? 12 : 5;
    if (rm.leftScore >= maxPts || rm.rightScore >= maxPts) {
      const winnerKey = rm.leftScore >= maxPts ? rm.leftKey : rm.rightKey;
      if (winnerKey) {
        state.winsByKey[winnerKey] = (state.winsByKey[winnerKey] ?? 0) + 1;
      }
      rm.burstText =
        def.id === 'b1-pingpong'
          ? '🏆 一局决胜！绝杀扣球'
          : def.id === 'b1-esports'
            ? '🏆 VICTORY 水晶推平！'
            : def.id === 'b1-billiards'
              ? '🎱 一杆清台胜利！'
              : '🏅 今日卡路里达标！';
      rm.burstColor = def.accent;
      rm.burstUntil = nowMs + 2800;
      rm.leftScore = 0;
      rm.rightScore = 0;
    }
  }
}

export function triggerClubCheer(
  state: ClubMatchState,
  targetKeyOrRoomId: string | undefined,
  nameByKey: Map<string, string>,
  nowMs: number,
): { message: string; winnerKey: string | null } {
  let chosenRoom: ClubRoomMatch | null = null;
  let side: 'left' | 'right' = 'left';

  if (targetKeyOrRoomId && targetKeyOrRoomId in state.rooms) {
    chosenRoom = state.rooms[targetKeyOrRoomId as ClubRoomId];
    side = Math.random() < 0.5 || !chosenRoom.rightKey ? 'left' : 'right';
  } else if (targetKeyOrRoomId) {
    for (const def of CLUB_ROOMS) {
      const rm = state.rooms[def.id];
      if (rm.leftKey === targetKeyOrRoomId) {
        chosenRoom = rm;
        side = 'left';
        break;
      }
      if (rm.rightKey === targetKeyOrRoomId) {
        chosenRoom = rm;
        side = 'right';
        break;
      }
      if (rm.extraKeys.includes(targetKeyOrRoomId)) {
        chosenRoom = rm;
        side = 'left';
        break;
      }
    }
  }

  if (!chosenRoom) {
    const active = CLUB_ROOMS.map((r) => state.rooms[r.id]).filter((rm) => rm.leftKey || rm.rightKey);
    if (active.length === 0) {
      return {
        message: '🌙 B1 会所目前空无一人，点「🎉 全员来B1玩」叫大家下来团建吧！',
        winnerKey: null,
      };
    }
    chosenRoom = active[Math.floor(Math.random() * active.length)];
    side = chosenRoom.rightKey && Math.random() < 0.5 ? 'right' : 'left';
  }

  const def = getClubRoomById(chosenRoom.roomId)!;
  const playerKey = side === 'left' ? chosenRoom.leftKey : chosenRoom.rightKey;
  const playerName = (playerKey && nameByKey.get(playerKey)) || def.label;

  if ((def.id === 'b1-pingpong' || def.id === 'b1-esports') && !(chosenRoom.leftKey && chosenRoom.rightKey)) {
    const soloMsg =
      def.id === 'b1-pingpong'
        ? `🏓 老板加油！${playerName} 颠球连击超稳！`
        : `🎮 老板应援！${playerName} 单排上分势不可挡！`;
    chosenRoom.burstText = soloMsg;
    chosenRoom.burstColor = def.accent;
    chosenRoom.burstUntil = nowMs + 2800;
    chosenRoom.cheerSide = side;
    return { message: soloMsg, winnerKey: playerKey };
  }

  if (side === 'left') chosenRoom.leftScore += 2;
  else chosenRoom.rightScore += 2;
  if (playerKey) {
    state.winsByKey[playerKey] = (state.winsByKey[playerKey] ?? 0) + 1;
  }

  const lines: Record<ClubRoomId, string> = {
    'b1-esports': `⚡ 老板应援！${playerName} 极限操作 +2 分！`,
    'b1-pingpong': `🔥 老板加油！${playerName} 暴扣绝杀 +2 分！`,
    'b1-billiards': `🎱 老板神助攻！${playerName} 一杆双响 +2 分！`,
    'b1-gym': `💪 老板投喂蛋白粉！${playerName} 活力爆表 +2 组！`,
  };

  chosenRoom.burstText = lines[def.id];
  chosenRoom.burstColor = def.accent;
  chosenRoom.burstUntil = nowMs + 2800;
  chosenRoom.cheerSide = side;

  return { message: lines[def.id], winnerKey: playerKey };
}

export function triggerClubRematch(
  state: ClubMatchState,
  actors: ClubParticipantInput[],
  manualRoomOverrides: Map<string, ClubRoomId>,
  nowMs: number,
): { message: string } {
  manualRoomOverrides.clear();
  state.shuffleSeed += 1;
  for (const def of CLUB_ROOMS) {
    const rm = state.rooms[def.id];
    rm.leftScore = 0;
    rm.rightScore = 0;
    rm.burstText = '🎲 重新抽签组队开战！';
    rm.burstColor = def.accent;
    rm.burstUntil = nowMs + 2200;
  }
  state.lastParticipantSig = '';
  syncClubParticipants(state, actors, manualRoomOverrides, nowMs);
  return { message: '🎲 潮玩会所已重新分组，电竞/乒乓/台球/健身新一轮开局！' };
}

export function renderRecreationClubScene(
  ctx: CanvasRenderingContext2D,
  state: ClubMatchState,
  isNight: boolean,
  nowMs: number,
  reducedMotion: boolean,
  customBackdrop?: HTMLImageElement | null,
  activeLiveCount = 0,
  isHoveringReturn = false,
): void {
  if (customBackdrop) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(getFeatheredBackdropCanvas(customBackdrop, 0.05), -720, -480, 1440, 960);
    ctx.restore();
  } else {
    ctx.save();

    // Cozy pastel subterranean club shell
    ctx.fillStyle = isNight ? '#352A4A' : '#856556';
    ctx.strokeStyle = '#4A332A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-660, -420, 1320, 845, 22);
    ctx.fill();
    ctx.stroke();

    // Subterranean arch sign banner at very top
    ctx.fillStyle = isNight ? '#4C3B6E' : '#FFF7EA';
    ctx.strokeStyle = '#D99B26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-210, -440, 420, 34, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isNight ? '#FFE8A3' : '#6A472C';
    ctx.font = '800 13px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✨ B1 星愿潮玩娱乐会所 · 纯本地休闲（0 Token）', 0, -423);

    // 4 spacious cozy anime club rooms
    for (const r of CLUB_ROOMS) {
      const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
      grad.addColorStop(0, isNight ? '#2B2B52' : r.wallTop);
      grad.addColorStop(1, isNight ? '#3E396A' : r.wallBottom);
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#8C6B57';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.fill();
      ctx.stroke();

      // Warm wooden floor deck + wainscoting trim
      ctx.fillStyle = isNight ? '#574642' : '#D9B894';
      ctx.fillRect(r.x + 4, r.y + r.h - 118, r.w - 8, 48);
      ctx.strokeStyle = 'rgba(92, 67, 48, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r.x + 4, r.y + r.h - 118);
      ctx.lineTo(r.x + r.w - 4, r.y + r.h - 118);
      ctx.stroke();

      ctx.fillStyle = isNight ? '#4E4140' : r.floorColor;
      ctx.beginPath();
      ctx.roundRect(r.x + 4, r.y + r.h - 72, r.w - 8, 68, [0, 0, 12, 12]);
      ctx.fill();

      // Cozy potted corner plant
      const px = r.x + 36;
      const py = r.y + r.h - 68;
      ctx.fillStyle = '#D9825B';
      ctx.strokeStyle = '#5C4330';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(px - 10, py - 18, 20, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6FB27A';
      ctx.beginPath();
      ctx.arc(px - 6, py - 24, 8, 0, Math.PI * 2);
      ctx.arc(px + 6, py - 24, 8, 0, Math.PI * 2);
      ctx.arc(px, py - 30, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pastel woven rug
      ctx.fillStyle = isNight ? 'rgba(130, 120, 180, 0.25)' : r.rugColor;
      ctx.beginPath();
      ctx.ellipse(r.x + r.w / 2, r.y + r.h - 36, r.w * 0.36, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm pendant lamps
      for (const lx of [r.x + 170, r.x + r.w - 170]) {
        ctx.strokeStyle = '#6E5041';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, r.y + 4);
        ctx.lineTo(lx, r.y + 38);
        ctx.stroke();

        const glow = ctx.createRadialGradient(lx, r.y + 52, 4, lx, r.y + 52, 95);
        glow.addColorStop(0, isNight ? 'rgba(255, 224, 138, 0.36)' : 'rgba(255, 232, 168, 0.24)');
        glow.addColorStop(1, 'rgba(255, 224, 138, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, r.y + 52, 95, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFE39C';
        ctx.strokeStyle = '#6E5041';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(lx - 14, r.y + 36, 28, 16, 7);
        ctx.fill();
        ctx.stroke();
      }

      drawClubRoomBackgroundProps(ctx, r, isNight, nowMs, reducedMotion);
    }

    ctx.restore();
  }

  // Always draw room title plaques & live local scoreboards cleanly at top beam
  ctx.save();
  for (const r of CLUB_ROOMS) {
    const rm = state.rooms[r.id];
    const roomLabel = getClubRoomLabel(r.id, r.label);
    ctx.font = '800 12px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    const tw = ctx.measureText(roomLabel).width + 18;
    ctx.fillStyle = 'rgba(255, 250, 242, 0.96)';
    ctx.strokeStyle = r.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(r.x + 14, r.y + 10, tw, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4A3525';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(roomLabel, r.x + 14 + tw / 2, r.y + 22);

    // Scoreboard pill on top-right of each recreation room
    const scoreTxt =
      r.id === 'b1-gym'
        ? tx(`💪 ${rm.leftScore} 组  ·  ${rm.rightScore} 组`, `💪 ${rm.leftScore} sets · ${rm.rightScore} sets`)
        : `${rm.leftScore} : ${rm.rightScore}`;
    const sw = Math.max(76, ctx.measureText(scoreTxt).width + 20);
    ctx.fillStyle = r.accent;
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - sw - 14, r.y + 10, sw, 24, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(scoreTxt, r.x + r.w - sw / 2 - 14, r.y + 22);
  }

  // Clickable Return-to-Main-Building Portal Banner at top center
  const rp = CLUB_RETURN_PORTAL;
  ctx.shadowColor = isHoveringReturn ? 'rgba(217, 155, 38, 0.55)' : 'rgba(40, 28, 22, 0.35)';
  ctx.shadowBlur = isHoveringReturn ? 12 : 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = isHoveringReturn ? '#FFF6DC' : 'rgba(255, 248, 236, 0.96)';
  ctx.strokeStyle = isHoveringReturn ? '#E07A5F' : '#D99B26';
  ctx.lineWidth = isHoveringReturn ? 2.4 : 1.8;
  ctx.beginPath();
  ctx.roundRect(rp.x, rp.y, rp.w, rp.h, 15);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  ctx.font = '800 12px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = '#5C4330';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const portalTxt =
    activeLiveCount > 0
      ? tx(
          `⬆ 🏛️ 返回星愿浮岛主楼（🟢 ${activeLiveCount} 人工作中）`,
          `⬆ 🏛️ Return to Main Studio (🟢 ${activeLiveCount} live)`,
        )
      : tx('⬆ 🏛️ 返回星愿浮岛主楼（点击切换）', '⬆ 🏛️ Return to Main Studio (Click)');
  ctx.fillText(portalTxt, rp.x + rp.w / 2, rp.y + rp.h / 2 + 0.5);
  ctx.restore();
}

function drawClubRoomBackgroundProps(
  ctx: CanvasRenderingContext2D,
  r: ClubRoomDef,
  isNight: boolean,
  nowMs: number,
  reducedMotion: boolean,
): void {
  const cx = r.x + r.w / 2;
  const floorY = r.y + r.h - 54;

  ctx.save();
  ctx.strokeStyle = '#5C4330';
  ctx.lineWidth = 2;

  if (r.id === 'b1-esports') {
    // Big ARENA display screen + warm anime posters + twin RGB gaming rigs
    ctx.fillStyle = isNight ? '#211B40' : '#352B5E';
    ctx.beginPath();
    ctx.roundRect(cx - 125, r.y + 68, 250, 96, 12);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#A78BFA';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - 117, r.y + 76, 234, 80);
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚔ STARLIGHT ARENA 1v1', cx, r.y + 114);
    ctx.fillStyle = '#FBCFE8';
    ctx.font = '700 10px sans-serif';
    ctx.fillText('TEAM RED  VS  TEAM BLUE', cx, r.y + 136);
    ctx.strokeStyle = '#5C4330';
    ctx.lineWidth = 2;

    for (const dx of [-148, 148]) {
      // Plush esports chair & RGB rig
      ctx.fillStyle = dx < 0 ? '#7C6CE0' : '#E07A5F';
      ctx.beginPath();
      ctx.roundRect(cx + dx - 30, floorY - 94, 60, 62, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EDE4F7';
      ctx.beginPath();
      ctx.roundRect(cx + dx - 54, floorY - 34, 108, 34, 6);
      ctx.fill();
      ctx.stroke();
      const huePulse = reducedMotion ? 0.85 : 0.7 + 0.3 * Math.sin(nowMs * 0.005 + dx);
      ctx.fillStyle = `rgba(99, 102, 241, ${huePulse})`;
      ctx.beginPath();
      ctx.roundRect(cx + dx - 42, floorY - 78, 84, 42, 6);
      ctx.fill();
      ctx.stroke();
    }
  } else if (r.id === 'b1-pingpong') {
    // Cozy warm brick-wood sports banner, fairy string lights, trophy shelf & paddle display
    ctx.strokeStyle = '#C98A5B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r.x + 56, r.y + 52);
    ctx.quadraticCurveTo(cx, r.y + 76, r.x + r.w - 56, r.y + 52);
    ctx.stroke();
    for (const bx of [-160, -80, 0, 80, 160]) {
      ctx.fillStyle = '#FFF3B0';
      ctx.beginPath();
      ctx.arc(cx + bx, r.y + 62 + (Math.abs(bx) === 0 ? 3 : 0), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#5C4330';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#D9AD7C';
    ctx.beginPath();
    ctx.roundRect(cx - 115, r.y + 106, 230, 14, 5);
    ctx.fill();
    ctx.stroke();
    for (const [tx, col] of [
      [-60, '#F6BD60'],
      [0, '#F59E0B'],
      [60, '#F4A261'],
    ] as Array<[number, string]>) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + tx, r.y + 92, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Mini drink & towel bench at right
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 86, floorY - 64, 48, 64, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(r.x + r.w - 78, floorY - 56, 32, 26);
  } else if (r.id === 'b1-billiards') {
    // Starry stained-glass skylight arch + cues rack + lounge drink counter
    ctx.fillStyle = isNight ? '#1D2948' : '#2E3B6E';
    ctx.beginPath();
    ctx.roundRect(cx - 88, r.y + 58, 176, 110, [88, 88, 8, 8]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7D0';
    for (const [sx, sy, sr] of [
      [-35, 92, 2.2],
      [25, 84, 2.8],
      [-10, 120, 2],
      [42, 128, 2.3],
      [-45, 134, 1.8],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + sx, r.y + sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#C99B68';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, r.y + 58);
    ctx.lineTo(cx, r.y + 168);
    ctx.moveTo(cx - 86, r.y + 114);
    ctx.lineTo(cx + 86, r.y + 114);
    ctx.stroke();

    // Wooden cue stick rack on left wall
    ctx.strokeStyle = '#5C4330';
    ctx.fillStyle = '#A66F47';
    ctx.beginPath();
    ctx.roundRect(r.x + 56, floorY - 134, 54, 130, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#F2CC8F';
    for (const qx of [68, 83, 98]) {
      ctx.beginPath();
      ctx.moveTo(r.x + qx, floorY - 124);
      ctx.lineTo(r.x + qx, floorY - 14);
      ctx.stroke();
    }

    // Score chalk & cozy lounge bar at right
    ctx.strokeStyle = '#5C4330';
    ctx.fillStyle = '#8B5E45';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 110, floorY - 56, 72, 56, 8);
    ctx.fill();
    ctx.stroke();
  } else if (r.id === 'b1-gym') {
    // Framed pastel dance/fitness mirrors with sparkle highlights + twin treadmills
    for (const [mx, title] of [
      [cx - 210, 'CARDIO ZONE'],
      [cx + 60, 'POWER ZONE'],
    ] as Array<[number, string]>) {
      ctx.fillStyle = '#C99B68';
      ctx.beginPath();
      ctx.roundRect(mx - 6, r.y + 62, 162, 160, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isNight ? '#344878' : '#DDF3FC';
      ctx.beginPath();
      ctx.roundRect(mx, r.y + 68, 150, 148, 7);
      ctx.fill();
      ctx.stroke();

      // Diagonal mirror shine stripes
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mx + 22, r.y + 115);
      ctx.lineTo(mx + 62, r.y + 76);
      ctx.moveTo(mx + 22, r.y + 148);
      ctx.lineTo(mx + 92, r.y + 78);
      ctx.stroke();
      ctx.fillStyle = 'rgba(92, 67, 48, 0.55)';
      ctx.font = '800 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, mx + 75, r.y + 202);
      ctx.strokeStyle = '#5C4330';
      ctx.lineWidth = 2;
    }

    // Twin cozy pastel treadmills at left & right workout spots
    for (const tx of [r.x + 130, r.x + r.w - 130]) {
      ctx.fillStyle = '#6B7280';
      ctx.beginPath();
      ctx.roundRect(tx - 46, floorY - 14, 92, 14, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9CA3AF';
      ctx.fillRect(tx + (tx < cx ? -42 : 34), floorY - 70, 8, 56);
    }

    // Pastel coral yoga mat in center
    ctx.fillStyle = '#F7B8CC';
    ctx.beginPath();
    ctx.roundRect(cx - 56, floorY + 2, 112, 18, 8);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws interactive tables, animated bouncing ping-pong ball, rolling billiards balls,
 * esports action flashes, gym equipment & celebration bursts on top of floor props.
 */
export function getPingPongRallyState(nowMs: number, reducedMotion = false) {
  const halfCycle = 1350;
  const fullCycle = halfCycle * 2;
  const t = reducedMotion ? 900 : nowMs % fullCycle;
  const dir: 1 | -1 = t < halfCycle ? 1 : -1;
  const u = (t % halfCycle) / halfCycle;
  const startX = dir === 1 ? 136 : 410;
  const endX = dir === 1 ? 410 : 136;
  const bounceX = dir === 1 ? 352 : 194;
  const bounceU = 0.7;

  let bx: number;
  let by: number;
  if (u <= bounceU) {
    const s = u / bounceU;
    bx = startX + (bounceX - startX) * s;
    by = -84 * (1 - s) + -88 * s - Math.sin(s * Math.PI) * 42;
  } else {
    const s = (u - bounceU) / (1 - bounceU);
    bx = bounceX + (endX - bounceX) * s;
    by = -88 * (1 - s) + -84 * s - Math.sin(s * Math.PI) * 18;
  }

  // Trailing ball dots slightly behind current u
  const trail = [0.04, 0.08].map((lag) => {
    const lu = Math.max(0, u - lag);
    if (lu <= bounceU) {
      const s = lu / bounceU;
      return {
        x: startX + (bounceX - startX) * s,
        y: -84 * (1 - s) + -88 * s - Math.sin(s * Math.PI) * 42,
      };
    }
    const s = (lu - bounceU) / (1 - bounceU);
    return {
      x: bounceX + (endX - bounceX) * s,
      y: -88 * (1 - s) + -84 * s - Math.sin(s * Math.PI) * 18,
    };
  });

  // Left swings when ball approaches left (dir===-1 && u>0.74) or just left (dir===1 && u<0.18)
  const leftSwing =
    dir === -1 && u > 0.74
      ? (u - 0.74) / 0.26
      : dir === 1 && u < 0.18
        ? 1 - u / 0.18
        : 0;
  const rightSwing =
    dir === 1 && u > 0.74
      ? (u - 0.74) / 0.26
      : dir === -1 && u < 0.18
        ? 1 - u / 0.18
        : 0;

  return {
    dir,
    u,
    bx,
    by,
    bounceX,
    isBounceFlash: u >= 0.67 && u <= 0.84,
    leftSwing,
    rightSwing,
    trail,
  };
}

export function getBilliardsShotState(
  nowMs: number,
  hasLeft: boolean,
  hasRight: boolean,
  reducedMotion = false,
) {
  const cycleMs = 4200;
  const cycleIndex = Math.floor(nowMs / cycleMs);
  const shooterSide: 'left' | 'right' =
    hasLeft && hasRight ? (cycleIndex % 2 === 0 ? 'left' : 'right') : hasRight ? 'right' : 'left';
  const p = reducedMotion ? 0.35 : (nowMs % cycleMs) / cycleMs;

  const isAim = p < 0.44;
  const isThrust = p >= 0.44 && p < 0.60;
  const isCarom = p >= 0.60 && p < 0.90;
  const isCelebrate = p >= 0.90;

  const cueStartX = shooterSide === 'left' ? -326 : -214;
  const objStartX = shooterSide === 'left' ? -254 : -286;
  const objHitX = shooterSide === 'left' ? -262 : -278;
  const pocketX = shooterSide === 'left' ? -182 : -352;
  const pocketY = 246;
  const feltY = 251;

  let cueBallX = cueStartX;
  const cueBallY = feltY;
  let objBallX = objStartX;
  let objBallY = feltY;
  let objRadius = 4.6;
  let cueStickPull = 0;

  if (isAim) {
    cueStickPull = Math.sin(p * Math.PI * 6) * 3;
  } else if (isThrust) {
    const tp = (p - 0.44) / 0.16;
    cueStickPull = tp < 0.55 ? (tp / 0.55) * 14 : (1 - (tp - 0.55) / 0.45) * 14 - 4;
  } else if (isCarom) {
    const cp = (p - 0.60) / 0.30;
    const hitT = Math.min(1, cp / 0.38);
    cueBallX = cueStartX + (objHitX - cueStartX) * hitT;
    if (cp >= 0.38) {
      const sp = (cp - 0.38) / 0.62;
      objBallX = objStartX + (pocketX - objStartX) * sp;
      objBallY = feltY + (pocketY - feltY) * sp;
      objRadius = sp > 0.8 ? Math.max(0.5, 4.6 * (1 - (sp - 0.8) / 0.2)) : 4.6;
    }
  } else {
    cueBallX = objHitX;
    objBallX = pocketX;
    objBallY = pocketY;
    objRadius = 0;
  }

  return {
    shooterSide,
    p,
    isAim,
    isThrust,
    isCarom,
    isCelebrate,
    cueStartX,
    cueBallX,
    cueBallY,
    objBallX,
    objBallY,
    objRadius,
    cueStickPull,
    isImpactFlash: isCarom && p >= 0.69 && p <= 0.76,
  };
}

/** Computes synchronized CrossPet pose & body transforms (sit/lunge/aim/jog/curl) for B1 players. */
export function computeClubActorMotion(
  state: ClubMatchState,
  actorKey: string,
  nowMs: number,
  reducedMotion: boolean,
  clockNow = nowMs,
): ChibiClubMotion | null {
  for (const def of CLUB_ROOMS) {
    const rm = state.rooms[def.id];
    const isLeft = rm.leftKey === actorKey;
    const isRight = rm.rightKey === actorKey;
    const isExtra = rm.extraKeys.includes(actorKey);
    if (!isLeft && !isRight && !isExtra) continue;

    const inBurst = Boolean(rm.burstText && clockNow <= rm.burstUntil);

    if (def.id === 'b1-esports') {
      if (isLeft || isRight) {
        const jiggle = reducedMotion ? 0 : Math.sin(nowMs * 0.028 + (isLeft ? 0 : 1.7)) * 1.2;
        const cycle = Math.floor(nowMs / 3200) % 3;
        return {
          poseOverride: inBurst ? 'redhot' : cycle === 0 ? 'running' : cycle === 1 ? 'hum' : 'proud',
          offsetX: 0,
          offsetY: jiggle,
          tiltRad: isLeft ? -0.07 : 0.07,
          scaleX: 1,
          scaleY: 1,
          hideShadow: true,
          seatedClipY: -46,
          spriteHeight: 68,
        };
      }
      return {
        poseOverride: inBurst ? 'happy' : 'delegating',
        offsetX: 0,
        offsetY: reducedMotion ? 0 : -Math.abs(Math.sin(nowMs * 0.008)) * 3,
        tiltRad: 0,
        scaleX: 1,
        scaleY: 1,
        spriteHeight: 74,
      };
    }

    if (def.id === 'b1-pingpong') {
      if (isLeft || isRight) {
        const hasPair = Boolean(rm.leftKey && rm.rightKey);
        if (!hasPair) {
          return {
            poseOverride: inBurst ? 'proud' : 'hum',
            offsetX: 0,
            offsetY: reducedMotion ? 0 : -Math.abs(Math.sin(nowMs * 0.008)) * 2,
            tiltRad: 0,
            scaleX: 1,
            scaleY: 1,
            spriteHeight: 76,
          };
        }
        const rally = getPingPongRallyState(nowMs, reducedMotion);
        const swing = isLeft ? rally.leftSwing : rally.rightSwing;
        const sway = reducedMotion ? 0 : Math.sin(nowMs * 0.008 + (isLeft ? 0 : 2)) * 3;
        const lungeX = (isLeft ? 9 : -9) * swing;
        const bounce = reducedMotion ? 0 : -Math.abs(Math.sin(nowMs * 0.011)) * 2.5 - swing * 3;
        return {
          poseOverride: inBurst
            ? rm.cheerSide === (isLeft ? 'left' : 'right')
              ? 'redhot'
              : 'proud'
            : swing > 0.35
              ? 'redhot'
              : 'running',
          offsetX: sway + lungeX,
          offsetY: bounce,
          tiltRad: (isLeft ? 0.14 : -0.14) * swing,
          scaleX: 1 + 0.08 * swing,
          scaleY: 1 - 0.06 * swing,
          spriteHeight: 76,
        };
      }
      return {
        poseOverride: inBurst ? 'happy' : 'delegating',
        offsetX: 0,
        offsetY: reducedMotion ? 0 : -Math.abs(Math.sin(nowMs * 0.007)) * 2.5,
        tiltRad: 0,
        scaleX: 1,
        scaleY: 1,
        spriteHeight: 72,
      };
    }

    if (def.id === 'b1-billiards') {
      if (isLeft || isRight) {
        const shot = getBilliardsShotState(nowMs, Boolean(rm.leftKey), Boolean(rm.rightKey), reducedMotion);
        const isShooter = (isLeft && shot.shooterSide === 'left') || (isRight && shot.shooterSide === 'right');
        const lean = isShooter && (shot.isAim || shot.isThrust) ? 1 : 0;
        const pop = isShooter && shot.isCelebrate ? -4 : 0;
        return {
          poseOverride: isShooter
            ? shot.isCelebrate || inBurst
              ? 'proud'
              : shot.isThrust
                ? 'running'
                : 'thinking'
            : shot.isCelebrate
              ? 'surprised'
              : 'hum',
          offsetX: lean * (isLeft ? 4 : -4),
          offsetY: pop + (reducedMotion ? 0 : Math.sin(nowMs * 0.004) * 0.8),
          tiltRad: lean * (isLeft ? 0.1 : -0.1),
          scaleX: 1,
          scaleY: 1,
          spriteHeight: 76,
        };
      }
      return {
        poseOverride: 'happy',
        offsetX: 0,
        offsetY: 0,
        tiltRad: 0,
        scaleX: 1,
        scaleY: 1,
        spriteHeight: 74,
      };
    }

    if (def.id === 'b1-gym') {
      if (isLeft || isRight) {
        // Energetic treadmill jogging cycle
        const stride = reducedMotion ? 0 : nowMs * 0.016 + (isLeft ? 0 : 1.5);
        const jogBounce = reducedMotion ? 0 : -Math.abs(Math.sin(stride)) * 5.5;
        const sprintPhase = Math.floor((nowMs + (isLeft ? 0 : 4000)) / 5000) % 3;
        return {
          poseOverride: inBurst || sprintPhase === 1 ? 'redhot' : sprintPhase === 0 ? 'running' : 'hum',
          offsetX: 0,
          offsetY: jogBounce,
          tiltRad: reducedMotion ? 0 : Math.sin(stride) * 0.06,
          scaleX: 1,
          scaleY: reducedMotion ? 1 : 1 - 0.03 * Math.cos(stride * 2),
          spriteHeight: 74,
        };
      }
      // Center yoga mat dumbbell curl & squat rhythm
      const curl = reducedMotion ? 0 : Math.sin(nowMs * 0.008);
      return {
        poseOverride: inBurst ? 'proud' : curl > 0.35 ? 'stretch' : 'redhot',
        offsetX: 0,
        offsetY: curl * 2.5,
        tiltRad: 0,
        scaleX: 1 + Math.max(0, -curl) * 0.04,
        scaleY: 1 - Math.max(0, -curl) * 0.04,
        spriteHeight: 74,
      };
    }
  }
  return null;
}

/**
 * Draws interactive tables, animated bouncing ping-pong ball, paddles, cue sticks,
 * scrolling gym treads, dumbbells & celebration bursts cleanly over characters & 2.5K art.
 */
export function renderClubForegroundEffects(
  ctx: CanvasRenderingContext2D,
  state: ClubMatchState,
  nowMs: number,
  reducedMotion: boolean,
  hasCustomBackdrop = false,
  clockNow = nowMs,
): void {
  ctx.save();

  if (hasCustomBackdrop) {
    // 1. Esports FX: Seated chair armrest lips + RGB monitor glow cones + Centered TV HUD (-261, -178)
    const esRm = state.rooms['b1-esports'];
    for (const [chairX, side] of [
      [-386, 'left'],
      [-164, 'right'],
    ] as Array<[number, 'left' | 'right']>) {
      const occupied = side === 'left' ? Boolean(esRm.leftKey) : Boolean(esRm.rightKey);
      if (!occupied) continue;

      // Subtle purple armrest / seat lap lip overlapping lower sprite so player sits INSIDE chair
      ctx.fillStyle = '#B79CED';
      ctx.strokeStyle = '#5B436E';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(chairX - 18, -55, 36, 10, 4);
      ctx.fill();
      ctx.stroke();

      // Soft pulsing monitor RGB glow cone onto desk & gamer
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const monX = side === 'left' ? -468 : -84;
      const pulse = reducedMotion ? 0.22 : 0.16 + 0.1 * Math.sin(nowMs * 0.008 + chairX);
      const glow = ctx.createRadialGradient(monX, -118, 6, chairX, -92, 96);
      glow.addColorStop(0, `rgba(125, 211, 252, ${pulse})`);
      glow.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(chairX, -96, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Tiny keycap sparks when gaming
      if (!reducedMotion && (esRm.leftKey || esRm.rightKey)) {
        const sparkY = -88 - ((nowMs * 0.03 + (side === 'left' ? 0 : 12)) % 18);
        ctx.font = '800 9px sans-serif';
        ctx.fillStyle = side === 'left' ? '#7DD3FC' : '#F472B6';
        ctx.textAlign = 'center';
        ctx.fillText(side === 'left' ? 'Q W E' : 'CLICK!', side === 'left' ? -446 : -106, sparkY);
      }
    }

    // Centered TV HUD inside painted starry monitor (-261, -178)
    const esHasPair = Boolean(esRm.leftKey && esRm.rightKey);
    const esHasAny = Boolean(esRm.leftKey || esRm.rightKey);
    ctx.fillStyle = esHasAny ? 'rgba(22, 18, 52, 0.72)' : 'rgba(22, 18, 52, 0.45)';
    ctx.strokeStyle = esHasAny ? 'rgba(167, 139, 250, 0.85)' : 'rgba(167, 139, 250, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-336, -196, 150, 36, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11px sans-serif';
    ctx.fillStyle = esHasAny ? '#FFE8A3' : '#CBD5E1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      esHasPair ? '⚡ ARENA VS ⚡' : esHasAny ? '🎮 SOLO RANKED' : '💤 STANDBY · 空闲',
      -261,
      esHasAny ? -184 : -178,
    );

    if (esHasPair) {
      // Animated dual HP / energy bars inside TV HUD
      const hpL = 44 + (reducedMotion ? 0 : Math.sin(nowMs * 0.004) * 10);
      const hpR = 44 + (reducedMotion ? 0 : Math.cos(nowMs * 0.004) * 10);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-322, -171, 52, 5);
      ctx.fillRect(-252, -171, 52, 5);
      ctx.fillStyle = '#60A5FA';
      ctx.fillRect(-322, -171, hpL, 5);
      ctx.fillStyle = '#F472B6';
      ctx.fillRect(-252 + (52 - hpR), -171, hpR, 5);
    } else if (esHasAny) {
      const soloBar = 68 + (reducedMotion ? 0 : Math.sin(nowMs * 0.004) * 18);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-314, -171, 106, 5);
      ctx.fillStyle = '#60A5FA';
      ctx.fillRect(-314, -171, soloBar, 5);
    }

    // 2. Ping-Pong FX: 1v1 Cross-Table Rally (only when both sides exist) or Solo Vertical Juggle
    const ppRm = state.rooms['b1-pingpong'];
    const ppHasPair = Boolean(ppRm.leftKey && ppRm.rightKey);
    if (ppHasPair) {
      const rally = getPingPongRallyState(nowMs, reducedMotion);

      const drawPaddle = (px: number, py: number, isLeftSide: boolean, swing: number, bladeColor: string) => {
        ctx.save();
        ctx.translate(px, py);
        const angle = isLeftSide ? 0.55 - swing * 1.1 : -0.55 + swing * 1.1;
        ctx.rotate(angle);
        // Handle
        ctx.fillStyle = '#C98A5B';
        ctx.strokeStyle = '#4A2F20';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-2.5, 4, 5, 11);
        ctx.strokeRect(-2.5, 4, 5, 11);
        // Rubber paddle head
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.ellipse(0, -3, 7.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Translucent motion arc during swing
        if (swing > 0.25 && !reducedMotion) {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${swing * 0.65})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(
            px,
            py - 2,
            18,
            isLeftSide ? -0.9 : Math.PI - 0.5,
            isLeftSide ? 0.5 : Math.PI + 0.9,
          );
          ctx.stroke();
          ctx.restore();
        }
      };

      drawPaddle(136 + rally.leftSwing * 8, -72, true, rally.leftSwing, '#E05252');
      drawPaddle(410 - rally.rightSwing * 8, -72, false, rally.rightSwing, '#3B82F6');

      // Tabletop shadow at wy=-88 so depth reads on the blue surface
      if (rally.bx >= 154 && rally.bx <= 394) {
        const heightAboveTable = Math.max(0, -88 - rally.by);
        const sScale = Math.max(0.45, 1 - heightAboveTable / 65);
        ctx.fillStyle = `rgba(22, 48, 66, ${0.32 * sScale})`;
        ctx.beginPath();
        ctx.ellipse(rally.bx, -88, 6 * sScale, 2.6 * sScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bounce ripple ring on painted tabletop
      if (rally.isBounceFlash) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(rally.bounceX, -88, 9, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Motion smear dots
      rally.trail.forEach((tr, idx) => {
        ctx.fillStyle = `rgba(255, 249, 226, ${0.42 - idx * 0.14})`;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 4 - idx * 0.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // Crisp animated ping-pong ball
      ctx.fillStyle = '#FFFDF0';
      ctx.strokeStyle = '#E07A5F';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rally.bx, rally.by, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (ppRm.leftKey || ppRm.rightKey) {
      // Extreme fallback: 1 player manually stranded alone practices vertical paddle bouncing (颠球)
      const soloLeft = Boolean(ppRm.leftKey);
      const px = soloLeft ? 136 : 410;
      const py = -72;
      const bladeColor = soloLeft ? '#E05252' : '#3B82F6';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(soloLeft ? 1.15 : -1.15);
      ctx.fillStyle = '#C98A5B';
      ctx.strokeStyle = '#4A2F20';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-2.5, 4, 5, 11);
      ctx.strokeRect(-2.5, 4, 5, 11);
      ctx.fillStyle = bladeColor;
      ctx.beginPath();
      ctx.ellipse(0, -3, 7.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const bounceY = -84 - (reducedMotion ? 10 : Math.abs(Math.sin(nowMs * 0.0075)) * 22);
      ctx.fillStyle = '#FFFDF0';
      ctx.strokeStyle = '#E07A5F';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, bounceY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Billiards FX: Felt-Locked Cue/Target Balls + Cue Stick Aim/Thrust + Pocket Sink
    const blRm = state.rooms['b1-billiards'];
    if (blRm.leftKey || blRm.rightKey) {
      const shot = getBilliardsShotState(
        nowMs,
        Boolean(blRm.leftKey),
        Boolean(blRm.rightKey),
        reducedMotion,
      );

      // Dotted white aim line during aim
      if (shot.isAim) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(shot.cueBallX, shot.cueBallY);
        ctx.lineTo(shot.objBallX, shot.objBallY);
        ctx.stroke();
        ctx.restore();
      }

      // Cue ball shadow + ball (strictly on green felt wy=251!)
      ctx.fillStyle = 'rgba(18, 52, 34, 0.35)';
      ctx.beginPath();
      ctx.ellipse(shot.cueBallX, shot.cueBallY + 3, 4.6, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#2D221C';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(shot.cueBallX, shot.cueBallY, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Target ball + shadow (slides into corner pocket)
      if (shot.objRadius > 0.6) {
        ctx.fillStyle = 'rgba(18, 52, 34, 0.35)';
        ctx.beginPath();
        ctx.ellipse(shot.objBallX, shot.objBallY + 3, shot.objRadius, shot.objRadius * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E05252';
        ctx.strokeStyle = '#2D221C';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(shot.objBallX, shot.objBallY, shot.objRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Tapered wooden cue stick held by active shooter during aim/thrust
      if (shot.isAim || shot.isThrust) {
        const dirSign = shot.shooterSide === 'left' ? -1 : 1;
        const tipX = shot.cueStartX + dirSign * (8 + shot.cueStickPull);
        const tipY = shot.cueBallY;
        const buttX = tipX + dirSign * 78;
        const buttY = tipY + 12;

        ctx.save();
        ctx.strokeStyle = '#B87A4B';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(buttX, buttY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Blue chalk cue tip
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (shot.isImpactFlash && !reducedMotion) {
        ctx.strokeStyle = '#FFF3B0';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(shot.cueBallX + Math.cos(a) * 5, shot.cueBallY + Math.sin(a) * 5);
          ctx.lineTo(shot.cueBallX + Math.cos(a) * 11, shot.cueBallY + Math.sin(a) * 11);
          ctx.stroke();
        }
      }
    }

    // 4. Fitness Gym FX: Scrolling Treadmill Belts + Heel Puffs + Sweat Drops + Animated Dumbbells
    const gymRm = state.rooms['b1-gym'];
    const drawBeltScroll = (
      quad: Array<[number, number]>,
      ledX: number,
      puffX: number,
      phaseOff: number,
    ) => {
      // Green active console LED
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(ledX, 240, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Clipped moving tread lines on painted dark belt
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(quad[0][0], quad[0][1]);
      for (let i = 1; i < quad.length; i += 1) ctx.lineTo(quad[i][0], quad[i][1]);
      ctx.closePath();
      ctx.clip();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 2;
      const scroll = reducedMotion ? 0 : ((nowMs * 0.045 + phaseOff) % 10);
      for (let ty = 294 + scroll; ty <= 326; ty += 10) {
        ctx.beginPath();
        ctx.moveTo(quad[0][0] - 40, ty);
        ctx.lineTo(quad[1][0] + 40, ty);
        ctx.stroke();
      }
      ctx.restore();

      // Running heel dust puffs & cyan sweat drops
      if (!reducedMotion) {
        const puffPhase = ((nowMs * 0.008 + phaseOff) % 1);
        ctx.fillStyle = `rgba(255, 250, 240, ${0.65 * (1 - puffPhase)})`;
        ctx.beginPath();
        ctx.arc(puffX + (ledX < 250 ? -12 : 12) * puffPhase, 310 - puffPhase * 8, 3.5 + puffPhase * 3, 0, Math.PI * 2);
        ctx.fill();

        const dropPhase = ((nowMs * 0.003 + phaseOff) % 1);
        ctx.fillStyle = `rgba(107, 184, 232, ${1 - dropPhase * 0.7})`;
        ctx.beginPath();
        ctx.arc(puffX + (ledX < 250 ? -18 : 18), 248 + dropPhase * 16, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (gymRm.leftKey) {
      drawBeltScroll(
        [
          [117, 296],
          [154, 296],
          [124, 324],
          [86, 324],
        ],
        133,
        118,
        0,
      );
    }
    if (gymRm.rightKey) {
      drawBeltScroll(
        [
          [383, 296],
          [424, 296],
          [455, 324],
          [414, 324],
        ],
        406,
        422,
        5,
      );
    }
    if (gymRm.extraKeys.length > 0) {
      // Twin animated dumbbells curling in sync with yoga-mat athlete
      const curl = reducedMotion ? 0 : Math.sin(nowMs * 0.008);
      const dbY = 282 - Math.max(0, curl) * 14;
      for (const dbX of [244, 288]) {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(dbX - 6, dbY - 2, 12, 4, 2);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.roundRect(dbX - 9, dbY - 5, 4, 10, 1.5);
        ctx.roundRect(dbX + 5, dbY - 5, 4, 10, 1.5);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else {
    // 1. Procedural fallback Ping-Pong Table + Live Bouncing Ball
    const pp = CLUB_ROOMS[1];
    const ppCx = pp.x + pp.w / 2;
    const ppY = pp.y + pp.h - 46;
    ctx.strokeStyle = '#5C4330';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#2B7A78';
    ctx.beginPath();
    ctx.roundRect(ppCx - 110, ppY - 22, 220, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(ppCx - 104, ppY - 20, 208, 3);
    ctx.fillRect(ppCx - 2, ppY - 33, 4, 13);
    ctx.fillStyle = '#6B4E42';
    ctx.fillRect(ppCx - 80, ppY, 8, 18);
    ctx.fillRect(ppCx + 72, ppY, 8, 18);

    if (state.rooms['b1-pingpong'].leftKey && state.rooms['b1-pingpong'].rightKey) {
      const t = reducedMotion ? 0.5 : (nowMs * 0.0032) % 2;
      const ping = t <= 1 ? t : 2 - t;
      const bx = ppCx - 86 + ping * 172;
      const arc = Math.abs(Math.sin(ping * Math.PI)) * 34;
      const by = ppY - 28 - arc;
      ctx.fillStyle = '#FFF9E2';
      ctx.strokeStyle = '#E07A5F';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2. Procedural fallback Billiards Table + Colored Balls
    const bl = CLUB_ROOMS[2];
    const blCx = bl.x + bl.w / 2;
    const blY = bl.y + bl.h - 42;
    ctx.fillStyle = '#8B5A3C';
    ctx.strokeStyle = '#4A2F20';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(blCx - 106, blY - 30, 212, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2F8F63';
    ctx.beginPath();
    ctx.roundRect(blCx - 94, blY - 24, 188, 18, 4);
    ctx.fill();

    const ballShift = reducedMotion ? 0 : Math.sin(nowMs * 0.0024) * 42;
    for (const [bx, col] of [
      [blCx + ballShift, '#FFFFFF'],
      [blCx - 24 - ballShift * 0.3, '#F59E0B'],
      [blCx + 28, '#E05252'],
      [blCx + 44, '#3B82F6'],
    ] as Array<[number, string]>) {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#2D221C';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, blY - 15, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Procedural Esports Flash
    const es = CLUB_ROOMS[0];
    const esCx = es.x + es.w / 2;
    if (state.rooms['b1-esports'].leftKey && state.rooms['b1-esports'].rightKey && !reducedMotion) {
      const pulse = 0.55 + 0.45 * Math.sin(nowMs * 0.01);
      ctx.fillStyle = `rgba(124, 108, 224, ${pulse})`;
      ctx.font = '800 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ COMBO VS ⚡', esCx, es.y + 52);
    }

    // 4. Procedural Gym Dumbbell
    const gym = CLUB_ROOMS[3];
    const gCx = gym.x + gym.w / 2;
    const gY = gym.y + gym.h - 46;
    ctx.fillStyle = '#52525B';
    ctx.strokeStyle = '#27272A';
    ctx.lineWidth = 1.4;
    ctx.fillRect(gCx - 16, gY - 8, 32, 4);
    ctx.beginPath();
    ctx.roundRect(gCx - 24, gY - 12, 8, 12, 2);
    ctx.roundRect(gCx + 16, gY - 12, 8, 12, 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5. Active Match Celebration Bursts
  for (const r of CLUB_ROOMS) {
    const rm = state.rooms[r.id];
    if (!rm.burstText || clockNow > rm.burstUntil) continue;
    const cx = r.x + r.w / 2;
    const by = r.y + 62 - (reducedMotion ? 0 : Math.sin(nowMs * 0.012) * 3);
    ctx.font = '800 12px "PingFang SC", "Microsoft YaHei UI", sans-serif';
    const bw = ctx.measureText(rm.burstText).width + 24;
    ctx.fillStyle = '#FFFDF7';
    ctx.strokeStyle = rm.burstColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, by - 14, bw, 28, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4A3525';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rm.burstText, cx, by);
  }

  ctx.restore();
}
