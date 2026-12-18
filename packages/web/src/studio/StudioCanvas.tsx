import React, { useEffect, useRef } from 'react';
import type { AgentInstance, AgentWorkState, AvatarAppearance, CrossPetCharacterId, DepartmentId, RosterEmployee, StudioSnapshot } from '@studio/shared';
import {
  FURNITURE,
  SEAT_ANCHORS,
  WORLD_BOUNDS,
  buildBlockedSet,
  expandGlassPartitions,
  isTileWalkable,
  tileToScreen,
} from './iso-map.js';
import { findNearestWalkable, findPath, type GridStep } from './pathfinding.js';
import {
  getStudioPetPosition,
  renderActiveRoomHighlights,
  renderFurnitureItem,
  renderGlassTileSegment,
  renderRoomLabels,
  renderStudioFloor,
  renderStudioPet,
} from './room-renderer.js';
import { BACKDROP_BOUNDS, getStudioBackdropImage } from './studio-backdrop.js';
import { renderCharacterOverlay, renderChibiCharacter } from './chibi-renderer.js';
import {
  clearAnticOnLiveBind,
  createIdleAntic,
  pickRandomSlacking,
  resolveAnticRenderState,
  selectWhipSupervisor,
  startBonkAntic,
  startCaughtAntic,
  startCoaxAntic,
  startNoodleDanceAntic,
  startRallyAntic,
  type ActorLoungeRenderState,
  type LoungeActionKind,
  type LoungeAnticPhase,
  type LoungeAnticState,
  type SlackingKind,
} from './lounge-antics.js';
import { renderWhipSupervisionEffect } from './lounge-effects.js';
import {
  createWeatherParticles,
  getAtmosphereOverlay,
  renderConfetti,
  renderWeather,
  spawnCelebrationConfetti,
  type ConfettiPiece,
  type WeatherParticle,
} from './atmosphere.js';
import { studioAudio } from './audio.js';

export interface SelectedEntity {
  rosterId: string | null;
  agentId: string | null;
}

interface ActorRuntime {
  key: string;
  rosterId: string | null;
  agentId: string | null;
  name: string;
  appearance: AvatarAppearance;
  workState: AgentWorkState;
  department: DepartmentId;
  isLiveBound: boolean;
  wantLounge: boolean;
  seatId: string | null;
  phaseOffsetMs: number;
  isDemo: boolean;
  parentId: string | null;
  stepProgress: { completed: number; total: number } | null;
  tx: number;
  ty: number;
  targetTx: number;
  targetTy: number;
  path: GridStep[];
  screenX: number;
  screenY: number;
  facingLeft: boolean;
  nextWanderAt: number;
  antic: LoungeAnticState;
  nextSlackAt: number;
}

export interface IdleActorSelection {
  key: string;
  rosterId: string;
  name: string;
  crosspetId?: CrossPetCharacterId;
  phase: LoungeAnticPhase;
  bubbleText: string;
  supervisorPreviewName: string | null;
  heartTip: boolean;
}

export interface AnticTriggerEvent {
  kind: 'catch' | LoungeActionKind;
  actorName: string;
  partnerName?: string;
  targetCrosspetId?: CrossPetCharacterId;
  supervisorCrosspetId?: CrossPetCharacterId;
  slackingKind?: SlackingKind;
  message: string;
}

interface StudioCanvasProps {
  snapshot: StudioSnapshot;
  selected: SelectedEntity | null;
  onSelect: (sel: SelectedEntity | null) => void;
  resetCameraSeq: number;
  anticCommand?: { seq: number; kind: LoungeActionKind; targetKey?: string } | null;
  onIdleSelect?: (info: IdleActorSelection | null) => void;
  onAnticTriggered?: (event: AnticTriggerEvent) => void;
}

const DEPT_TO_CROSSPET: Record<DepartmentId, CrossPetCharacterId> = {
  boss_office: 'gemini',
  hq: 'gemini',
  meeting_room: 'gemini',
  architecture: 'gpt',
  engineering: 'claude',
  research: 'grok',
  qa: 'qwen',
  security_review: 'glm',
  design: 'doubao',
  docs: 'kimi',
  devops: 'minimax',
  lounge: 'doubao',
};

function appearanceForOverflowAgent(department: DepartmentId, displayName: string): AvatarAppearance {
  const lower = displayName.toLowerCase();
  let crosspetId: CrossPetCharacterId = DEPT_TO_CROSSPET[department] ?? 'claude';
  if (lower.includes('gemini')) crosspetId = 'gemini';
  else if (lower.includes('gpt')) crosspetId = 'gpt';
  else if (lower.includes('claude')) crosspetId = 'claude';
  else if (lower.includes('deepseek')) crosspetId = 'deepseek';
  else if (lower.includes('grok')) crosspetId = 'grok';
  else if (lower.includes('qwen') || displayName.includes('千问')) crosspetId = 'qwen';
  else if (lower.includes('glm')) crosspetId = 'glm';
  else if (lower.includes('kimi')) crosspetId = 'kimi';
  else if (lower.includes('minimax')) crosspetId = 'minimax';
  else if (lower.includes('doubao') || displayName.includes('豆包')) crosspetId = 'doubao';

  return {
    crosspetId,
    hairStyle: 'parted',
    hairColor: '#4A5568',
    skinTone: '#FFE0C4',
    outfitColor: '#4A7C9B',
    accentColor: '#F2CC8F',
    accessory: 'hoodie_headphones',
  };
}

