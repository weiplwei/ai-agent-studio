import React, { useEffect, useRef } from 'react';
import type { AgentInstance, AgentWorkState, AvatarAppearance, CrossPetCharacterId, DepartmentId, RosterEmployee, SceneMode, StudioSnapshot } from '@studio/shared';
import {
  FURNITURE,
  ROOMS,
  SEAT_ANCHORS,
  WORLD_BOUNDS,
  buildBlockedSet,
  expandGlassPartitions,
  isTileWalkable,
  screenToTile,
  tileToScreen,
} from './iso-map.js';
import { findNearestWalkable, findPath, type GridStep } from './pathfinding.js';
import {
  renderActiveRoomHighlights,
  renderFurnitureItem,
  renderGlassTileSegment,
  renderRoomLabels,
  renderStudioFloor,
} from './room-renderer.js';
import {
  STUDIO_PETS,
  getDollhousePetsState,
  hitTestDollhousePets,
  pickPetHappyLine,
  renderStudioPetSprite,
  type PetId,
  type PetRenderInstance,
} from './pet-sprites.js';
import {
  getClubBackdropImage,
  getDollhouseBackdropImage,
  getStudioBackdropImage,
  BACKDROP_BOUNDS,
} from './studio-backdrop.js';
import {
  DOLLHOUSE_BOUNDS,
  getDollhouseFloorCamera,
  getDollhouseLampCenters,
  getDollhouseRoomById,
  getDollhouseRoomForDepartment,
  getDollhouseSlotPosition,
  hitTestDollhouseClubPortal,
  hitTestDollhouseRoom,
  planDollhouseIdleZones,
  renderDollhouseScene,
  splitIdleMainVsClub,
  type ClubAttendanceMode,
} from './dollhouse-scene.js';
import {
  computeClubActorMotion,
  createClubState,
  getClubActorPlacement,
  getClubRoomById,
  hitTestClubReturnPortal,
  hitTestClubRoom,
  renderClubForegroundEffects,
  renderRecreationClubScene,
  syncClubParticipants,
  tickClubMatches,
  triggerClubCheer,
  triggerClubRematch,
  type ClubRoomId,
} from './recreation-club.js';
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
  renderNightSkyDecor,
  renderWarmIndoorLamps,
  renderWeather,
  resolveTimePhase,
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
  dhRoomId: string | null;
  dhX: number;
  dhY: number;
  dhTargetX: number;
  dhTargetY: number;
  dhInitialized: boolean;
  dhLoungeSlot: number;
  dhNextWanderAt: number;
  manualHoldUntil: number;
  dhFloorLock: 'main' | 'club' | null;
  duelBadge: string | null;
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

export type ClubCommandKind = 'rematch' | 'cheer' | 'call_all' | 'send_home' | 'auto_flow';

export interface CameraCommand {
  seq: number;
  kind: 'reset' | 'zoom_in' | 'zoom_out' | 'floor';
  floor?: -1 | 0 | 1 | 2 | 3;
}