const BLOCKED_SET = buildBlockedSet();
const GLASS_SEGMENTS = expandGlassPartitions();

function hashStringToMs(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 19200;
}

function fitCameraToViewport(
  viewW: number,
  viewH: number,
  isDemo: boolean,
): { x: number; y: number; zoom: number } {
  const safeLeftRight = viewW < 640 ? 16 : 36;
  const topPad = (viewW < 860 ? 112 : 94) + (isDemo ? 38 : 0);
  const bottomPad = viewW < 860 ? 82 : 76;
  const availW = Math.max(180, viewW - safeLeftRight);
  const availH = Math.max(180, viewH - topPad - bottomPad);

  const zoom = Math.max(
    0.26,
    Math.min(1.12, Math.min(availW / WORLD_BOUNDS.width, availH / WORLD_BOUNDS.height)),
  );
  const x = -WORLD_BOUNDS.centerX * zoom;
  const y = (topPad - bottomPad) * 0.5 - WORLD_BOUNDS.centerY * zoom;
  return { x, y, zoom };
}

function pickSeatForActor(
  department: DepartmentId,
  wantLounge: boolean,
  usedSeats: Set<string>,
  usedCoords: Set<string>,
  seedIndex: number,
): { seatId: string | null; tx: number; ty: number } {
  const targetRoom = wantLounge ? 'lounge' : department;
  const roomSeats = SEAT_ANCHORS.filter((s) => s.roomId === targetRoom);
  const pool = roomSeats.length > 0 ? roomSeats : SEAT_ANCHORS.filter((s) => s.roomId === 'hq');

  for (const seat of pool) {
    const coordKey = `${seat.tx},${seat.ty}`;
    if (!usedSeats.has(seat.id) && !usedCoords.has(coordKey)) {
      usedSeats.add(seat.id);
      usedCoords.add(coordKey);
      return { seatId: seat.id, tx: seat.tx, ty: seat.ty };
    }
  }

  const base = pool[seedIndex % pool.length];
  const fallback = findNearestWalkable(base.tx + 1, base.ty, BLOCKED_SET) ?? {
    tx: base.tx,
    ty: base.ty,
  };
  usedCoords.add(`${fallback.tx},${fallback.ty}`);
  return { seatId: null, tx: fallback.tx, ty: fallback.ty };
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  snapshot,
  selected,
  onSelect,
  resetCameraSeq,
  anticCommand,
  onIdleSelect,
  onAnticTriggered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const selectedRef = useRef(selected);
  const onIdleSelectRef = useRef(onIdleSelect);
  const onAnticTriggeredRef = useRef(onAnticTriggered);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const hoveredKeyRef = useRef<string | null>(null);
  const cameraRef = useRef({ x: -120, y: -330, zoom: 0.78 });
  const hasFittedInitialRef = useRef(false);
  const resizeFnRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
  });
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const weatherRef = useRef<WeatherParticle[]>([]);
  const prevCelebrationRef = useRef<number>(snapshot.celebrationTrigger);

  snapshotRef.current = snapshot;
  selectedRef.current = selected;
  onIdleSelectRef.current = onIdleSelect;
  onAnticTriggeredRef.current = onAnticTriggered;

  // Auto-fit camera to viewport whenever explicitly reset
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.clientWidth < 10 || canvas.clientHeight < 10) return;
    cameraRef.current = fitCameraToViewport(
      canvas.clientWidth,
      canvas.clientHeight,
      snapshotRef.current.isDemo,
    );
  }, [resetCameraSeq]);

  // Re-run canvas resize immediately if lowPerformanceMode (DPR cap) changes
  useEffect(() => {
    resizeFnRef.current?.();
  }, [snapshot.settings.lowPerformanceMode]);

  // Trigger celebratory confetti when real task completes (uses CSS pixels to match ctx DPR transform)
  useEffect(() => {
    if (snapshot.celebrationTrigger > prevCelebrationRef.current) {
      prevCelebrationRef.current = snapshot.celebrationTrigger;
      const canvas = canvasRef.current;
      if (canvas && !snapshot.settings.reducedMotion) {
        confettiRef.current.push(
          ...spawnCelebrationConfetti(canvas.clientWidth / 2, canvas.clientHeight / 3),
        );
        studioAudio.playTone('success');
      }
    }
  }, [snapshot.celebrationTrigger, snapshot.settings.reducedMotion]);

  // Reconcile actors from snapshot roster + active overflow agents without hijacking ongoing lounge strolls
  useEffect(() => {
    const map = actorsRef.current;
    const nextKeys = new Set<string>();
    const usedSeats = new Set<string>();
    const usedCoords = new Set<string>();
    const agentById = new Map<string, AgentInstance>();
    for (const a of snapshot.agents) {
      agentById.set(a.id, a);
    }

    const maxChars = snapshot.settings.lowPerformanceMode
      ? Math.min(10, snapshot.settings.maxVisibleAgents)
      : snapshot.settings.maxVisibleAgents;

    // Reserve seats/coords of existing idle employees who are already wandering inside the lounge
    for (const emp of snapshot.roster) {
      const key = `roster:${emp.id}`;
      const existing = map.get(key);
      const boundAgent = emp.boundAgentId ? agentById.get(emp.boundAgentId) : undefined;
      const isLiveBound = Boolean(boundAgent && (boundAgent.isLive || boundAgent.workState !== 'idle'));
      const workState: AgentWorkState = boundAgent ? boundAgent.workState : 'idle';
      const wantLounge = !isLiveBound && workState === 'idle';
      if (existing && existing.wantLounge && wantLounge) {
        if (existing.seatId) usedSeats.add(existing.seatId);
        usedCoords.add(`${Math.round(existing.targetTx)},${Math.round(existing.targetTy)}`);
      }
    }

    let count = 0;

    // 1. Permanent roster employees
    snapshot.roster.forEach((emp: RosterEmployee, idx: number) => {
      if (count >= maxChars) return;
      count += 1;
      const key = `roster:${emp.id}`;
      nextKeys.add(key);

      const boundAgent = emp.boundAgentId ? agentById.get(emp.boundAgentId) : undefined;
      const isLiveBound = Boolean(boundAgent && (boundAgent.isLive || boundAgent.workState !== 'idle'));
      const workState: AgentWorkState = boundAgent ? boundAgent.workState : 'idle';
      const dept: DepartmentId = boundAgent ? boundAgent.department : emp.department;
      const wantLounge = !isLiveBound && workState === 'idle';

      const existing = map.get(key);
      if (!existing) {
        const seat = pickSeatForActor(dept, wantLounge, usedSeats, usedCoords, idx);
        const scr = tileToScreen(seat.tx, seat.ty);
        map.set(key, {
          key,
          rosterId: emp.id,
          agentId: boundAgent?.id ?? null,
          name: emp.name,
          appearance: emp.appearance,
          workState,
          department: dept,
          isLiveBound,
          wantLounge,
          seatId: seat.seatId,
          phaseOffsetMs: hashStringToMs(key),
          isDemo: snapshot.isDemo,
          parentId: boundAgent?.parentId ?? null,
          stepProgress: boundAgent?.stepProgress ?? null,
          tx: seat.tx,
          ty: seat.ty,
          targetTx: seat.tx,
          targetTy: seat.ty,
          path: [],
          screenX: scr.x,
          screenY: scr.y,
          facingLeft: false,
          nextWanderAt: Date.now() + 3500 + idx * 1100,
          antic: createIdleAntic(),
          nextSlackAt: Date.now() + 2600 + idx * 3200,
        });
      } else {
        const mustRepathRoom =
          existing.wantLounge !== wantLounge || (!wantLounge && existing.department !== dept);
        existing.agentId = boundAgent?.id ?? null;
        existing.name = emp.name;
        existing.appearance = emp.appearance;
        existing.workState = workState;
        existing.department = dept;
        existing.isLiveBound = isLiveBound;
        existing.wantLounge = wantLounge;
        existing.isDemo = snapshot.isDemo;
        existing.parentId = boundAgent?.parentId ?? null;
        existing.stepProgress = boundAgent?.stepProgress ?? null;
        if (!wantLounge) {
          clearAnticOnLiveBind(map, key);
        }

        if (mustRepathRoom) {
          const seat = pickSeatForActor(dept, wantLounge, usedSeats, usedCoords, idx);
          existing.seatId = seat.seatId;
          const nextPath = findPath({ tx: existing.tx, ty: existing.ty }, seat, BLOCKED_SET);
          if (nextPath.length > 0 || (Math.round(existing.tx) === seat.tx && Math.round(existing.ty) === seat.ty)) {
            existing.targetTx = seat.tx;
            existing.targetTy = seat.ty;
            existing.path = nextPath;
          }
        } else if (!wantLounge && existing.seatId) {
          usedSeats.add(existing.seatId);
          usedCoords.add(`${Math.round(existing.targetTx)},${Math.round(existing.targetTy)}`);
        }
      }
    });

    // 2. Overflow live subagents beyond permanent roster seats
    const overflowAgents = snapshot.agents.filter((a) => a.isLive && !a.rosterEmployeeId);
    overflowAgents.forEach((ag, idx) => {
      if (count >= maxChars) return;
      count += 1;
      const key = `agent:${ag.id}`;
      nextKeys.add(key);
      const existing = map.get(key);
      if (!existing) {
        const seat = pickSeatForActor(ag.department, false, usedSeats, usedCoords, idx + 10);
        const scr = tileToScreen(seat.tx, seat.ty);
        map.set(key, {
          key,
          rosterId: null,
          agentId: ag.id,
          name: ag.displayName,
          appearance: appearanceForOverflowAgent(ag.department, ag.displayName),
          workState: ag.workState,
          department: ag.department,
          isLiveBound: true,
          wantLounge: false,
          seatId: seat.seatId,
          phaseOffsetMs: hashStringToMs(key),
          isDemo: ag.isDemo,
          parentId: ag.parentId,
          stepProgress: ag.stepProgress ?? null,
          tx: seat.tx,
          ty: seat.ty,
          targetTx: seat.tx,
          targetTy: seat.ty,
          path: [],
          screenX: scr.x,
          screenY: scr.y,
          facingLeft: false,
          nextWanderAt: Date.now() + 999999,
          antic: createIdleAntic(),
          nextSlackAt: Date.now() + 999999,
        });
      } else {
        const deptChanged = existing.department !== ag.department;
        existing.name = ag.displayName;
        existing.appearance = appearanceForOverflowAgent(ag.department, ag.displayName);
        existing.workState = ag.workState;
        existing.department = ag.department;
        existing.parentId = ag.parentId;
        existing.stepProgress = ag.stepProgress ?? null;
        if (deptChanged) {
          const seat = pickSeatForActor(ag.department, false, usedSeats, usedCoords, idx + 10);
          existing.seatId = seat.seatId;
          const nextPath = findPath({ tx: existing.tx, ty: existing.ty }, seat, BLOCKED_SET);
          if (nextPath.length > 0) {
            existing.targetTx = seat.tx;
            existing.targetTy = seat.ty;
            existing.path = nextPath;
          }
        } else {
          if (existing.seatId) usedSeats.add(existing.seatId);
          usedCoords.add(`${Math.round(existing.targetTx)},${Math.round(existing.targetTy)}`);
        }
      }
    });

    for (const k of map.keys()) {
      if (!nextKeys.has(k)) {
        clearAnticOnLiveBind(map, k);
        map.delete(k);
      }
    }
  }, [snapshot]);

  // Execute boss-triggered lounge interactions (bonk, whip supervision, coax, noodle dance, megaphone rally)
  useEffect(() => {
    if (!anticCommand || anticCommand.seq <= 0) return;
    const actors = actorsRef.current;
    const now = Date.now();
    const idleActors = Array.from(actors.values()).filter((a) => a.wantLounge && a.rosterId);
    if (idleActors.length === 0) {
      onAnticTriggeredRef.current?.({
        kind: anticCommand.kind,
        actorName: '工作室',
        message: '当前全员都在专注执行真实任务，休息区暂无摸鱼员工~',
      });
      return;
    }

    if (anticCommand.kind === 'rally') {
      let caughtSlackerCount = 0;
      for (const a of idleActors) {
        const wasSlacking = a.antic.phase === 'slacking';
        if (wasSlacking) caughtSlackerCount += 1;
        clearAnticOnLiveBind(actors, a.key);
        a.antic = startRallyAntic(now, wasSlacking);
        a.nextSlackAt = now + 18000 + Math.random() * 12000;
      }
      studioAudio.playTone('megaphone');
      onAnticTriggeredRef.current?.({
        kind: 'rally',
        actorName: `${idleActors.length} 位休息区员工`,
        targetCrosspetId: 'deepseek',
        message:
          caughtSlackerCount > 0
            ? `📢 大喇叭点名！当场惊醒 ${caughtSlackerCount} 位摸鱼小可爱`
            : `📢 休息区全员点名集合！${idleActors.length} 位员工立刻立正报到`,
      });
      return;
    }

    const target =
      (anticCommand.targetKey ? actors.get(anticCommand.targetKey) : undefined) ?? idleActors[0];
    if (!target || !target.wantLounge) return;

    clearAnticOnLiveBind(actors, target.key);
    target.path = [];

    if (anticCommand.kind === 'bonk') {
      target.antic = startBonkAntic(now, target.name);
      target.nextSlackAt = now + 18000;
      studioAudio.playTone('bonk');
      onAnticTriggeredRef.current?.({
        kind: 'bonk',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        message: `🪵 轻敲了一下 ${target.name}：「收到，马上专注待命！」`,
      });
    } else if (anticCommand.kind === 'coax') {
      target.antic = startCoaxAntic(now, target.name);
      target.nextSlackAt = now + 18000;
      studioAudio.playTone('coax');
      onAnticTriggeredRef.current?.({
        kind: 'coax',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        message: `🫧 摸头安抚了 ${target.name}：「干劲恢复 100%~」`,
      });
    } else if (anticCommand.kind === 'noodle_dance') {
      target.antic = startNoodleDanceAntic(now, target.appearance.crosspetId);
      target.nextSlackAt = now + 22000;
      studioAudio.playTone('notify');
      onAnticTriggeredRef.current?.({
        kind: 'noodle_dance',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        slackingKind: 'noodle_dance',
        message: `🍜 给 ${target.name} 套上了泡面桶：休息区摇摆舞开跳！`,
      });
    } else if (anticCommand.kind === 'whip') {
      const supChoice = selectWhipSupervisor(
        target.key,
        target.appearance.crosspetId,
        idleActors.map((a) => ({
          key: a.key,
          name: a.name,
          crosspetId: a.appearance.crosspetId,
        })),
      );
      const sup = supChoice ? actors.get(supChoice.key) : undefined;
      if (!sup || !supChoice) {
        target.antic = startBonkAntic(now, target.name);
        studioAudio.playTone('bonk');
        onAnticTriggeredRef.current?.({
          kind: 'bonk',
          actorName: target.name,
          targetCrosspetId: target.appearance.crosspetId,
          message: `其他员工都在真实干活，改为老板亲自敲打 ${target.name}！`,
        });
        return;
      }

      clearAnticOnLiveBind(actors, sup.key);
      const baseTx = Math.round(target.tx);
      const baseTy = Math.round(target.ty);
      const adjOffsets = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 },
      ];
      let dest: { tx: number; ty: number } | null = null;
      for (const off of adjOffsets) {
        const cx = baseTx + off.dx;
        const cy = baseTy + off.dy;
        if (isTileWalkable(cx, cy, BLOCKED_SET)) {
          const p = findPath({ tx: sup.tx, ty: sup.ty }, { tx: cx, ty: cy }, BLOCKED_SET);
          if (p.length > 0 || (Math.round(sup.tx) === cx && Math.round(sup.ty) === cy)) {
            dest = { tx: cx, ty: cy };
            sup.targetTx = cx;
            sup.targetTy = cy;
            sup.path = p;
            break;
          }
        }
      }
      if (!dest) {
        const near = findNearestWalkable(baseTx + 1, baseTy, BLOCKED_SET);
        if (near) {
          sup.targetTx = near.tx;
          sup.targetTy = near.ty;
          sup.path = findPath({ tx: sup.tx, ty: sup.ty }, near, BLOCKED_SET);
        }
      }

      const whipBubble = supChoice.heartTip
        ? `💗 ${sup.name} 反向督工：${target.name} 快写代码！`
        : `⚡ ${sup.name} 监工鞭策中：${target.name} 快干活！`;
      const targetBubble = supChoice.heartTip
        ? `💦 呜呜！被 ${sup.name} 拿小皮鞭反超督工了…`
        : `💦 呜哇！被 ${sup.name} 按在电脑前赶工！`;

      sup.antic = {
        phase: 'supervising',
        startedAt: now,
        expiresAt: now + 8200,
        bubbleText: whipBubble,
        partnerKey: target.key,
        heartTip: supChoice.heartTip,
      };
      target.antic = {
        phase: 'whipped',
        startedAt: now,
        expiresAt: now + 8200,
        bubbleText: targetBubble,
        partnerKey: sup.key,
        heartTip: supChoice.heartTip,
      };
      sup.nextSlackAt = now + 20000;
      target.nextSlackAt = now + 20000;
      studioAudio.playTone('whip');
      onAnticTriggeredRef.current?.({
        kind: 'whip',
        actorName: target.name,
        partnerName: sup.name,
        targetCrosspetId: target.appearance.crosspetId,
        supervisorCrosspetId: sup.appearance.crosspetId,
        message: supChoice.heartTip
          ? `💗 名场面触发！${sup.name} 小跑赶来反鞭策 ${target.name}！`
          : `💘 名场面触发！${sup.name} 小跑赶来现场鞭策 ${target.name}！`,
      });
    }
  }, [anticCommand?.seq]);

  // Main render & local movement loop (100% local, zero model tokens)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;

    const resize = () => {
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        snapshotRef.current.settings.lowPerformanceMode ? 1 : 2,
      );
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      weatherRef.current = createWeatherParticles(38, rect.width, rect.height);
      if (!hasFittedInitialRef.current) {
        hasFittedInitialRef.current = true;
        cameraRef.current = fitCameraToViewport(
          rect.width,
          rect.height,
          snapshotRef.current.isDemo,
        );
      }
    };
    resizeFnRef.current = resize;

    resize();
    window.addEventListener('resize', resize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
    ro?.observe(canvas);

    const tick = (nowMs: number) => {
      rafId = requestAnimationFrame(tick);
      const snap = snapshotRef.current;
      const targetFps = document.hidden ? 5 : snap.settings.lowPerformanceMode ? 24 : 60;
      const minInterval = 1000 / targetFps;
      if (nowMs - lastDraw < minInterval) return;
      const dt = Math.min(0.08, (nowMs - lastDraw) / 1000 || 0.016);
      lastDraw = nowMs;

      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      const atmo = getAtmosphereOverlay(snap.settings.dayNightMode);

      // Sky gradient background
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      grad.addColorStop(0, atmo.skyTop);
      grad.addColorStop(1, atmo.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);

      // Update local actor movement, autonomous slacking & timed antic expiry (100% local, zero tokens)
      const clockNow = Date.now();
      const loungeSeats = SEAT_ANCHORS.filter((s) => s.roomId === 'lounge');
      let activeSlackerCount = 0;
      for (const a of actorsRef.current.values()) {
        if (a.wantLounge && a.antic.phase === 'slacking') {
          activeSlackerCount += 1;
        }
      }

      for (const actor of actorsRef.current.values()) {
        if (!actor.wantLounge && actor.antic.phase !== 'none') {
          clearAnticOnLiveBind(actorsRef.current, actor.key);
        } else if (actor.antic.phase !== 'none' && clockNow > actor.antic.expiresAt) {
          clearAnticOnLiveBind(actorsRef.current, actor.key);
          actor.nextSlackAt = clockNow + 14000 + Math.random() * 14000;
        }

        // Autonomous lounge slacking (strictly idle actors, max 3 concurrent slackers)
        if (
          actor.wantLounge &&
          actor.antic.phase === 'none' &&
          actor.path.length === 0 &&
          !snap.settings.reducedMotion &&
          clockNow > actor.nextSlackAt
        ) {
          if (activeSlackerCount < 3) {
            actor.antic = pickRandomSlacking(clockNow, actor.appearance.crosspetId);
            activeSlackerCount += 1;
            actor.nextSlackAt = actor.antic.expiresAt + 12000 + Math.random() * 12000;
          } else {
            actor.nextSlackAt = clockNow + 6000 + Math.random() * 6000;
          }
        }

        if (
          actor.wantLounge &&
          actor.antic.phase === 'none' &&
          actor.path.length === 0 &&
          !snap.settings.reducedMotion &&
          clockNow > actor.nextWanderAt
        ) {
          actor.nextWanderAt = clockNow + 6500 + Math.random() * 6500;
          const freeCandidates = loungeSeats.filter((seat) => {
            for (const other of actorsRef.current.values()) {
              if (other.key === actor.key) continue;
              const dist =
                Math.abs(other.targetTx - seat.tx) + Math.abs(other.targetTy - seat.ty);
              if (dist <= 1) return false;
            }
            return true;
          });
          if (freeCandidates.length > 0) {
            const pick = freeCandidates[Math.floor(Math.random() * freeCandidates.length)];
            const nextPath = findPath(
              { tx: actor.tx, ty: actor.ty },
              { tx: pick.tx, ty: pick.ty },
              BLOCKED_SET,
            );
            if (nextPath.length > 0) {
              actor.seatId = pick.id;
              actor.targetTx = pick.tx;
              actor.targetTy = pick.ty;
              actor.path = nextPath;
            }
          }
        }

        if (actor.path.length > 0) {
          const next = actor.path[0];
          const dx = next.tx - actor.tx;
          const dy = next.ty - actor.ty;
          const dist = Math.hypot(dx, dy);
          const speed = snap.settings.reducedMotion
            ? 16
            : actor.antic.phase === 'supervising'
              ? 4.8
              : 3.2;
          if (dist <= speed * dt) {
            actor.tx = next.tx;
            actor.ty = next.ty;
            actor.path.shift();
          } else {
            actor.tx += (dx / dist) * speed * dt;
            actor.ty += (dy / dist) * speed * dt;
          }
        } else if (!actor.wantLounge) {
          // Gently orient seated workers toward their workstation monitor
          actor.facingLeft = false;
        } else if (actor.antic.phase === 'supervising' && actor.antic.partnerKey) {
          const partner = actorsRef.current.get(actor.antic.partnerKey);
          if (partner) {
            actor.facingLeft = partner.screenX < actor.screenX;
            partner.facingLeft = actor.screenX < partner.screenX;
          }
        }

        const scr = tileToScreen(actor.tx, actor.ty);
        if (actor.path.length > 0 && Math.abs(scr.x - actor.screenX) > 0.25) {
          actor.facingLeft = scr.x < actor.screenX;
        }
        actor.screenX = scr.x;
        actor.screenY = scr.y;
      }

      // Apply camera transform
      const cam = cameraRef.current;
      ctx.save();
      ctx.translate(viewW / 2 + cam.x, viewH / 2 + cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      const busyRooms = new Set<string>();
      for (const ag of snap.agents) {
        if (ag.isLive) busyRooms.add(ag.department);
      }

      const useIllustrated = snap.settings.backdropStyle !== 'procedural';
      const backdropImg = useIllustrated ? getStudioBackdropImage(snap.settings.officeTheme) : null;

      // Pass 1: Illustrated Nano Banana backdrop OR procedural wood floor/walls + active highlights + floor plaques
      if (backdropImg) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          backdropImg,
          BACKDROP_BOUNDS.x,
          BACKDROP_BOUNDS.y,
          BACKDROP_BOUNDS.width,
          BACKDROP_BOUNDS.height,
        );
        renderActiveRoomHighlights(ctx, busyRooms);
      } else {
        renderStudioFloor(
          ctx,
          snap.settings.officeTheme,
          snap.settings.dayNightMode,
          snap.settings.showDecorProps,
          busyRooms,
          nowMs,
        );
      }
      renderRoomLabels(ctx, busyRooms);

      // Pass 2: Depth-sorted glass partitions & furniture (procedural fallback only), actor bodies & patrolling pet
      type Renderable =
        | { kind: 'furn'; depth: number; item: (typeof FURNITURE)[number] }
        | { kind: 'glass'; depth: number; seg: (typeof GLASS_SEGMENTS)[number] }
        | { kind: 'actor'; depth: number; actor: ActorRuntime }
        | { kind: 'pet'; depth: number; petPos: { tx: number; ty: number } };

      const queue: Renderable[] = [];
      if (!backdropImg) {
        for (const f of FURNITURE) {
          queue.push({ kind: 'furn', depth: f.tx + f.ty + 1.0, item: f });
        }
        if (snap.settings.showDecorProps) {
          for (const seg of GLASS_SEGMENTS) {
            queue.push({ kind: 'glass', depth: seg.depth, seg });
          }
        }
      }
      const sortedActors: ActorRuntime[] = Array.from(actorsRef.current.values()).sort(
        (a, b) => a.tx + a.ty - (b.tx + b.ty),
      );
      for (const actor of sortedActors) {
        queue.push({ kind: 'actor', depth: actor.tx + actor.ty + 1.08, actor });
      }
      if (snap.settings.showPet && snap.settings.showDecorProps) {
        const petPos = getStudioPetPosition(nowMs, snap.settings.reducedMotion);
        queue.push({ kind: 'pet', depth: petPos.tx + petPos.ty + 1.04, petPos });
      }
      queue.sort((a, b) => a.depth - b.depth);

      const getActorAnticRender = (a: ActorRuntime): ActorLoungeRenderState | null => {
        if (!a.wantLounge || a.antic.phase === 'none') return null;
        let partnerPos: { x: number; y: number } | null = null;
        if (a.antic.phase === 'supervising' && a.antic.partnerKey && a.path.length === 0) {
          const target = actorsRef.current.get(a.antic.partnerKey);
          if (target) partnerPos = { x: target.screenX, y: target.screenY };
        } else if (a.antic.phase === 'whipped' && a.antic.partnerKey) {
          const sup = actorsRef.current.get(a.antic.partnerKey);
          if (sup && sup.path.length === 0) {
            partnerPos = { x: sup.screenX, y: sup.screenY };
          }
        }
        return resolveAnticRenderState(
          a.antic,
          clockNow,
          a.appearance.crosspetId ?? 'doubao',
          hoveredKeyRef.current === a.key,
          partnerPos,
        );
      };

      const sel = selectedRef.current;
      for (const node of queue) {
        if (node.kind === 'furn') {
          renderFurnitureItem(
            ctx,
            node.item,
            snap.settings.showDecorProps,
            busyRooms.has(node.item.roomId),
            nowMs,
          );
        } else if (node.kind === 'glass') {
          renderGlassTileSegment(ctx, node.seg);
        } else if (node.kind === 'pet') {
          renderStudioPet(ctx, node.petPos, nowMs, snap.settings.reducedMotion);
        } else {
          const a = node.actor;
          const isSel = Boolean(
            sel &&
              ((sel.agentId && sel.agentId === a.agentId) ||
                (sel.rosterId && sel.rosterId === a.rosterId)),
          );
          renderChibiCharacter(ctx, {
            x: a.screenX,
            y: a.screenY,
            name: a.name,
            appearance: a.appearance,
            avatarStyle: snap.settings.avatarStyle,
            facingLeft: a.facingLeft,
            isTopExecutive: a.rosterId === 'emp-gm',
            stepProgress: a.stepProgress,
            workState: a.workState,
            isLiveBound: a.isLiveBound,
            isSelected: isSel,
            isWalking: a.path.length > 0,
            nowMs,
            reducedMotion: snap.settings.reducedMotion,
            isDemo: a.isDemo,
            phaseOffsetMs: a.phaseOffsetMs,
            skipOverlay: true,
            loungeAntic: getActorAnticRender(a),
          });
        }
      }

      // Pass 3: Post-depth overlay — collaboration arcs, whip supervision scene, overhead badges & nameplates
      const actorByAgentId = new Map<string, ActorRuntime>();
      for (const a of sortedActors) {
        if (a.agentId) actorByAgentId.set(a.agentId, a);
      }
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(224, 122, 95, 0.7)';
      ctx.lineWidth = 2;
      for (const actor of sortedActors) {
        if (actor.isLiveBound && actor.parentId) {
          const parentActor = actorByAgentId.get(actor.parentId);
          if (parentActor) {
            ctx.beginPath();
            ctx.moveTo(parentActor.screenX, parentActor.screenY - 22);
            ctx.quadraticCurveTo(
              (parentActor.screenX + actor.screenX) / 2,
              Math.min(parentActor.screenY, actor.screenY) - 56,
              actor.screenX,
              actor.screenY - 22,
            );
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      for (const sup of sortedActors) {
        if (sup.wantLounge && sup.antic.phase === 'supervising' && sup.path.length === 0 && sup.antic.partnerKey) {
          const target = actorsRef.current.get(sup.antic.partnerKey);
          if (target && target.wantLounge && target.antic.phase === 'whipped') {
            renderWhipSupervisionEffect(
              ctx,
              sup.screenX,
              sup.screenY,
              target.screenX,
              target.screenY,
              clockNow - sup.antic.startedAt,
              Boolean(sup.antic.heartTip),
              snap.settings.reducedMotion,
            );
          }
        }
      }

      const placedLabels: Array<{ x: number; y: number }> = [];
      for (const a of sortedActors) {
        const isSel = Boolean(
          sel &&
            ((sel.agentId && sel.agentId === a.agentId) ||
              (sel.rosterId && sel.rosterId === a.rosterId)),
        );
        let labelOffsetY = 0;
        for (const prev of placedLabels) {
          if (
            Math.abs(a.screenX - prev.x) < 56 &&
            Math.abs(a.screenY + labelOffsetY - prev.y) < 17
          ) {
            labelOffsetY += 16;
          }
        }
        placedLabels.push({ x: a.screenX, y: a.screenY + labelOffsetY });

        renderCharacterOverlay(ctx, {
          x: a.screenX,
          y: a.screenY,
          name: a.name,
          appearance: a.appearance,
          avatarStyle: snap.settings.avatarStyle,
          facingLeft: a.facingLeft,
          isTopExecutive: a.rosterId === 'emp-gm',
          stepProgress: a.stepProgress,
          workState: a.workState,
          isLiveBound: a.isLiveBound,
          isSelected: isSel,
          isWalking: a.path.length > 0,
          nowMs,
          reducedMotion: snap.settings.reducedMotion,
          isDemo: a.isDemo,
          phaseOffsetMs: a.phaseOffsetMs,
          labelOffsetY,
          loungeAntic: getActorAnticRender(a),
        });
      }

      ctx.restore();

      // Day/Night ambient tint
      if (atmo.tintColor) {
        ctx.fillStyle = atmo.tintColor;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Weather & Confetti particles (skipped in low-performance mode)
      if (!snap.settings.lowPerformanceMode && !snap.settings.reducedMotion) {
        renderWeather(ctx, snap.settings.weather, weatherRef.current, viewW, viewH);
      }
      if (confettiRef.current.length > 0) {
        confettiRef.current = renderConfetti(ctx, confettiRef.current);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, []);

  const hitTestActorAtClientPos = (clientX: number, clientY: number): ActorRuntime | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    const worldX = (clientX - rect.left - rect.width / 2 - cam.x) / cam.zoom;
    const worldY = (clientY - rect.top - rect.height / 2 - cam.y) / cam.zoom;

    const frontToBack = Array.from(actorsRef.current.values()).sort(
      (a, b) => b.tx + b.ty - (a.tx + a.ty),
    );
    for (const actor of frontToBack) {
      if (
        worldX >= actor.screenX - 30 &&
        worldX <= actor.screenX + 30 &&
        worldY >= actor.screenY - 64 &&
        worldY <= actor.screenY + 34
      ) {
        return actor;
      }
    }
    return null;
  };

  // Pointer pan / cursor-centered zoom / reverse-depth bbox hit-testing
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
        cameraRef.current.x = dragRef.current.camX + dx;
        cameraRef.current.y = dragRef.current.camY + dy;
      }
      return;
    }

    const hovered = hitTestActorAtClientPos(e.clientX, e.clientY);
    hoveredKeyRef.current = hovered?.key ?? null;
    e.currentTarget.style.cursor = hovered ? 'pointer' : 'grab';
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.pointerId !== null && dragRef.current.pointerId !== e.pointerId) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    if (wasMoved) return;

    const hit = hitTestActorAtClientPos(e.clientX, e.clientY);

    if (hit && hit.wantLounge && hit.rosterId) {
      const now = Date.now();
      const wasSlacking = hit.antic.phase === 'slacking';
      const caughtKind = hit.antic.slackingKind;
      if (wasSlacking) {
        hit.antic = startCaughtAntic(now, hit.name, true);
        hit.path = [];
        hit.nextSlackAt = now + 16000;
        studioAudio.playTone('alert');
        onAnticTriggeredRef.current?.({
          kind: 'catch',
          actorName: hit.name,
          targetCrosspetId: hit.appearance.crosspetId,
          slackingKind: caughtKind,
          message: `🕵️ 抓包！发现 ${hit.name} 正在休息区摸鱼，选择要怎么处置 ta！`,
        });
      } else {
        studioAudio.playTone('click');
      }

      const idleCandidates = Array.from(actorsRef.current.values())
        .filter((a) => a.wantLounge && a.rosterId)
        .map((a) => ({
          key: a.key,
          name: a.name,
          crosspetId: a.appearance.crosspetId,
        }));
      const supPreview = selectWhipSupervisor(hit.key, hit.appearance.crosspetId, idleCandidates);

      onSelect(null);
      onIdleSelectRef.current?.({
        key: hit.key,
        rosterId: hit.rosterId,
        name: hit.name,
        crosspetId: hit.appearance.crosspetId,
        phase: hit.antic.phase,
        bubbleText: hit.antic.bubbleText,
        supervisorPreviewName: supPreview?.name ?? null,
        heartTip: Boolean(supPreview?.heartTip),
      });
    } else if (hit) {
      studioAudio.playTone('click');
      onIdleSelectRef.current?.(null);
      onSelect({ rosterId: hit.rosterId, agentId: hit.agentId });
    } else {
      onIdleSelectRef.current?.(null);
      onSelect(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    const prevZoom = cameraRef.current.zoom;
    const nextZoom = Math.max(0.26, Math.min(2.1, prevZoom * factor));
    if (canvas && nextZoom !== prevZoom) {
      const rect = canvas.getBoundingClientRect();
      const offsetX = e.clientX - rect.left - rect.width / 2;
      const offsetY = e.clientY - rect.top - rect.height / 2;
      const scale = nextZoom / prevZoom;
      cameraRef.current.x = offsetX - (offsetX - cameraRef.current.x) * scale;
      cameraRef.current.y = offsetY - (offsetY - cameraRef.current.y) * scale;
    }
    cameraRef.current.zoom = nextZoom;
  };

  return (
    <canvas
      ref={canvasRef}
      className="studio-canvas"
      style={{ touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current.active = false;
        dragRef.current.pointerId = null;
      }}
      onPointerLeave={() => {
        hoveredKeyRef.current = null;
      }}
      onWheel={handleWheel}
    />
  );
};