interface StudioCanvasProps {
  snapshot: StudioSnapshot;
  selected: SelectedEntity | null;
  onSelect: (sel: SelectedEntity | null) => void;
  resetCameraSeq: number;
  cameraCommand?: CameraCommand | null;
  activeFloor?: -1 | 0 | 1 | 2 | 3;
  onRequestFloor?: (floor: -1 | 0 | 1 | 2 | 3) => void;
  onZoomChange?: (zoomPct: number) => void;
  anticCommand?: { seq: number; kind: LoungeActionKind; targetKey?: string } | null;
  clubCommand?: { seq: number; kind: ClubCommandKind; targetKey?: string } | null;
  onIdleSelect?: (info: IdleActorSelection | null) => void;
  onAnticTriggered?: (event: AnticTriggerEvent) => void;
  onClubEvent?: (message: string) => void;
  onClubAttendanceChange?: (mode: ClubAttendanceMode) => void;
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
  sceneMode: SceneMode = 'isometric',
): { x: number; y: number; zoom: number } {
  if (sceneMode === 'dollhouse') {
    return getDollhouseFloorCamera(0, viewW, viewH, isDemo);
  }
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
  cameraCommand,
  activeFloor = 0,
  onRequestFloor,
  onZoomChange,
  anticCommand,
  clubCommand,
  onIdleSelect,
  onAnticTriggered,
  onClubEvent,
  onClubAttendanceChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const selectedRef = useRef(selected);
  const activeFloorRef = useRef<-1 | 0 | 1 | 2 | 3>(activeFloor);
  const onRequestFloorRef = useRef(onRequestFloor);
  const onIdleSelectRef = useRef(onIdleSelect);
  const onAnticTriggeredRef = useRef(onAnticTriggered);
  const onClubEventRef = useRef(onClubEvent);
  const onClubAttendanceChangeRef = useRef(onClubAttendanceChange);
  const onZoomChangeRef = useRef(onZoomChange);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const clubStateRef = useRef(createClubState());
  const clubAttendanceModeRef = useRef<ClubAttendanceMode>('auto');
  const manualClubOverridesRef = useRef<Map<string, ClubRoomId>>(new Map());
  const clubShuffleOffsetRef = useRef(0);
  const visibleFloorKeysRef = useRef<Set<string> | null>(null);
  const petInteractRef = useRef<Map<PetId, { pettedUntil: number; bubble: string }>>(new Map());
  const latestPetsRef = useRef<PetRenderInstance[]>([]);
  const portalHoverRef = useRef<'to_club' | 'to_main' | null>(null);
  const hoveredKeyRef = useRef<string | null>(null);
  const cameraRef = useRef({ x: -120, y: -330, zoom: 0.78 });
  const prevSceneModeRef = useRef<SceneMode>(snapshot.settings.sceneMode ?? 'isometric');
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
  const grabRef = useRef<{
    active: boolean;
    isDragging: boolean;
    pointerId: number | null;
    actorKey: string | null;
    startX: number;
    startY: number;
    lastX: number;
    lastVxSign: number;
    lastTime: number;
    worldX: number;
    worldY: number;
    swingRad: number;
    shakeEnergy: number;
    dizzy: boolean;
    hoverRoomId: string | null;
    hoverTile: { tx: number; ty: number } | null;
  }>({
    active: false,
    isDragging: false,
    pointerId: null,
    actorKey: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastVxSign: 0,
    lastTime: 0,
    worldX: 0,
    worldY: 0,
    swingRad: 0,
    shakeEnergy: 0,
    dizzy: false,
    hoverRoomId: null,
    hoverTile: null,
  });
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const weatherRef = useRef<WeatherParticle[]>([]);
  const prevCelebrationRef = useRef<number>(snapshot.celebrationTrigger);

  snapshotRef.current = snapshot;
  selectedRef.current = selected;
  activeFloorRef.current = activeFloor;
  onRequestFloorRef.current = onRequestFloor;
  onIdleSelectRef.current = onIdleSelect;
  onAnticTriggeredRef.current = onAnticTriggered;
  onClubEventRef.current = onClubEvent;
  onClubAttendanceChangeRef.current = onClubAttendanceChange;
  onZoomChangeRef.current = onZoomChange;

  const reportZoom = (z: number) => {
    onZoomChangeRef.current?.(Math.round(z * 100));
  };

  // Auto-fit camera on explicit reset or scene mode switch
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.clientWidth < 10 || canvas.clientHeight < 10) return;
    const mode = snapshotRef.current.settings.sceneMode ?? 'isometric';
    prevSceneModeRef.current = mode;
    const nextCam = fitCameraToViewport(
      canvas.clientWidth,
      canvas.clientHeight,
      snapshotRef.current.isDemo,
      mode,
    );
    cameraRef.current = nextCam;
    reportZoom(nextCam.zoom);
  }, [resetCameraSeq, snapshot.settings.sceneMode]);

  // Execute external zoom or floor jump commands
  useEffect(() => {
    if (!cameraCommand || cameraCommand.seq <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas || canvas.clientWidth < 10 || canvas.clientHeight < 10) return;
    const mode = snapshotRef.current.settings.sceneMode ?? 'isometric';
    if (cameraCommand.kind === 'reset') {
      cameraRef.current = fitCameraToViewport(
        canvas.clientWidth,
        canvas.clientHeight,
        snapshotRef.current.isDemo,
        mode,
      );
      reportZoom(cameraRef.current.zoom);
    } else if (cameraCommand.kind === 'floor') {
      cameraRef.current = getDollhouseFloorCamera(
        cameraCommand.floor ?? 0,
        canvas.clientWidth,
        canvas.clientHeight,
        snapshotRef.current.isDemo,
      );
      reportZoom(cameraRef.current.zoom);
    } else {
      const factor = cameraCommand.kind === 'zoom_in' ? 1.15 : 0.87;
      const nextZoom = Math.max(0.26, Math.min(2.1, cameraRef.current.zoom * factor));
      const scale = nextZoom / cameraRef.current.zoom;
      cameraRef.current.x *= scale;
      cameraRef.current.y *= scale;
      cameraRef.current.zoom = nextZoom;
      reportZoom(nextZoom);
    }
  }, [cameraCommand?.seq]);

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
          dhRoomId: null,
          dhX: 0,
          dhY: 0,
          dhTargetX: 0,
          dhTargetY: 0,
          dhInitialized: false,
          dhLoungeSlot: idx % 10,
          dhNextWanderAt: Date.now() + 4500 + idx * 950,
          manualHoldUntil: 0,
          dhFloorLock: null,
          duelBadge: null,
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
          existing.manualHoldUntil = 0;
          existing.dhRoomId = null;
          existing.dhFloorLock = null;
          manualClubOverridesRef.current.delete(key);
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
          dhRoomId: null,
          dhX: 0,
          dhY: 0,
          dhTargetX: 0,
          dhTargetY: 0,
          dhInitialized: false,
          dhLoungeSlot: (idx + 7) % 10,
          dhNextWanderAt: Date.now() + 999999,
          manualHoldUntil: 0,
          dhFloorLock: null,
          duelBadge: null,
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

  // Execute B1 Recreation Club boss interactions (rematch shuffle or cheer boost)
  useEffect(() => {
    if (!clubCommand || clubCommand.seq <= 0) return;
    const now = Date.now();
    const actors = actorsRef.current;
    const participants = Array.from(actors.values()).map((a) => ({
      key: a.key,
      name: a.name,
      wantLounge: a.wantLounge,
    }));
    const nameByKey = new Map<string, string>();
    for (const p of participants) nameByKey.set(p.key, p.name);

    if (clubCommand.kind === 'call_all') {
      clubAttendanceModeRef.current = 'all';
      onClubAttendanceChangeRef.current?.('all');
      for (const a of actors.values()) {
        if (a.dhFloorLock === 'main') {
          a.dhFloorLock = null;
          a.manualHoldUntil = 0;
        }
      }
      const splitAll = splitIdleMainVsClub(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: now < a.manualHoldUntil ? a.dhFloorLock : null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        'all',
      );
      const clubParticipants = participants.filter((p) => splitAll.clubKeys.has(p.key));
      clubStateRef.current.lastParticipantSig = '';
      syncClubParticipants(clubStateRef.current, clubParticipants, manualClubOverridesRef.current, now);
      studioAudio.playTone('success');
      const liveBusyCount = Array.from(actors.values()).filter((a) => !a.wantLounge).length;
      const msg =
        clubParticipants.length === 0
          ? '⚡ 全员都在真实工作中，暂无空闲员工可去 B1 团建！'
          : liveBusyCount > 0
            ? `🎉 已呼叫 ${clubParticipants.length} 位空闲员工齐聚 B1 团建！（楼上 ${liveBusyCount} 人继续工作中）`
            : `🎉 全员 ${clubParticipants.length} 位空闲员工已集结 B1 潮玩会所！`;
      onClubEventRef.current?.(msg);
    } else if (clubCommand.kind === 'send_home') {
      clubAttendanceModeRef.current = 'empty';
      onClubAttendanceChangeRef.current?.('empty');
      manualClubOverridesRef.current.clear();
      for (const a of actors.values()) {
        if (a.dhFloorLock === 'club') {
          a.dhFloorLock = null;
          a.manualHoldUntil = 0;
        }
      }
      clubStateRef.current.lastParticipantSig = '';
      syncClubParticipants(clubStateRef.current, [], manualClubOverridesRef.current, now);
      studioAudio.playTone('grab');
      onClubEventRef.current?.('🏛️ 已通知全员回主楼待命，B1 会所暂时清空～');
    } else if (clubCommand.kind === 'auto_flow') {
      clubAttendanceModeRef.current = 'auto';
      onClubAttendanceChangeRef.current?.('auto');
      for (const a of actors.values()) {
        if (a.dhFloorLock === 'club' || a.dhFloorLock === 'main') {
          a.dhFloorLock = null;
          a.manualHoldUntil = 0;
        }
      }
      const splitAuto = splitIdleMainVsClub(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        'auto',
      );
      const clubParticipants = participants.filter((p) => splitAuto.clubKeys.has(p.key));
      clubStateRef.current.lastParticipantSig = '';
      syncClubParticipants(clubStateRef.current, clubParticipants, manualClubOverridesRef.current, now);
      studioAudio.playTone('grab');
      onClubEventRef.current?.('🔄 已恢复自然轮换：空闲员工会自由进出主楼与 B1！');
    } else if (clubCommand.kind === 'rematch') {
      if (clubAttendanceModeRef.current === 'empty') {
        clubAttendanceModeRef.current = 'auto';
        onClubAttendanceChangeRef.current?.('auto');
      }
      clubShuffleOffsetRef.current += 1;
      for (const a of actors.values()) {
        if (a.dhFloorLock === 'club') {
          a.dhFloorLock = null;
          a.manualHoldUntil = 0;
        }
      }
      const splitAfter = splitIdleMainVsClub(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: now < a.manualHoldUntil ? a.dhFloorLock : null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        clubAttendanceModeRef.current,
      );
      const clubParticipants = participants.filter((p) => splitAfter.clubKeys.has(p.key));
      const res = triggerClubRematch(
        clubStateRef.current,
        clubParticipants,
        manualClubOverridesRef.current,
        now,
      );
      studioAudio.playTone('grab');
      onClubEventRef.current?.(res.message);
    } else if (clubCommand.kind === 'cheer') {
      const splitCurr = splitIdleMainVsClub(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: now < a.manualHoldUntil ? a.dhFloorLock : null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        clubAttendanceModeRef.current,
      );
      const clubParticipants = participants.filter((p) => splitCurr.clubKeys.has(p.key));
      syncClubParticipants(clubStateRef.current, clubParticipants, manualClubOverridesRef.current, now);
      const res = triggerClubCheer(clubStateRef.current, clubCommand.targetKey, nameByKey, now);
      studioAudio.playTone(res.winnerKey ? 'success' : 'grab');
      onClubEventRef.current?.(res.message);
    }
  }, [clubCommand?.seq]);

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
          snapshotRef.current.settings.sceneMode ?? 'isometric',
        );
        reportZoom(cameraRef.current.zoom);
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

      const sceneMode: SceneMode = snap.settings.sceneMode ?? 'isometric';
      const isDollhouse = sceneMode === 'dollhouse';
      const isClubFloor = isDollhouse && activeFloorRef.current === -1;
      const timePhase = resolveTimePhase(snap.settings.dayNightMode);
      const dollhouseBackdrop = isDollhouse && !isClubFloor ? getDollhouseBackdropImage(atmo.isNight) : null;
      const clubBackdrop = isClubFloor ? getClubBackdropImage(atmo.isNight) : null;

      // Sky gradient + twinkling starry night sky
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      if (isClubFloor) {
        if (clubBackdrop) {
          if (atmo.isNight) {
            grad.addColorStop(0, '#2D2B38');
            grad.addColorStop(1, '#443846');
          } else {
            grad.addColorStop(0, '#5B493B');
            grad.addColorStop(1, '#65544C');
          }
        } else if (atmo.isNight) {
          grad.addColorStop(0, '#1B1938');
          grad.addColorStop(1, '#372E5C');
        } else {
          grad.addColorStop(0, '#F5E4CF');
          grad.addColorStop(1, '#E8CBB8');
        }
      } else if (isDollhouse && dollhouseBackdrop) {
        if (atmo.isNight) {
          grad.addColorStop(0, '#1B1F42');
          grad.addColorStop(0.55, '#42427A');
          grad.addColorStop(1, '#7876A8');
        } else {
          grad.addColorStop(0, '#98CFEE');
          grad.addColorStop(0.55, '#DDE4EA');
          grad.addColorStop(1, '#F2D1D8');
        }
      } else {
        grad.addColorStop(0, atmo.skyTop);
        grad.addColorStop(1, atmo.skyBottom);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
      if (atmo.isNight) {
        renderNightSkyDecor(ctx, viewW, viewH, nowMs, snap.settings.reducedMotion);
      }

      // Decay grab swing angle & shake energy smoothly each frame
      const gState = grabRef.current;
      if (gState.active && gState.isDragging) {
        gState.swingRad *= 0.88;
        gState.shakeEnergy = Math.max(0, gState.shakeEnergy - dt * 5);
      }

      // Update local actor movement, autonomous slacking & timed antic expiry (100% local, zero tokens)
      const clockNow = Date.now();
      const loungeSeats = SEAT_ANCHORS.filter((s) => s.roomId === 'lounge');
      let activeSlackerCount = 0;
      let activeLiveCount = 0;
      for (const a of actorsRef.current.values()) {
        if (!a.wantLounge) activeLiveCount += 1;
        if (a.wantLounge && a.antic.phase === 'slacking') {
          activeSlackerCount += 1;
        }
      }
      const slackingCap = isClubFloor ? 0 : isDollhouse && activeLiveCount > 0 ? 1 : isDollhouse ? 2 : 3;

      for (const actor of actorsRef.current.values()) {
        if (!actor.wantLounge && actor.antic.phase !== 'none') {
          clearAnticOnLiveBind(actorsRef.current, actor.key);
        } else if (actor.antic.phase !== 'none' && clockNow > actor.antic.expiresAt) {
          clearAnticOnLiveBind(actorsRef.current, actor.key);
          actor.nextSlackAt = clockNow + 14000 + Math.random() * 14000;
        }

        const isBeingGrabbed = gState.active && gState.isDragging && gState.actorKey === actor.key;

        // Autonomous lounge slacking (strictly idle actors; toned down in Dollhouse when live work is running)
        if (
          !isBeingGrabbed &&
          actor.wantLounge &&
          actor.antic.phase === 'none' &&
          actor.path.length === 0 &&
          !snap.settings.reducedMotion &&
          clockNow > actor.nextSlackAt
        ) {
          if (activeSlackerCount < slackingCap) {
            actor.antic = pickRandomSlacking(clockNow, actor.appearance.crosspetId);
            activeSlackerCount += 1;
            actor.nextSlackAt = actor.antic.expiresAt + 14000 + Math.random() * 14000;
          } else {
            actor.nextSlackAt = clockNow + 6000 + Math.random() * 6000;
          }
        }

        if (
          isDollhouse &&
          !isBeingGrabbed &&
          actor.wantLounge &&
          actor.dhRoomId === 'dh-lounge' &&
          actor.antic.phase === 'none' &&
          !snap.settings.reducedMotion &&
          clockNow > actor.manualHoldUntil &&
          clockNow > actor.dhNextWanderAt
        ) {
          actor.dhNextWanderAt = clockNow + 7000 + Math.random() * 6000;
          const usedLoungeSlots = new Set<number>();
          for (const other of actorsRef.current.values()) {
            if (other.key !== actor.key && other.dhRoomId === 'dh-lounge') {
              usedLoungeSlots.add(((other.dhLoungeSlot % 10) + 10) % 10);
            }
          }
          const freeSlots: number[] = [];
          for (let s = 0; s < 10; s += 1) {
            if (!usedLoungeSlots.has(s) && s !== actor.dhLoungeSlot) {
              freeSlots.push(s);
            }
          }
          if (freeSlots.length > 0) {
            actor.dhLoungeSlot = freeSlots[Math.floor(Math.random() * freeSlots.length)];
          }
        }

        if (
          !isDollhouse &&
          !isBeingGrabbed &&
          actor.wantLounge &&
          actor.antic.phase === 'none' &&
          actor.path.length === 0 &&
          !snap.settings.reducedMotion &&
          clockNow > actor.manualHoldUntil &&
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

        if (!isBeingGrabbed && actor.path.length > 0) {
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
          actor.facingLeft = false;
        } else if (actor.antic.phase === 'supervising' && actor.antic.partnerKey) {
          const partner = actorsRef.current.get(actor.antic.partnerKey);
          if (partner) {
            const ax = isDollhouse ? actor.dhX : actor.screenX;
            const px = isDollhouse ? partner.dhX : partner.screenX;
            actor.facingLeft = px < ax;
            partner.facingLeft = ax < px;
          }
        }

        const scr = tileToScreen(actor.tx, actor.ty);
        if (!isDollhouse && actor.path.length > 0 && Math.abs(scr.x - actor.screenX) > 0.25) {
          actor.facingLeft = scr.x < actor.screenX;
        }
        actor.screenX = scr.x;
        actor.screenY = scr.y;
      }

      // Compute strict Zero-Cloning Main Building vs B1 Club split & smooth positioning
      const allActors = Array.from(actorsRef.current.values());
      const floorRotation =
        (snap.settings.reducedMotion ? 0 : Math.floor(clockNow / 40000)) + clubShuffleOffsetRef.current;
      const floorSplit = isDollhouse
        ? splitIdleMainVsClub(
            allActors.map((a) => ({
              key: a.key,
              department: a.department,
              isLive: !a.wantLounge,
              manualFloor: clockNow < a.manualHoldUntil ? a.dhFloorLock : null,
            })),
            floorRotation,
            clubAttendanceModeRef.current,
          )
        : null;
      visibleFloorKeysRef.current = floorSplit
        ? isClubFloor
          ? floorSplit.clubKeys
          : floorSplit.mainKeys
        : null;

      if (isClubFloor && floorSplit) {
        const clubInputs = allActors
          .filter((a) => floorSplit.clubKeys.has(a.key))
          .map((a) => ({
            key: a.key,
            name: a.name,
            wantLounge: a.wantLounge,
          }));
        syncClubParticipants(clubStateRef.current, clubInputs, manualClubOverridesRef.current, clockNow);
        if (!snap.settings.reducedMotion) {
          tickClubMatches(clubStateRef.current, clockNow);
        }
        for (const actor of allActors) {
          const isBeingGrabbed = gState.active && gState.isDragging && gState.actorKey === actor.key;
          if (!floorSplit.clubKeys.has(actor.key) || !actor.wantLounge) {
            actor.duelBadge = null;
            continue;
          }
          const place = getClubActorPlacement(clubStateRef.current, actor.key);
          if (!place) continue;
          actor.duelBadge = place.duelBadge;
          actor.dhTargetX = place.x;
          actor.dhTargetY = place.y;
          if (!actor.dhInitialized) {
            actor.dhX = place.x;
            actor.dhY = place.y;
            actor.dhInitialized = true;
            actor.facingLeft = place.facingLeft;
          } else if (!isBeingGrabbed) {
            const dx = place.x - actor.dhX;
            const dy = place.y - actor.dhY;
            if (Math.hypot(dx, dy) > 1.2) {
              const lerp = snap.settings.reducedMotion ? 1 : Math.min(1, dt * 7);
              actor.facingLeft = dx < 0;
              actor.dhX += dx * lerp;
              actor.dhY += dy * lerp;
            } else {
              actor.dhX = place.x;
              actor.dhY = place.y;
              actor.facingLeft = place.facingLeft;
            }
          }
        }
      } else {
        const mainActors = floorSplit
          ? allActors.filter((a) => floorSplit.mainKeys.has(a.key))
          : allActors;
        const rotationTick = snap.settings.reducedMotion ? 0 : Math.floor(clockNow / 32000);
        const zonePlan = planDollhouseIdleZones(
          mainActors.map((a) => ({
            key: a.key,
            department: a.department,
            isLive: !a.wantLounge,
            manualZoneId: clockNow < a.manualHoldUntil ? a.dhRoomId : null,
          })),
          rotationTick,
        );
        const dhRoomBuckets = new Map<string, ActorRuntime[]>();
        for (const actor of mainActors) {
          actor.duelBadge = null;
          let roomId = zonePlan.get(actor.key) ?? 'dh-lounge';
          if (actor.wantLounge && actor.antic.phase === 'supervising' && actor.antic.partnerKey) {
            roomId = zonePlan.get(actor.antic.partnerKey) ?? roomId;
          }
          actor.dhRoomId = roomId;
          const list = dhRoomBuckets.get(roomId) ?? [];
          list.push(actor);
          dhRoomBuckets.set(roomId, list);
        }
        for (const [roomId, list] of dhRoomBuckets.entries()) {
          list.sort((a, b) => Number(a.wantLounge) - Number(b.wantLounge) || a.key.localeCompare(b.key));
          list.forEach((actor, idx) => {
            const isBeingGrabbed = gState.active && gState.isDragging && gState.actorKey === actor.key;
            const isPartnerPair =
              (actor.antic.phase === 'supervising' || actor.antic.phase === 'whipped') &&
              actor.antic.partnerKey;
            const slotMode = actor.isLiveBound ? 'live' : 'standby';
            const slot = getDollhouseSlotPosition(roomId, idx, list.length, slotMode);
            let targetX = slot.x;
            const targetY = slot.y;
            if (isPartnerPair) {
              const partner = actorsRef.current.get(actor.antic.partnerKey!);
              if (partner && actor.antic.phase === 'supervising') {
                targetX = partner.dhTargetX - 46;
              }
            }
            actor.dhTargetX = targetX;
            actor.dhTargetY = targetY;
            if (!actor.dhInitialized) {
              actor.dhX = targetX;
              actor.dhY = targetY;
              actor.dhInitialized = true;
            } else if (!isBeingGrabbed) {
              const dx = targetX - actor.dhX;
              const dy = targetY - actor.dhY;
              if (Math.hypot(dx, dy) > 1.2) {
                const lerp = snap.settings.reducedMotion ? 1 : Math.min(1, dt * 6);
                if (isDollhouse && Math.abs(dx) > 1.5) {
                  actor.facingLeft = dx < 0;
                }
                actor.dhX += dx * lerp;
                actor.dhY += dy * lerp;
              } else {
                actor.dhX = targetX;
                actor.dhY = targetY;
              }
            }
          });
        }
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
      const backdropImg =
        !isDollhouse && useIllustrated ? getStudioBackdropImage(snap.settings.officeTheme) : null;

      // Pass 1: B1 Club OR Dollhouse OR Isometric backdrop + warm interior lamp glow (BEFORE characters!)
      if (isClubFloor) {
        renderRecreationClubScene(
          ctx,
          clubStateRef.current,
          atmo.isNight,
          nowMs,
          snap.settings.reducedMotion,
          clubBackdrop,
          activeLiveCount,
          portalHoverRef.current === 'to_main',
        );
        if (gState.active && gState.isDragging && gState.hoverRoomId) {
          const dropClub = getClubRoomById(gState.hoverRoomId);
          if (dropClub) {
            ctx.save();
            ctx.strokeStyle = '#E07A5F';
            ctx.lineWidth = 4;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.roundRect(dropClub.x + 4, dropClub.y + 4, dropClub.w - 8, dropClub.h - 8, 12);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (isDollhouse) {
        renderDollhouseScene(
          ctx,
          timePhase,
          busyRooms,
          nowMs,
          snap.settings.reducedMotion,
          dollhouseBackdrop,
          floorSplit?.clubKeys.size ?? 0,
          portalHoverRef.current === 'to_club',
        );
        if (!dollhouseBackdrop) {
          renderWarmIndoorLamps(
            ctx,
            getDollhouseLampCenters(),
            atmo.isNight,
            timePhase === 'sunset',
          );
        }
        if (gState.active && gState.isDragging && gState.hoverRoomId) {
          const dropRoom = getDollhouseRoomById(gState.hoverRoomId);
          if (dropRoom) {
            ctx.save();
            ctx.strokeStyle = '#E07A5F';
            ctx.lineWidth = 3.5;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.roundRect(dropRoom.x + 3, dropRoom.y + 3, dropRoom.w - 6, dropRoom.h - 6, 8);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else {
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
        renderWarmIndoorLamps(
          ctx,
          ROOMS.map((r) => ({ ...tileToScreen(r.x + r.w / 2, r.y + r.h / 2), radius: 138 })),
          atmo.isNight,
          timePhase === 'sunset',
        );
        renderRoomLabels(ctx, busyRooms);
        if (gState.active && gState.isDragging && gState.hoverTile) {
          const land = tileToScreen(gState.hoverTile.tx, gState.hoverTile.ty);
          ctx.save();
          ctx.strokeStyle = '#E07A5F';
          ctx.fillStyle = 'rgba(224, 122, 95, 0.22)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(land.x, land.y + 6, 20, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      const getActorDrawPos = (a: ActorRuntime): { x: number; y: number } => {
        if (gState.active && gState.isDragging && gState.actorKey === a.key) {
          return { x: gState.worldX, y: gState.worldY };
        }
        return isDollhouse ? { x: a.dhX, y: a.dhY } : { x: a.screenX, y: a.screenY };
      };

      const isSupervisorArrived = (sup: ActorRuntime): boolean => {
        if (isDollhouse) {
          return Math.hypot(sup.dhX - sup.dhTargetX, sup.dhY - sup.dhTargetY) < 16;
        }
        return sup.path.length === 0;
      };

      // Pass 2: Depth-sorted scene props (if procedural isometric), 4 HD studio pets & actor bodies
      type Renderable =
        | { kind: 'furn'; depth: number; item: (typeof FURNITURE)[number] }
        | { kind: 'glass'; depth: number; seg: (typeof GLASS_SEGMENTS)[number] }
        | { kind: 'actor'; depth: number; actor: ActorRuntime }
        | { kind: 'studio_pet'; depth: number; pet: PetRenderInstance };

      const queue: Renderable[] = [];
      if (!isDollhouse && !backdropImg) {
        for (const f of FURNITURE) {
          queue.push({ kind: 'furn', depth: f.tx + f.ty + 1.0, item: f });
        }
        if (snap.settings.showDecorProps) {
          for (const seg of GLASS_SEGMENTS) {
            queue.push({ kind: 'glass', depth: seg.depth, seg });
          }
        }
      }

      const sortedActors: ActorRuntime[] = Array.from(actorsRef.current.values())
        .filter((a) => {
          if (!isDollhouse || !floorSplit) return true;
          return isClubFloor ? floorSplit.clubKeys.has(a.key) : floorSplit.mainKeys.has(a.key);
        })
        .sort((a, b) => {
          const aGrab = gState.active && gState.isDragging && gState.actorKey === a.key ? 1 : 0;
          const bGrab = gState.active && gState.isDragging && gState.actorKey === b.key ? 1 : 0;
          if (aGrab !== bGrab) return aGrab - bGrab;
          if (isDollhouse) return a.dhY - b.dhY;
          return a.tx + a.ty - (b.tx + b.ty);
        });

      for (const actor of sortedActors) {
        const isDragged = gState.active && gState.isDragging && gState.actorKey === actor.key;
        const depth = isDragged
          ? 99999
          : isDollhouse
            ? actor.dhY + 1000
            : actor.tx + actor.ty + 1.08;
        queue.push({ kind: 'actor', depth, actor });
      }
      if (snap.settings.showPet && snap.settings.showDecorProps) {
        if (isDollhouse) {
          const dhPets = getDollhousePetsState(isClubFloor ? 'club' : 'main', nowMs, snap.settings.reducedMotion);
          latestPetsRef.current = dhPets;
          for (const pet of dhPets) {
            queue.push({ kind: 'studio_pet', depth: pet.y + 1000, pet });
          }
        } else {
          const isoPets: PetRenderInstance[] = STUDIO_PETS.map((def) => {
            const dx = snap.settings.reducedMotion ? 0 : Math.sin(nowMs * 0.0008 + def.isoTile.phase) * def.isoTile.patrolTx;
            const scr = tileToScreen(def.isoTile.tx + dx, def.isoTile.ty);
            const bob = snap.settings.reducedMotion ? 0 : Math.abs(Math.sin(nowMs * 0.0045 + def.isoTile.phase)) * -1.6;
            const vx = snap.settings.reducedMotion ? 1 : Math.cos(nowMs * 0.0008 + def.isoTile.phase);
            return {
              def,
              x: scr.x,
              y: scr.y,
              facingRight: vx >= 0,
              height: 30,
              bob,
            };
          });
          latestPetsRef.current = isoPets;
          isoPets.forEach((pet, i) => {
            const def = STUDIO_PETS[i];
            queue.push({ kind: 'studio_pet', depth: def.isoTile.tx + def.isoTile.ty + 1.04, pet });
          });
        }
      } else {
        latestPetsRef.current = [];
      }
      queue.sort((a, b) => a.depth - b.depth);

      const getActorAnticRender = (a: ActorRuntime): ActorLoungeRenderState | null => {
        if (!a.wantLounge || a.antic.phase === 'none') return null;
        let partnerPos: { x: number; y: number } | null = null;
        if (a.antic.phase === 'supervising' && a.antic.partnerKey && isSupervisorArrived(a)) {
          const target = actorsRef.current.get(a.antic.partnerKey);
          if (target) partnerPos = getActorDrawPos(target);
        } else if (a.antic.phase === 'whipped' && a.antic.partnerKey) {
          const sup = actorsRef.current.get(a.antic.partnerKey);
          if (sup && isSupervisorArrived(sup)) {
            partnerPos = getActorDrawPos(sup);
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

      const spriteH = isDollhouse ? 84 : 60;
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
        } else if (node.kind === 'studio_pet') {
          const pInfo = petInteractRef.current.get(node.pet.def.id);
          renderStudioPetSprite(
            ctx,
            node.pet,
            clockNow,
            snap.settings.reducedMotion,
            pInfo?.pettedUntil ?? 0,
            pInfo?.bubble ?? null,
          );
        } else {
          const a = node.actor;
          const pos = getActorDrawPos(a);
          const isDragged = gState.active && gState.isDragging && gState.actorKey === a.key;
          const isMoving = isDollhouse
            ? !isDragged && Math.hypot(a.dhX - a.dhTargetX, a.dhY - a.dhTargetY) > 4
            : a.path.length > 0;
          const isSel = Boolean(
            sel &&
              ((sel.agentId && sel.agentId === a.agentId) ||
                (sel.rosterId && sel.rosterId === a.rosterId)),
          );
          const clubMotion =
            isClubFloor && !isDragged
              ? computeClubActorMotion(clubStateRef.current, a.key, nowMs, snap.settings.reducedMotion)
              : null;
          const actorHeight =
            clubMotion?.spriteHeight ?? (isClubFloor ? 76 : isDollhouse ? (a.isLiveBound ? 82 : 72) : 60);
          renderChibiCharacter(ctx, {
            x: pos.x,
            y: pos.y,
            name: a.name,
            appearance: a.appearance,
            avatarStyle: snap.settings.avatarStyle,
            spriteHeight: actorHeight,
            facingLeft: a.facingLeft,
            isTopExecutive: a.rosterId === 'emp-gm',
            isStandbyDim: isDollhouse && !isClubFloor && !a.isLiveBound,
            duelBadge: isClubFloor ? a.duelBadge : null,
            clubMotion,
            stepProgress: a.stepProgress,
            workState: a.workState,
            isLiveBound: a.isLiveBound,
            isSelected: isSel,
            isWalking: isMoving,
            nowMs,
            reducedMotion: snap.settings.reducedMotion,
            isDemo: a.isDemo,
            phaseOffsetMs: a.phaseOffsetMs,
            skipOverlay: true,
            loungeAntic: isClubFloor ? null : getActorAnticRender(a),
            grabState: isDragged
              ? {
                  active: true,
                  swingRad: gState.swingRad,
                  liftPx: 24,
                  dizzy: gState.dizzy,
                  bubbleText: gState.dizzy ? '😵 老板别晃啦要晕船了！' : `👐 拎起 ${a.name} 中…`,
                }
              : null,
          });
        }
      }

      if (isClubFloor) {
        renderClubForegroundEffects(
          ctx,
          clubStateRef.current,
          nowMs,
          snap.settings.reducedMotion,
          Boolean(clubBackdrop),
        );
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
            const pPos = getActorDrawPos(parentActor);
            const aPos = getActorDrawPos(actor);
            ctx.beginPath();
            ctx.moveTo(pPos.x, pPos.y - 22);
            ctx.quadraticCurveTo(
              (pPos.x + aPos.x) / 2,
              Math.min(pPos.y, aPos.y) - 56,
              aPos.x,
              aPos.y - 22,
            );
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      for (const sup of sortedActors) {
        if (sup.wantLounge && sup.antic.phase === 'supervising' && isSupervisorArrived(sup) && sup.antic.partnerKey) {
          const target = actorsRef.current.get(sup.antic.partnerKey);
          if (target && target.wantLounge && target.antic.phase === 'whipped') {
            const sPos = getActorDrawPos(sup);
            const tPos = getActorDrawPos(target);
            renderWhipSupervisionEffect(
              ctx,
              sPos.x,
              sPos.y,
              tPos.x,
              tPos.y,
              clockNow - sup.antic.startedAt,
              Boolean(sup.antic.heartTip),
              snap.settings.reducedMotion,
            );
          }
        }
      }

      const placedLabels: Array<{ x: number; y: number }> = [];
      for (const a of sortedActors) {
        const pos = getActorDrawPos(a);
        const isDragged = gState.active && gState.isDragging && gState.actorKey === a.key;
        const isMoving = isDollhouse
          ? !isDragged && Math.hypot(a.dhX - a.dhTargetX, a.dhY - a.dhTargetY) > 4
          : a.path.length > 0;
        const isSel = Boolean(
          sel &&
            ((sel.agentId && sel.agentId === a.agentId) ||
              (sel.rosterId && sel.rosterId === a.rosterId)),
        );
        let labelOffsetY = 0;
        for (const prev of placedLabels) {
          if (
            Math.abs(pos.x - prev.x) < 56 &&
            Math.abs(pos.y + labelOffsetY - prev.y) < 17
          ) {
            labelOffsetY += isDollhouse ? 12 : 16;
          }
        }
        if (isDollhouse && !isClubFloor && a.dhRoomId) {
          const room = getDollhouseRoomById(a.dhRoomId);
          if (room) {
            labelOffsetY = Math.min(labelOffsetY, Math.max(0, room.y + room.h - 24 - pos.y));
          }
        }
        placedLabels.push({ x: pos.x, y: pos.y + labelOffsetY });

        const clubMotion =
          isClubFloor && !isDragged
            ? computeClubActorMotion(clubStateRef.current, a.key, nowMs, snap.settings.reducedMotion)
            : null;
        const overlayHeight =
          clubMotion?.spriteHeight ?? (isClubFloor ? 76 : isDollhouse ? (a.isLiveBound ? 82 : 72) : spriteH);
        renderCharacterOverlay(ctx, {
          x: pos.x,
          y: pos.y,
          name: a.name,
          appearance: a.appearance,
          avatarStyle: snap.settings.avatarStyle,
          spriteHeight: overlayHeight,
          facingLeft: a.facingLeft,
          isTopExecutive: a.rosterId === 'emp-gm',
          isStandbyDim: isDollhouse && !isClubFloor && !a.isLiveBound,
          duelBadge: isClubFloor ? a.duelBadge : null,
          clubMotion,
          stepProgress: a.stepProgress,
          workState: a.workState,
          isLiveBound: a.isLiveBound,
          isSelected: isSel,
          isWalking: isMoving,
          nowMs,
          reducedMotion: snap.settings.reducedMotion,
          isDemo: a.isDemo,
          phaseOffsetMs: a.phaseOffsetMs,
          labelOffsetY,
          loungeAntic: isClubFloor ? null : getActorAnticRender(a),
          grabState: isDragged
            ? {
                active: true,
                swingRad: gState.swingRad,
                liftPx: 24,
                dizzy: gState.dizzy,
                bubbleText: gState.dizzy ? '😵 老板别晃啦要晕船了！' : `👐 拎起 ${a.name} 中…`,
              }
            : null,
        });
      }

      ctx.restore();

      // Day/Night ambient tint (skipped cleanly at night so interior & sprites shine!)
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

  const clientToWorldPos = (clientX: number, clientY: number): { worldX: number; worldY: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    return {
      worldX: (clientX - rect.left - rect.width / 2 - cam.x) / cam.zoom,
      worldY: (clientY - rect.top - rect.height / 2 - cam.y) / cam.zoom,
    };
  };

  const hitTestActorAtClientPos = (clientX: number, clientY: number): ActorRuntime | null => {
    const world = clientToWorldPos(clientX, clientY);
    if (!world) return null;
    const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
    const isClubFloor = isDollhouse && activeFloorRef.current === -1;
    const halfW = isDollhouse ? 38 : 30;
    const topH = isDollhouse ? 88 : 64;

    const vis = visibleFloorKeysRef.current;
    const frontToBack = Array.from(actorsRef.current.values())
      .filter((a) => {
        if (isDollhouse && vis && !vis.has(a.key)) return false;
        return !isClubFloor ? true : a.wantLounge;
      })
      .sort((a, b) => (isDollhouse ? b.dhY - a.dhY : b.tx + b.ty - (a.tx + a.ty)));
    for (const actor of frontToBack) {
      const ax = isDollhouse ? actor.dhX : actor.screenX;
      const ay = isDollhouse ? actor.dhY : actor.screenY;
      if (
        world.worldX >= ax - halfW &&
        world.worldX <= ax + halfW &&
        world.worldY >= ay - topH &&
        world.worldY <= ay + 34
      ) {
        return actor;
      }
    }
    return null;
  };

  // Pointer pan / idle-actor grab-and-drag / cursor-centered zoom / click hit-testing
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const hit = hitTestActorAtClientPos(e.clientX, e.clientY);
    const world = clientToWorldPos(e.clientX, e.clientY);
    const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';

    if (hit && hit.wantLounge && hit.rosterId && world) {
      grabRef.current = {
        active: true,
        isDragging: false,
        pointerId: e.pointerId,
        actorKey: hit.key,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastVxSign: 0,
        lastTime: performance.now(),
        worldX: isDollhouse ? hit.dhX : hit.screenX,
        worldY: isDollhouse ? hit.dhY : hit.screenY,
        swingRad: 0,
        shakeEnergy: 0,
        dizzy: false,
        hoverRoomId: null,
        hoverTile: null,
      };
      return;
    }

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
    const g = grabRef.current;
    if (g.active && g.pointerId === e.pointerId) {
      const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
      const actor = g.actorKey ? actorsRef.current.get(g.actorKey) : undefined;
      if (!g.isDragging && dist >= 6 && actor) {
        g.isDragging = true;
        clearAnticOnLiveBind(actorsRef.current, actor.key);
        actor.path = [];
        onIdleSelectRef.current?.(null);
        studioAudio.playTone('grab');
        e.currentTarget.style.cursor = 'grabbing';
      }
      if (g.isDragging) {
        const world = clientToWorldPos(e.clientX, e.clientY);
        if (world) {
          g.worldX = world.worldX;
          g.worldY = world.worldY;
          const nowPerf = performance.now();
          const dtMs = Math.max(8, nowPerf - g.lastTime);
          const dx = e.clientX - g.lastX;
          const vx = dx / dtMs;
          const targetSwing = Math.max(-0.45, Math.min(0.45, -vx * 0.24));
          g.swingRad = g.swingRad * 0.55 + targetSwing * 0.45;
          const sign = Math.abs(dx) > 4 ? Math.sign(dx) : g.lastVxSign;
          if (Math.abs(dx) > 5 && g.lastVxSign !== 0 && sign !== g.lastVxSign) {
            g.shakeEnergy += 3.2;
            if (g.shakeEnergy >= 12) g.dizzy = true;
          }
          g.lastVxSign = sign;
          g.lastX = e.clientX;
          g.lastTime = nowPerf;

          const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
          const isClubFloor = isDollhouse && activeFloorRef.current === -1;
          if (isClubFloor) {
            g.hoverRoomId = hitTestClubRoom(world.worldX, world.worldY)?.id ?? null;
            g.hoverTile = null;
          } else if (isDollhouse) {
            g.hoverRoomId = hitTestDollhouseRoom(world.worldX, world.worldY)?.id ?? null;
            g.hoverTile = null;
          } else {
            const raw = screenToTile(world.worldX, world.worldY);
            g.hoverTile = findNearestWalkable(Math.round(raw.x), Math.round(raw.y), BLOCKED_SET);
            g.hoverRoomId = null;
          }
        }
      }
      return;
    }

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

    const worldHover = clientToWorldPos(e.clientX, e.clientY);
    const isDollhouseHover = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
    const isClubHover = isDollhouseHover && activeFloorRef.current === -1;
    if (isDollhouseHover && worldHover) {
      if (isClubHover && hitTestClubReturnPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'to_main';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
      if (!isClubHover && hitTestDollhouseClubPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'to_club';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
    }
    portalHoverRef.current = null;

    const hovered = hitTestActorAtClientPos(e.clientX, e.clientY);
    hoveredKeyRef.current = hovered?.key ?? null;
    if (hovered) {
      e.currentTarget.style.cursor = hovered.wantLounge ? 'grab' : 'pointer';
    } else if (worldHover && hitTestDollhousePets(latestPetsRef.current, worldHover.worldX, worldHover.worldY)) {
      e.currentTarget.style.cursor = 'pointer';
    } else {
      e.currentTarget.style.cursor = 'default';
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = grabRef.current;
    if (g.active && g.pointerId === e.pointerId) {
      const wasDragging = g.isDragging;
      const snapshotGrab = { ...g };
      g.active = false;
      g.isDragging = false;
      g.pointerId = null;
      g.actorKey = null;

      if (wasDragging) {
        const actor = snapshotGrab.actorKey ? actorsRef.current.get(snapshotGrab.actorKey) : undefined;
        if (actor && actor.wantLounge) {
          const now = Date.now();
          const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
          const isClubFloor = isDollhouse && activeFloorRef.current === -1;
          if (isClubFloor) {
            const dropClub = hitTestClubRoom(snapshotGrab.worldX, snapshotGrab.worldY);
            if (dropClub) {
              manualClubOverridesRef.current.set(actor.key, dropClub.id);
              clubStateRef.current.lastParticipantSig = '';
              actor.dhFloorLock = 'club';
              actor.manualHoldUntil = now + 300_000;
              actor.antic = {
                phase: 'caught',
                startedAt: now,
                expiresAt: now + 1800,
                bubbleText: snapshotGrab.dizzy
                  ? `😵 ${actor.name}：晃晕也要来一局！`
                  : `🎮 ${actor.name} 加入「${dropClub.label}」啦`,
                partnerKey: null,
              };
            }
            actor.dhX = snapshotGrab.worldX;
            actor.dhY = snapshotGrab.worldY;
            actor.dhInitialized = true;
          } else if (isDollhouse) {
            const dropRoom =
              hitTestDollhouseRoom(snapshotGrab.worldX, snapshotGrab.worldY) ??
              getDollhouseRoomForDepartment('lounge');
            actor.dhRoomId = dropRoom.id;
            actor.dhFloorLock = 'main';
            manualClubOverridesRef.current.delete(actor.key);
            actor.dhX = snapshotGrab.worldX;
            actor.dhY = snapshotGrab.worldY;
            actor.dhInitialized = true;
            actor.manualHoldUntil = now + 300_000;
            actor.antic = {
              phase: 'caught',
              startedAt: now,
              expiresAt: now + 2000,
              bubbleText: snapshotGrab.dizzy
                ? `😵 ${actor.name}：老板晃得我好晕！`
                : `✨ ${actor.name} 搬进「${dropRoom.label}」啦`,
              partnerKey: null,
            };
          } else {
            const raw = screenToTile(snapshotGrab.worldX, snapshotGrab.worldY);
            const safe = findNearestWalkable(Math.round(raw.x), Math.round(raw.y), BLOCKED_SET) ?? {
              tx: 18,
              ty: 26,
            };
            actor.tx = safe.tx;
            actor.ty = safe.ty;
            actor.targetTx = safe.tx;
            actor.targetTy = safe.ty;
            actor.path = [];
            actor.seatId = null;
            const scr = tileToScreen(safe.tx, safe.ty);
            actor.screenX = scr.x;
            actor.screenY = scr.y;
            actor.manualHoldUntil = now + 20000;
            actor.nextWanderAt = actor.manualHoldUntil;
            actor.nextSlackAt = now + 8000;
            actor.antic = {
              phase: 'caught',
              startedAt: now,
              expiresAt: now + 2000,
              bubbleText: snapshotGrab.dizzy
                ? `😵 ${actor.name}：老板晃得我好晕！`
                : `✨ ${actor.name} 空降到位！`,
              partnerKey: null,
            };
          }
          studioAudio.playTone('drop');
        }
        e.currentTarget.style.cursor = 'grab';
        return;
      }
    }

    if (dragRef.current.pointerId !== null && dragRef.current.pointerId !== e.pointerId) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    if (wasMoved) return;

    const worldClick = clientToWorldPos(e.clientX, e.clientY);
    const isDollhouseClick = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
    const isClubClick = isDollhouseClick && activeFloorRef.current === -1;
    if (isDollhouseClick && worldClick) {
      if (isClubClick && hitTestClubReturnPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(0);
        return;
      }
      if (!isClubClick && hitTestDollhouseClubPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(-1);
        return;
      }
    }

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
    } else if (worldClick) {
      const petHit = hitTestDollhousePets(latestPetsRef.current, worldClick.worldX, worldClick.worldY);
      if (petHit) {
        const line = pickPetHappyLine(petHit.def);
        petInteractRef.current.set(petHit.def.id, {
          pettedUntil: Date.now() + 2600,
          bubble: line,
        });
        studioAudio.playTone('coax');
        onIdleSelectRef.current?.(null);
        onSelect(null);
        onClubEventRef.current?.(`🐾 ${petHit.def.name}：${line}`);
      } else {
        onIdleSelectRef.current?.(null);
        onSelect(null);
      }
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
    reportZoom(nextZoom);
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
        grabRef.current.active = false;
        grabRef.current.isDragging = false;
        grabRef.current.pointerId = null;
        grabRef.current.actorKey = null;
      }}
      onPointerLeave={() => {
        hoveredKeyRef.current = null;
      }}
      onWheel={handleWheel}
    />
  );
};
