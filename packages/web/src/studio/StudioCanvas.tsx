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
  clampPetDropPosition,
  getDefaultPetFloorPos,
  getDollhousePetsState,
  getIsometricPetsState,
  getPetAreaLabel,
  getPetGrabBubble,
  getPetTreatMeta,
  hitTestDollhousePets,
  loadPetPlacements,
  pickPetHappyLine,
  renderStudioPetSprite,
  savePetPlacements,
  type PetArea,
  type PetId,
  type PetPlacement,
  type PetRenderInstance,
  type PetTreatEffect,
} from './pet-sprites.js';
import {
  getClubBackdropImage,
  getDollhouseBackdropImage,
  getDormBackdropImage,
  getRoofBackdropImage,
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
  hitTestDollhouseHqNote,
  hitTestDollhouseRoom,
  planDollhouseIdleZones,
  renderDollhouseScene,
  splitIdleAcrossAreas,
  type AreaGatherMode,
  type DollhouseArea,
  type DollhouseFloor,
} from './dollhouse-scene.js';
import {
  DORM_SLOTS,
  ROOF_SLOTS,
  assignExtraFloorSlots,
  computeExtraFloorMotion,
  hitTestDormReturnPortal,
  hitTestDormSouvenirPortal,
  hitTestDormWardrobePortal,
  hitTestExtraFloorSlot,
  hitTestRoofReturnPortal,
  renderDormScene,
  renderRoofScene,
  type ExtraFloorSlot,
} from './extra-floors.js';
import type { SouvenirId } from './souvenirs.js';
import {
  computeClubActorMotion,
  createClubState,
  expireClubBursts,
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
import { formatVoicedBubble, pickCrossPetLine } from './crosspet-lore.js';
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
  startSignatureAntic,
  type ActorLoungeRenderState,
  type LoungeActionKind,
  type LoungeAnticPhase,
  type LoungeAnticState,
  type SlackingKind,
} from './lounge-antics.js';
import {
  getPairChatDisplayForActor,
  getPairChatPartnerPose,
  pickRandomChatPair,
  startPairChat,
  type ActivePairChat,
} from './pair-chat.js';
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
import { renderFestivalDecor, resolveActiveFestival } from './festivals.js';
import { studioAudio } from './audio.js';
import { runSceneFrames, useScenePace } from './scene-pacing.js';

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
  dhFloorLock: DollhouseArea | null;
  dhLastArea: DollhouseArea | null;
  duelBadge: string | null;
  extraSlot: ExtraFloorSlot | null;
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
  isSleepingInDorm?: boolean;
}

export interface AnticTriggerEvent {
  kind: 'catch' | LoungeActionKind;
  actorName: string;
  partnerName?: string;
  targetCrosspetId?: CrossPetCharacterId;
  supervisorCrosspetId?: CrossPetCharacterId;
  slackingKind?: SlackingKind;
  isDormBed?: boolean;
  message: string;
}

export type ClubCommandKind =
  | 'rematch'
  | 'cheer'
  | 'call_all'
  | 'call_roof'
  | 'call_dorm'
  | 'call_main'
  | 'send_home'
  | 'auto_flow'
  | 'send_actor_main'
  | 'dorm_coax'
  | 'dorm_snooze'
  | 'dorm_wake'
  | 'dorm_supervise';

export interface CameraCommand {
  seq: number;
  kind: 'reset' | 'zoom_in' | 'zoom_out' | 'floor' | 'focus_live' | 'snapshot';
  floor?: DollhouseFloor;
}

export interface PetSelection {
  petId: PetId;
  name: string;
  species: string;
  areaLabel: string;
  isMoved: boolean;
  hasLiveAgent: boolean;
}

export type PetCommandKind = 'treat' | 'accompany_live' | 'reset_one' | 'reset_all';

interface StudioCanvasProps {
  snapshot: StudioSnapshot;
  selected: SelectedEntity | null;
  onSelect: (sel: SelectedEntity | null) => void;
  resetCameraSeq: number;
  cameraCommand?: CameraCommand | null;
  activeFloor?: DollhouseFloor;
  onRequestFloor?: (floor: DollhouseFloor) => void;
  onZoomChange?: (zoomPct: number) => void;
  anticCommand?: { seq: number; kind: LoungeActionKind; targetKey?: string } | null;
  clubCommand?: { seq: number; kind: ClubCommandKind; targetKey?: string } | null;
  petCommand?: { seq: number; kind: PetCommandKind; petId?: PetId } | null;
  onIdleSelect?: (info: IdleActorSelection | null) => void;
  onPetSelect?: (info: PetSelection | null) => void;
  onMovedPetsCountChange?: (count: number) => void;
  onAnticTriggered?: (event: AnticTriggerEvent) => void;
  onClubEvent?: (message: string) => void;
  onClubAttendanceChange?: (mode: AreaGatherMode) => void;
  onAreaCountsChange?: (counts: Record<DollhouseArea, number>) => void;
  onGrabbingChange?: (info: { actorKey: string; actorName: string; hoverDropFloor: string | null } | null) => void;
  onOpenModalRequest?: (modal: 'customize' | 'souvenirs') => void;
  onEarnSouvenir?: (id: SouvenirId) => void;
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
  else if (lower.includes('hunyuan') || /\bhy[34]\b/i.test(lower) || displayName.includes('混元')) crosspetId = 'hunyuan';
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
const LOUNGE_SEATS = SEAT_ANCHORS.filter((s) => s.roomId === 'lounge');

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
  petCommand,
  onIdleSelect,
  onPetSelect,
  onMovedPetsCountChange,
  onAnticTriggered,
  onClubEvent,
  onClubAttendanceChange,
  onAreaCountsChange,
  onGrabbingChange,
  onOpenModalRequest,
  onEarnSouvenir,
}) => {
  const pace = useScenePace();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const selectedRef = useRef(selected);
  const activeFloorRef = useRef<DollhouseFloor>(activeFloor);
  const onRequestFloorRef = useRef(onRequestFloor);
  const onIdleSelectRef = useRef(onIdleSelect);
  const onPetSelectRef = useRef(onPetSelect);
  const onMovedPetsCountChangeRef = useRef(onMovedPetsCountChange);
  const onAnticTriggeredRef = useRef(onAnticTriggered);
  const onClubEventRef = useRef(onClubEvent);
  const onClubAttendanceChangeRef = useRef(onClubAttendanceChange);
  const onAreaCountsChangeRef = useRef(onAreaCountsChange);
  const onGrabbingChangeRef = useRef(onGrabbingChange);
  const onOpenModalRequestRef = useRef(onOpenModalRequest);
  const onEarnSouvenirRef = useRef(onEarnSouvenir);
  const onZoomChangeRef = useRef(onZoomChange);
  const liveFocusIdxRef = useRef(-1);
  const flashUntilRef = useRef(0);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const pairChatRef = useRef<ActivePairChat | null>(null);
  const nextPairChatAtRef = useRef<number>(Date.now() + 7500);
  const clubStateRef = useRef(createClubState());
  const gatherModeRef = useRef<AreaGatherMode>('auto');
  const lastAreaCountsSigRef = useRef('');
  const manualClubOverridesRef = useRef<Map<string, ClubRoomId>>(new Map());
  const manualRoofSlotsRef = useRef<Map<string, number>>(new Map());
  const manualDormSlotsRef = useRef<Map<string, number>>(new Map());
  const dormReactionsRef = useRef<
    Map<
      string,
      {
        kind: 'coaxed' | 'snooze' | 'waking' | 'supervised';
        startedAt: number;
        expiresAt: number;
        bubbleText: string;
        wakeToMainAt?: number;
      }
    >
  >(new Map());
  const hqNoteTargetFloorRef = useRef<DollhouseFloor | null>(null);
  const clubShuffleOffsetRef = useRef(0);
  const visibleFloorKeysRef = useRef<Set<string> | null>(null);
  const petInteractRef = useRef<Map<PetId, { pettedUntil: number; bubble: string }>>(new Map());
  const petTreatRef = useRef<Map<PetId, PetTreatEffect>>(new Map());
  const petPlacementsRef = useRef<Map<PetId, PetPlacement>>(loadPetPlacements(snapshot.isDemo));
  const latestPetsRef = useRef<PetRenderInstance[]>([]);
  const portalHoverRef = useRef<'to_club' | 'to_main' | 'dorm_wardrobe' | 'dorm_souvenir' | 'hq_note' | null>(null);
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
    targetKind: 'actor' | 'pet' | null;
    actorKey: string | null;
    petId: PetId | null;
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
    grabBubble: string;
    dizzyBubble: string;
    hoverRoomId: string | null;
    hoverExtraSlotIdx: number | null;
    hoverDropFloor: string | null;
    hoverTile: { tx: number; ty: number } | null;
  }>({
    active: false,
    isDragging: false,
    pointerId: null,
    targetKind: null,
    actorKey: null,
    petId: null,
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
    grabBubble: '',
    dizzyBubble: '',
    hoverRoomId: null,
    hoverExtraSlotIdx: null,
    hoverDropFloor: null,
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
  onPetSelectRef.current = onPetSelect;
  onMovedPetsCountChangeRef.current = onMovedPetsCountChange;
  onAnticTriggeredRef.current = onAnticTriggered;
  onClubEventRef.current = onClubEvent;
  onClubAttendanceChangeRef.current = onClubAttendanceChange;
  onAreaCountsChangeRef.current = onAreaCountsChange;
  onGrabbingChangeRef.current = onGrabbingChange;
  onOpenModalRequestRef.current = onOpenModalRequest;
  onEarnSouvenirRef.current = onEarnSouvenir;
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

  // Strictly isolate pet placements between live and demo modes
  useEffect(() => {
    petPlacementsRef.current = loadPetPlacements(snapshot.isDemo);
    petTreatRef.current.clear();
    petInteractRef.current.clear();
    onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
    if (grabRef.current.active && grabRef.current.targetKind === 'pet') {
      grabRef.current.active = false;
      grabRef.current.isDragging = false;
      grabRef.current.pointerId = null;
      grabRef.current.targetKind = null;
      grabRef.current.petId = null;
      grabRef.current.hoverDropFloor = null;
      onGrabbingChangeRef.current?.(null);
    }
  }, [snapshot.isDemo]);

  // Cancel any in-progress pet drag if pets or decor props are hidden
  useEffect(() => {
    if ((!snapshot.settings.showPet || !snapshot.settings.showDecorProps) && grabRef.current.active && grabRef.current.targetKind === 'pet') {
      grabRef.current.active = false;
      grabRef.current.isDragging = false;
      grabRef.current.pointerId = null;
      grabRef.current.targetKind = null;
      grabRef.current.petId = null;
      grabRef.current.hoverDropFloor = null;
      onGrabbingChangeRef.current?.(null);
    }
  }, [snapshot.settings.showPet, snapshot.settings.showDecorProps]);

  const buildPetSelection = (petId: PetId, fallbackArea?: PetArea): PetSelection | null => {
    const def = STUDIO_PETS.find((p) => p.id === petId);
    if (!def) return null;
    const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
    const currFloor = activeFloorRef.current;
    const currArea: PetArea =
      currFloor === -1 ? 'club' : currFloor === 4 ? 'roof' : currFloor === -2 ? 'dorm' : 'main';
    const placed = petPlacementsRef.current.get(petId);
    const hasLiveAgent = Array.from(actorsRef.current.values()).some((a) => a.isLiveBound);
    const areaLabel = isDollhouse
      ? placed?.areaLabel ?? getPetAreaLabel(placed?.dhArea ?? fallbackArea ?? currArea)
      : placed?.isoTx !== undefined
        ? '自定义位置'
        : '工作室';
    return {
      petId: def.id,
      name: def.name,
      species: def.species,
      areaLabel,
      isMoved: Boolean(placed),
      hasLiveAgent,
    };
  };

  // Handle pet interaction toolbar actions (treat, accompany live agent, reset one/all)
  useEffect(() => {
    if (!petCommand || petCommand.seq <= 0) return;
    const now = Date.now();
    const isDemo = snapshotRef.current.isDemo;
    const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';

    if (petCommand.kind === 'reset_all') {
      petPlacementsRef.current.clear();
      savePetPlacements(petPlacementsRef.current, isDemo);
      onMovedPetsCountChangeRef.current?.(0);
      studioAudio.playTone('drop');
      onClubEventRef.current?.('🏡 已将全部萌宠送回各自默认巡逻点～');
      onPetSelectRef.current?.(null);
      return;
    }

    if (!petCommand.petId) return;
    const def = STUDIO_PETS.find((p) => p.id === petCommand.petId);
    if (!def) return;

    if (petCommand.kind === 'reset_one') {
      petPlacementsRef.current.delete(def.id);
      savePetPlacements(petPlacementsRef.current, isDemo);
      onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
      studioAudio.playTone('drop');
      onClubEventRef.current?.(`🏡 ${def.name} 已回到默认巡逻位置～`);
      onPetSelectRef.current?.(buildPetSelection(def.id));
      return;
    }

    if (petCommand.kind === 'treat') {
      const meta = getPetTreatMeta(def);
      const line = meta.lines[Math.floor(Math.random() * meta.lines.length)];
      petTreatRef.current.set(def.id, { until: now + 2800, emoji: meta.emoji });
      petInteractRef.current.set(def.id, { pettedUntil: now + 2800, bubble: line });
      studioAudio.playTone('success');
      onEarnSouvenirRef.current?.('pet_feeder');
      onClubEventRef.current?.(`${meta.emoji} ${def.name}：${line}`);
      return;
    }

    if (petCommand.kind === 'accompany_live') {
      const liveActor = Array.from(actorsRef.current.values()).find((a) => a.isLiveBound);
      if (!liveActor) {
        onClubEventRef.current?.('ℹ️ 当前没有正在真实工作的员工，先摸摸头吧～');
        return;
      }
      if (isDollhouse) {
        const room =
          (liveActor.dhRoomId ? getDollhouseRoomById(liveActor.dhRoomId) : null) ??
          getDollhouseRoomForDepartment(liveActor.department);
        const anchorX = liveActor.dhInitialized ? liveActor.dhX : room.x + room.w / 2;
        const anchorY = liveActor.dhInitialized ? liveActor.dhY : room.y + room.h - 24;
        const safe = clampPetDropPosition('main', anchorX + 42, anchorY, room);
        const placement: PetPlacement = {
          ...(petPlacementsRef.current.get(def.id) ?? { petId: def.id }),
          petId: def.id,
          dhArea: 'main',
          dhX: safe.x,
          dhY: safe.y,
          dhPatrolX: 10,
          areaLabel: room.label,
        };
        petPlacementsRef.current.set(def.id, placement);
        savePetPlacements(petPlacementsRef.current, isDemo);
        onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
        if (activeFloorRef.current < 0 || activeFloorRef.current > 3) {
          onRequestFloorRef.current?.(0);
        }
      } else {
        const safe = findNearestWalkable(Math.round(liveActor.tx + 1), Math.round(liveActor.ty), BLOCKED_SET) ?? {
          tx: Math.round(liveActor.tx),
          ty: Math.round(liveActor.ty),
        };
        const placement: PetPlacement = {
          ...(petPlacementsRef.current.get(def.id) ?? { petId: def.id }),
          petId: def.id,
          isoTx: safe.tx,
          isoTy: safe.ty,
          areaLabel: `${liveActor.name} 身边`,
        };
        petPlacementsRef.current.set(def.id, placement);
        savePetPlacements(petPlacementsRef.current, isDemo);
        onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
      }
      petInteractRef.current.set(def.id, {
        pettedUntil: now + 3000,
        bubble: `🐾 来给 ${liveActor.name} 陪班加油啦！`,
      });
      studioAudio.playTone('drop');
      onEarnSouvenirRef.current?.('pet_carrier');
      onClubEventRef.current?.(`🐾 ${def.name} 已飞奔到 ${liveActor.name} 身边陪班啦！`);
      onPetSelectRef.current?.(buildPetSelection(def.id, 'main'));
    }
  }, [petCommand?.seq]);

  // Execute external zoom, floor jump, live focus, or PNG snapshot commands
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
    } else if (cameraCommand.kind === 'focus_live') {
      const liveActors = Array.from(actorsRef.current.values())
        .filter((a) => a.isLiveBound)
        .sort((a, b) => a.key.localeCompare(b.key));
      if (liveActors.length === 0) {
        onClubEventRef.current?.('ℹ️ 当前没有活跃中的真实员工可定位');
        return;
      }
      liveFocusIdxRef.current = (liveFocusIdxRef.current + 1) % liveActors.length;
      const target = liveActors[liveFocusIdxRef.current];
      const isDollhouse = mode === 'dollhouse';
      let wx = target.screenX;
      let wy = target.screenY;
      if (isDollhouse) {
        if (target.dhInitialized) {
          wx = target.dhX;
          wy = target.dhY;
        } else {
          const room =
            (target.dhRoomId ? getDollhouseRoomById(target.dhRoomId) : null) ??
            getDollhouseRoomForDepartment(target.department);
          wx = room.x + room.w / 2;
          wy = room.y + room.h - 28;
        }
      }
      const nextZoom = Math.max(cameraRef.current.zoom, 1.05);
      cameraRef.current = {
        x: -wx * nextZoom,
        y: -wy * nextZoom + 20,
        zoom: nextZoom,
      };
      reportZoom(nextZoom);
      onIdleSelectRef.current?.(null);
      onPetSelectRef.current?.(null);
      onSelect({ rosterId: target.rosterId, agentId: target.agentId });
      onClubEventRef.current?.(`⚡ 已定位活跃员工：${target.name} (${liveFocusIdxRef.current + 1}/${liveActors.length})`);
    } else if (cameraCommand.kind === 'snapshot') {
      try {
        canvas.toBlob((blob) => {
          if (!blob) {
            onClubEventRef.current?.('⚠️ 当前容器不支持直接导出 PNG 快照');
            return;
          }
          const d = new Date();
          const pad = (n: number) => String(n).padStart(2, '0');
          const fileName = `ai-agent-studio-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          flashUntilRef.current = performance.now() + 260;
          studioAudio.playTone('click');
          onClubEventRef.current?.(`📷 已保存工作室合影：${fileName}`);
        }, 'image/png');
      } catch {
        onClubEventRef.current?.('⚠️ 导出 PNG 失败（可能受跨域或沙盒限制）');
      }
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
          dhLastArea: null,
          duelBadge: null,
          extraSlot: null,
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
          manualRoofSlotsRef.current.delete(key);
          manualDormSlotsRef.current.delete(key);
          dormReactionsRef.current.delete(key);
          if (grabRef.current.active && grabRef.current.actorKey === key) {
            grabRef.current.active = false;
            grabRef.current.isDragging = false;
            grabRef.current.pointerId = null;
            grabRef.current.actorKey = null;
            grabRef.current.hoverDropFloor = null;
            grabRef.current.hoverExtraSlotIdx = null;
            onGrabbingChangeRef.current?.(null);
          }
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
          dhLastArea: null,
          duelBadge: null,
          extraSlot: null,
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
        manualClubOverridesRef.current.delete(k);
        manualRoofSlotsRef.current.delete(k);
        manualDormSlotsRef.current.delete(k);
        dormReactionsRef.current.delete(k);
        if (grabRef.current.active && grabRef.current.actorKey === k) {
          grabRef.current.active = false;
          grabRef.current.isDragging = false;
          grabRef.current.pointerId = null;
          grabRef.current.actorKey = null;
          grabRef.current.hoverDropFloor = null;
          grabRef.current.hoverExtraSlotIdx = null;
          onGrabbingChangeRef.current?.(null);
        }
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
      onClubEventRef.current?.('当前全员都在专注执行真实任务，休息区暂无摸鱼员工~');
      return;
    }

    if (anticCommand.kind === 'rally') {
      pairChatRef.current = null;
      let caughtSlackerCount = 0;
      for (const a of idleActors) {
        const wasSlacking = a.antic.phase === 'slacking';
        if (wasSlacking) caughtSlackerCount += 1;
        clearAnticOnLiveBind(actors, a.key);
        a.antic = startRallyAntic(now, wasSlacking, a.appearance.crosspetId);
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

    if (anticCommand.kind === 'pair_chat') {
      const visibleKeys = visibleFloorKeysRef.current;
      const pool = idleActors
        .filter((a) => !visibleKeys || visibleKeys.has(a.key))
        .map((a) => ({
          key: a.key,
          name: a.name,
          crosspetId: (a.appearance.crosspetId ?? 'doubao') as CrossPetCharacterId,
        }));
      const pair = pickRandomChatPair(pool, anticCommand.targetKey);
      if (!pair) {
        onClubEventRef.current?.('当前楼层至少需要 2 位不同角色的空闲员工才能开聊哦～');
        return;
      }
      const chat = startPairChat(pair[0], pair[1], now);
      if (!chat) {
        onClubEventRef.current?.('这两位暂时还在酝酿话题，稍后再试试～');
        return;
      }
      const a0 = actors.get(pair[0].key);
      const a1 = actors.get(pair[1].key);
      if (a0) {
        clearAnticOnLiveBind(actors, a0.key);
        a0.path = [];
        a0.nextSlackAt = chat.expiresAt + 12000;
      }
      if (a1) {
        clearAnticOnLiveBind(actors, a1.key);
        a1.path = [];
        a1.nextSlackAt = chat.expiresAt + 12000;
      }
      pairChatRef.current = chat;
      nextPairChatAtRef.current = chat.expiresAt + 18000;
      studioAudio.playTone('click');
      onAnticTriggeredRef.current?.({
        kind: 'pair_chat',
        actorName: pair[0].name,
        partnerName: pair[1].name,
        targetCrosspetId: pair[0].crosspetId,
        supervisorCrosspetId: pair[1].crosspetId,
        message: `💬 ${pair[0].name} 和 ${pair[1].name} 在休息区聊起来了！`,
      });
      return;
    }

    const target =
      (anticCommand.targetKey ? actors.get(anticCommand.targetKey) : undefined) ?? idleActors[0];
    if (!target || !target.wantLounge) return;

    if (
      pairChatRef.current &&
      (pairChatRef.current.actorAKey === target.key || pairChatRef.current.actorBKey === target.key)
    ) {
      pairChatRef.current = null;
    }
    clearAnticOnLiveBind(actors, target.key);
    target.path = [];

    if (anticCommand.kind === 'bonk') {
      target.antic = startBonkAntic(now, target.name, target.appearance.crosspetId);
      target.nextSlackAt = now + 18000;
      studioAudio.playTone('bonk');
      onAnticTriggeredRef.current?.({
        kind: 'bonk',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        message: `🪵 轻敲了一下 ${target.name}：「${target.antic.bubbleText.replace(/^🪵\s*/, '')}」`,
      });
    } else if (anticCommand.kind === 'coax') {
      target.antic = startCoaxAntic(now, target.name, target.appearance.crosspetId);
      target.nextSlackAt = now + 18000;
      studioAudio.playTone('coax');
      onAnticTriggeredRef.current?.({
        kind: 'coax',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        message: `🫧 摸头安抚了 ${target.name}：「${target.antic.bubbleText.replace(/^🫧\s*/, '')}」`,
      });
    } else if (anticCommand.kind === 'signature') {
      target.antic = startSignatureAntic(now, target.appearance.crosspetId);
      target.nextSlackAt = now + 22000;
      studioAudio.playTone('notify');
      onAnticTriggeredRef.current?.({
        kind: 'signature',
        actorName: target.name,
        targetCrosspetId: target.appearance.crosspetId,
        slackingKind: 'signature',
        message: `${target.name}：${target.antic.bubbleText}`,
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
        target.antic = startBonkAntic(now, target.name, target.appearance.crosspetId);
        studioAudio.playTone('bonk');
        onAnticTriggeredRef.current?.({
          kind: 'bonk',
          actorName: target.name,
          targetCrosspetId: target.appearance.crosspetId,
          message: `其他员工都在真实干活，改为老板亲自敲打 ${target.name}！`,
        });
        return;
      }

      if (
        pairChatRef.current &&
        (pairChatRef.current.actorAKey === sup.key || pairChatRef.current.actorBKey === sup.key)
      ) {
        pairChatRef.current = null;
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

    const applyGather = (mode: AreaGatherMode, message: string, playTone: 'success' | 'grab') => {
      gatherModeRef.current = mode;
      onClubAttendanceChangeRef.current?.(mode);
      if (mode !== 'club') manualClubOverridesRef.current.clear();
      if (mode !== 'roof') manualRoofSlotsRef.current.clear();
      if (mode !== 'dorm') manualDormSlotsRef.current.clear();
      for (const a of actors.values()) {
        a.dhFloorLock = null;
        a.manualHoldUntil = 0;
      }
      clubStateRef.current.lastParticipantSig = '';
      studioAudio.playTone(playTone);
      onClubEventRef.current?.(message);
    };

    const idleCount = Array.from(actors.values()).filter((a) => a.wantLounge).length;
    const liveBusyCount = Array.from(actors.values()).filter((a) => !a.wantLounge).length;

    if (clubCommand.kind === 'send_actor_main' && clubCommand.targetKey) {
      const target = actors.get(clubCommand.targetKey);
      if (target && target.wantLounge) {
        manualClubOverridesRef.current.delete(target.key);
        manualRoofSlotsRef.current.delete(target.key);
        manualDormSlotsRef.current.delete(target.key);
        dormReactionsRef.current.delete(target.key);
        clubStateRef.current.lastParticipantSig = '';
        target.dhFloorLock = 'main';
        target.dhLastArea = null;
        target.manualHoldUntil = now + 300_000;
        studioAudio.playTone('drop');
        onClubEventRef.current?.(`🏛️ 已将 ${target.name} 送回主楼待命～`);
      }
    } else if (clubCommand.kind === 'dorm_coax' && clubCommand.targetKey) {
      const target = actors.get(clubCommand.targetKey);
      if (target && target.wantLounge) {
        const isBed = Boolean(target.extraSlot?.isSleeping);
        const voiced = pickCrossPetLine(
          target.appearance.crosspetId,
          isBed ? ['pat', 'coaxed', 'sleeping'] : ['pat', 'happy', 'coaxed'],
          isBed ? '呼噜噜…老板轻拍好安心～' : '谢谢老板夸夸，元气满满！',
        );
        dormReactionsRef.current.set(target.key, {
          kind: 'coaxed',
          startedAt: now,
          expiresAt: now + 3800,
          bubbleText: formatVoicedBubble('💗', voiced),
        });
        studioAudio.playTone('coax');
        onAnticTriggeredRef.current?.({
          kind: 'coax',
          actorName: target.name,
          targetCrosspetId: target.appearance.crosspetId,
          isDormBed: isBed,
          message: isBed
            ? `💗 轻拍哄睡了 ${target.name}：「${voiced}」`
            : `💗 摸头夸夸了 ${target.name}：「${voiced}」`,
        });
      }
    } else if (clubCommand.kind === 'dorm_snooze' && clubCommand.targetKey) {
      const target = actors.get(clubCommand.targetKey);
      if (target && target.wantLounge) {
        const voiced = pickCrossPetLine(
          target.appearance.crosspetId,
          ['sleeping', 'yawn', 'tired'],
          '耶！再睡五分钟，就五分钟……',
        );
        dormReactionsRef.current.set(target.key, {
          kind: 'snooze',
          startedAt: now,
          expiresAt: now + 4200,
          bubbleText: formatVoicedBubble('🌙', voiced),
        });
        target.dhFloorLock = 'dorm';
        target.manualHoldUntil = Math.max(target.manualHoldUntil, now) + 300_000;
        studioAudio.playTone('coax');
        onEarnSouvenirRef.current?.('nap');
        onClubEventRef.current?.(`🌙 批准 ${target.name} 再多睡五分钟：「${voiced}」`);
      }
    } else if (clubCommand.kind === 'dorm_wake' && clubCommand.targetKey) {
      const target = actors.get(clubCommand.targetKey);
      if (target && target.wantLounge) {
        const voiced = pickCrossPetLine(
          target.appearance.crosspetId,
          ['surprised', 'oops', 'yawn'],
          '呜哇！马上起床回工位！',
        );
        dormReactionsRef.current.set(target.key, {
          kind: 'waking',
          startedAt: now,
          expiresAt: now + 1350,
          wakeToMainAt: now + 1200,
          bubbleText: formatVoicedBubble('⏰', voiced),
        });
        studioAudio.playTone('bonk');
        onAnticTriggeredRef.current?.({
          kind: 'bonk',
          actorName: target.name,
          targetCrosspetId: target.appearance.crosspetId,
          isDormBed: true,
          message: `⏰ 轻敲床头叫醒了 ${target.name}：「${voiced}」`,
        });
      }
    } else if (clubCommand.kind === 'dorm_supervise' && clubCommand.targetKey) {
      const target = actors.get(clubCommand.targetKey);
      if (target && target.wantLounge) {
        const idleCandidates = Array.from(actors.values())
          .filter((a) => a.wantLounge && a.rosterId)
          .map((a) => ({
            key: a.key,
            name: a.name,
            crosspetId: a.appearance.crosspetId,
          }));
        const supChoice = selectWhipSupervisor(target.key, target.appearance.crosspetId, idleCandidates);
        dormReactionsRef.current.set(target.key, {
          kind: 'supervised',
          startedAt: now,
          expiresAt: now + 1450,
          wakeToMainAt: now + 1300,
          bubbleText: supChoice
            ? `⚡ ${supChoice.name}来掀被子啦！快起床！`
            : '⚡ 老板来查寝啦！马上回工位！',
        });
        studioAudio.playTone('whip');
        onAnticTriggeredRef.current?.({
          kind: 'whip',
          actorName: target.name,
          partnerName: supChoice?.name,
          targetCrosspetId: target.appearance.crosspetId,
          supervisorCrosspetId: supChoice?.crosspetId,
          isDormBed: true,
          message: supChoice
            ? `💘 派出 ${supChoice.name} 去床边叫起床：${target.name} 乖乖回主楼啦！`
            : `⚡ 老板亲自查寝，叫醒了 ${target.name} 回主楼！`,
        });
      }
    } else if (clubCommand.kind === 'call_all') {
      const msg =
        idleCount === 0
          ? '⚡ 全员都在真实工作中，暂无空闲员工可去 B1 团建！'
          : liveBusyCount > 0
            ? `🎉 已呼叫 ${idleCount} 位空闲员工齐聚 B1 团建！（主楼 ${liveBusyCount} 人继续工作中）`
            : `🎉 全员 ${idleCount} 位空闲员工已集结 B1 潮玩会所！`;
      applyGather('club', msg, 'success');
    } else if (clubCommand.kind === 'call_roof') {
      if (idleCount > 0) onEarnSouvenirRef.current?.('party');
      const msg =
        idleCount === 0
          ? '⚡ 全员都在真实工作中，暂无空闲员工可上天台！'
          : `☀️ 屋顶派对开场！${idleCount} 位空闲员工已集合星愿天台花园～`;
      applyGather('roof', msg, 'success');
    } else if (clubCommand.kind === 'call_dorm') {
      if (idleCount > 0) onEarnSouvenirRef.current?.('nap');
      const msg =
        idleCount === 0
          ? '⚡ 全员都在真实工作中，暂无空闲员工可去午休！'
          : `💤 集体午休开始！${idleCount} 位空闲员工已进入 B2 星梦宿舍～`;
      applyGather('dorm', msg, 'success');
    } else if (clubCommand.kind === 'call_main') {
      applyGather('main', '🏛️ 已点名全员空闲员工回主楼各工位待命～', 'grab');
    } else if (clubCommand.kind === 'send_home') {
      applyGather('empty_club', '🧹 B1 潮玩会所已清空，大家回主楼/天台/宿舍自由休息啦～', 'grab');
    } else if (clubCommand.kind === 'auto_flow') {
      applyGather('auto', '🔄 已恢复自由活动：空闲员工会在主楼、天台、B1、B2 之间自然轮换！', 'grab');
    } else if (clubCommand.kind === 'rematch') {
      if (gatherModeRef.current === 'empty_club') {
        gatherModeRef.current = 'auto';
        onClubAttendanceChangeRef.current?.('auto');
      }
      clubShuffleOffsetRef.current += 1;
      for (const a of actors.values()) {
        if (a.dhFloorLock === 'club') {
          a.dhFloorLock = null;
          a.manualHoldUntil = 0;
        }
      }
      const splitAfter = splitIdleAcrossAreas(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: now < a.manualHoldUntil ? a.dhFloorLock : null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        gatherModeRef.current,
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
      const splitCurr = splitIdleAcrossAreas(
        Array.from(actors.values()).map((a) => ({
          key: a.key,
          department: a.department,
          isLive: !a.wantLounge,
          manualFloor: now < a.manualHoldUntil ? a.dhFloorLock : null,
        })),
        Math.floor(now / 40000) + clubShuffleOffsetRef.current,
        gatherModeRef.current,
      );
      const clubParticipants = participants.filter((p) => splitCurr.clubKeys.has(p.key));
      syncClubParticipants(clubStateRef.current, clubParticipants, manualClubOverridesRef.current, now);
      const res = triggerClubCheer(clubStateRef.current, clubCommand.targetKey, nameByKey, now);
      if (res.winnerKey) onEarnSouvenirRef.current?.('cheer');
      studioAudio.playTone(res.winnerKey ? 'success' : 'grab');
      onClubEventRef.current?.(res.message);
    }
  }, [clubCommand?.seq]);

  // Canvas resize, ResizeObserver, and wheel zoom listeners (mounted once, independent of scene pace)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.92 : 1.08;
      const prevZoom = cameraRef.current.zoom;
      const nextZoom = Math.max(0.26, Math.min(2.1, prevZoom * factor));
      if (nextZoom !== prevZoom) {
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
    canvas.addEventListener('wheel', handleNativeWheel, { passive: false });

    return () => {
      canvas.removeEventListener('wheel', handleNativeWheel);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
      resizeFnRef.current = null;
    };
  }, []);

  // Main render & local movement loop with idle pacing & hidden pause (100% local, zero model tokens)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const activeFps = snapshot.settings.lowPerformanceMode ? 24 : 60;
    return runSceneFrames(pace, activeFps, (nowMs, elapsedMs) => {
      const snap = snapshotRef.current;
      const dt = Math.min(0.08, (elapsedMs || 16) / 1000);

      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      if (viewW < 2 || viewH < 2) return;
      const atmo = getAtmosphereOverlay(snap.settings.dayNightMode);

      const sceneMode: SceneMode = snap.settings.sceneMode ?? 'isometric';
      const isDollhouse = sceneMode === 'dollhouse';
      const isClubFloor = isDollhouse && activeFloorRef.current === -1;
      const isRoofFloor = isDollhouse && activeFloorRef.current === 4;
      const isDormFloor = isDollhouse && activeFloorRef.current === -2;
      const isExtraFloor = isClubFloor || isRoofFloor || isDormFloor;
      const timePhase = resolveTimePhase(snap.settings.dayNightMode);
      const activeFestival = resolveActiveFestival(snap.settings.festivalMode);
      const dollhouseBackdrop = isDollhouse && !isExtraFloor ? getDollhouseBackdropImage(atmo.isNight) : null;
      const clubBackdrop = isClubFloor ? getClubBackdropImage(atmo.isNight) : null;
      const roofBackdrop = isRoofFloor ? getRoofBackdropImage(atmo.isNight) : null;
      const dormBackdrop = isDormFloor ? getDormBackdropImage(atmo.isNight) : null;

      // Sky gradient + twinkling starry night sky
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      if (isClubFloor || isDormFloor) {
        if ((isClubFloor && clubBackdrop) || (isDormFloor && dormBackdrop)) {
          if (atmo.isNight) {
            grad.addColorStop(0, '#25243A');
            grad.addColorStop(1, '#3D354A');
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
      } else if (isRoofFloor && roofBackdrop) {
        if (atmo.isNight) {
          grad.addColorStop(0, '#181C44');
          grad.addColorStop(0.6, '#3D3F73');
          grad.addColorStop(1, '#6C69A2');
        } else {
          grad.addColorStop(0, '#96CDEE');
          grad.addColorStop(0.58, '#DCE6EE');
          grad.addColorStop(1, '#F2E0E8');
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
      let activeSlackerCount = 0;
      let activeLiveCount = 0;
      for (const a of actorsRef.current.values()) {
        if (!a.wantLounge) activeLiveCount += 1;
        if (a.wantLounge && a.antic.phase === 'slacking') {
          activeSlackerCount += 1;
        }
      }
      const slackingCap = isExtraFloor ? 0 : isDollhouse && activeLiveCount > 0 ? 1 : isDollhouse ? 2 : 3;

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
          const freeCandidates = LOUNGE_SEATS.filter((seat) => {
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

      // Tick timed Dorm bedtime reactions (auto wake-to-main after startled jump)
      for (const [key, rx] of dormReactionsRef.current.entries()) {
        const actor = actorsRef.current.get(key);
        if (!actor || !actor.wantLounge) {
          dormReactionsRef.current.delete(key);
          continue;
        }
        if (rx.wakeToMainAt && clockNow >= rx.wakeToMainAt) {
          manualDormSlotsRef.current.delete(key);
          actor.dhFloorLock = 'main';
          actor.dhLastArea = null;
          actor.manualHoldUntil = clockNow + 300_000;
          dormReactionsRef.current.delete(key);
          continue;
        }
        if (clockNow > rx.expiresAt) {
          dormReactionsRef.current.delete(key);
        }
      }

      // Compute strict Zero-Cloning 4-area split (Main / Roof / B1 Club / B2 Dorm)
      const allActors = Array.from(actorsRef.current.values());
      const floorRotation =
        (snap.settings.reducedMotion ? 0 : Math.floor(clockNow / 40000)) + clubShuffleOffsetRef.current;
      const floorSplit = isDollhouse
        ? splitIdleAcrossAreas(
            allActors.map((a) => ({
              key: a.key,
              department: a.department,
              isLive: !a.wantLounge,
              manualFloor: clockNow < a.manualHoldUntil ? a.dhFloorLock : null,
            })),
            floorRotation,
            gatherModeRef.current,
          )
        : null;
      if (floorSplit) {
        const sig = `${floorSplit.mainKeys.size},${floorSplit.roofKeys.size},${floorSplit.clubKeys.size},${floorSplit.dormKeys.size}`;
        if (sig !== lastAreaCountsSigRef.current) {
          lastAreaCountsSigRef.current = sig;
          onAreaCountsChangeRef.current?.({
            main: floorSplit.mainKeys.size,
            roof: floorSplit.roofKeys.size,
            club: floorSplit.clubKeys.size,
            dorm: floorSplit.dormKeys.size,
          });
        }
      }
      visibleFloorKeysRef.current = floorSplit
        ? isClubFloor
          ? floorSplit.clubKeys
          : isRoofFloor
            ? floorSplit.roofKeys
            : isDormFloor
              ? floorSplit.dormKeys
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
        } else {
          expireClubBursts(clubStateRef.current, clockNow);
        }
        for (const actor of allActors) {
          const isBeingGrabbed = gState.active && gState.isDragging && gState.actorKey === actor.key;
          actor.extraSlot = null;
          if (!floorSplit.clubKeys.has(actor.key) || !actor.wantLounge) {
            actor.duelBadge = null;
            continue;
          }
          const place = getClubActorPlacement(clubStateRef.current, actor.key);
          if (!place) continue;
          actor.duelBadge = place.duelBadge;
          actor.dhTargetX = place.x;
          actor.dhTargetY = place.y;
          if (!actor.dhInitialized || actor.dhLastArea !== 'club') {
            actor.dhX = place.x;
            actor.dhY = place.y;
            actor.dhInitialized = true;
            actor.dhLastArea = 'club';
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
      } else if ((isRoofFloor || isDormFloor) && floorSplit) {
        const keySet = isRoofFloor ? floorSplit.roofKeys : floorSplit.dormKeys;
        const slots = isRoofFloor ? ROOF_SLOTS : DORM_SLOTS;
        const manualMap = isRoofFloor ? manualRoofSlotsRef.current : manualDormSlotsRef.current;
        const currArea: DollhouseArea = isRoofFloor ? 'roof' : 'dorm';
        const orderedKeys = Array.from(keySet).sort();
        const slotMap = assignExtraFloorSlots(orderedKeys, slots, manualMap);
        for (const actor of allActors) {
          const isBeingGrabbed = gState.active && gState.isDragging && gState.actorKey === actor.key;
          if (!keySet.has(actor.key) || !actor.wantLounge) {
            actor.extraSlot = null;
            actor.duelBadge = null;
            continue;
          }
          const idx = slotMap.get(actor.key);
          if (idx === undefined) continue;
          const slot = slots[idx];
          actor.extraSlot = slot;
          actor.duelBadge = slot.badge;
          actor.dhTargetX = slot.x;
          actor.dhTargetY = slot.y;
          if (!actor.dhInitialized || actor.dhLastArea !== currArea) {
            actor.dhX = slot.x;
            actor.dhY = slot.y;
            actor.dhInitialized = true;
            actor.dhLastArea = currArea;
            actor.facingLeft = slot.facingLeft;
          } else if (!isBeingGrabbed) {
            const dx = slot.x - actor.dhX;
            const dy = slot.y - actor.dhY;
            if (Math.hypot(dx, dy) > 1.2) {
              const lerp = snap.settings.reducedMotion ? 1 : Math.min(1, dt * 7);
              actor.facingLeft = dx < 0;
              actor.dhX += dx * lerp;
              actor.dhY += dy * lerp;
            } else {
              actor.dhX = slot.x;
              actor.dhY = slot.y;
              actor.facingLeft = slot.facingLeft;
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
          actor.extraSlot = null;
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
            if (!actor.dhInitialized || actor.dhLastArea !== 'main') {
              actor.dhX = targetX;
              actor.dhY = targetY;
              actor.dhInitialized = true;
              actor.dhLastArea = 'main';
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
      } else if (isRoofFloor) {
        renderRoofScene(
          ctx,
          atmo.isNight,
          nowMs,
          snap.settings.reducedMotion,
          roofBackdrop,
          activeLiveCount,
          portalHoverRef.current === 'to_main',
        );
        if (gState.active && gState.isDragging && gState.hoverExtraSlotIdx !== null) {
          const hs = ROOF_SLOTS[gState.hoverExtraSlotIdx];
          if (hs) {
            ctx.save();
            ctx.strokeStyle = '#E07A5F';
            ctx.fillStyle = 'rgba(255, 240, 224, 0.35)';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.ellipse(hs.x, hs.y, 34, 16, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (isDormFloor) {
        const dHover =
          portalHoverRef.current === 'to_main'
            ? 'return'
            : portalHoverRef.current === 'dorm_wardrobe'
              ? 'wardrobe'
              : portalHoverRef.current === 'dorm_souvenir'
                ? 'souvenir'
                : null;
        renderDormScene(
          ctx,
          atmo.isNight,
          nowMs,
          snap.settings.reducedMotion,
          dormBackdrop,
          activeLiveCount,
          dHover,
        );
        if (gState.active && gState.isDragging && gState.hoverExtraSlotIdx !== null) {
          const hs = DORM_SLOTS[gState.hoverExtraSlotIdx];
          if (hs) {
            ctx.save();
            ctx.strokeStyle = '#E07A5F';
            ctx.fillStyle = 'rgba(255, 240, 224, 0.35)';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.ellipse(
              hs.x,
              hs.isSleeping ? hs.y - 30 : hs.y,
              hs.isSleeping ? 46 : 34,
              hs.isSleeping ? 24 : 16,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (isDollhouse) {
        let hqNote: { label: string; isHover: boolean } | null = null;
        hqNoteTargetFloorRef.current = null;
        if (floorSplit) {
          const gmActor = allActors.find((a) => a.rosterId === 'emp-gm');
          const hqOccupied = allActors.some(
            (a) => floorSplit.mainKeys.has(a.key) && a.dhRoomId === 'dh-hq',
          );
          if (gmActor && gmActor.wantLounge && !floorSplit.mainKeys.has(gmActor.key) && !hqOccupied) {
            if (floorSplit.dormKeys.has(gmActor.key)) {
              hqNoteTargetFloorRef.current = -2;
              hqNote = {
                label: `🛏️ ${gmActor.name} 在星梦宿舍午睡 ›`,
                isHover: portalHoverRef.current === 'hq_note',
              };
            } else if (floorSplit.roofKeys.has(gmActor.key)) {
              hqNoteTargetFloorRef.current = 4;
              hqNote = {
                label: `☁️ ${gmActor.name} 在天台花园散心 ›`,
                isHover: portalHoverRef.current === 'hq_note',
              };
            } else if (floorSplit.clubKeys.has(gmActor.key)) {
              hqNoteTargetFloorRef.current = -1;
              hqNote = {
                label: `🎮 ${gmActor.name} 在 B1 潮玩会所 ›`,
                isHover: portalHoverRef.current === 'hq_note',
              };
            }
          }
        }
        renderDollhouseScene(
          ctx,
          timePhase,
          busyRooms,
          nowMs,
          snap.settings.reducedMotion,
          dollhouseBackdrop,
          floorSplit?.clubKeys.size ?? 0,
          portalHoverRef.current === 'to_club',
          hqNote,
          cam.zoom,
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
          return isClubFloor
            ? floorSplit.clubKeys.has(a.key)
            : isRoofFloor
              ? floorSplit.roofKeys.has(a.key)
              : isDormFloor
                ? floorSplit.dormKeys.has(a.key)
                : floorSplit.mainKeys.has(a.key);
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
        const isDraggingPet = gState.active && gState.isDragging && gState.targetKind === 'pet';
        if (isDollhouse) {
          const petMode = isClubFloor ? 'club' : isRoofFloor ? 'roof' : isDormFloor ? 'dorm' : 'main';
          const dhPets = getDollhousePetsState(
            petMode,
            nowMs,
            snap.settings.reducedMotion,
            petPlacementsRef.current,
          );
          latestPetsRef.current = dhPets;
          for (const pet of dhPets) {
            const draggedThisPet = isDraggingPet && gState.petId === pet.def.id;
            const renderPet = draggedThisPet
              ? { ...pet, x: gState.worldX, y: gState.worldY }
              : pet;
            queue.push({
              kind: 'studio_pet',
              depth: draggedThisPet ? 99999 : pet.y + 1000,
              pet: renderPet,
            });
          }
        } else {
          const isoPets = getIsometricPetsState(
            nowMs,
            snap.settings.reducedMotion,
            tileToScreen,
            petPlacementsRef.current,
          );
          latestPetsRef.current = isoPets;
          for (const pet of isoPets) {
            const draggedThisPet = isDraggingPet && gState.petId === pet.def.id;
            const renderPet = draggedThisPet
              ? { ...pet, x: gState.worldX, y: gState.worldY }
              : pet;
            const baseDepth = (pet.isoTx ?? pet.def.isoTile.tx) + (pet.isoTy ?? pet.def.isoTile.ty) + 1.04;
            queue.push({
              kind: 'studio_pet',
              depth: draggedThisPet ? 99999 : baseDepth,
              pet: renderPet,
            });
          }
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

      // Tick autonomous CrossPet pair-chat banter between visible idle peers (100% local, zero tokens)
      const visibleSet = new Set(sortedActors.map((a) => a.key));
      if (pairChatRef.current) {
        const pc = pairChatRef.current;
        const aA = actorsRef.current.get(pc.actorAKey);
        const aB = actorsRef.current.get(pc.actorBKey);
        const invalid =
          clockNow > pc.expiresAt ||
          !aA ||
          !aB ||
          !aA.wantLounge ||
          !aB.wantLounge ||
          !visibleSet.has(aA.key) ||
          !visibleSet.has(aB.key) ||
          aA.antic.phase !== 'none' ||
          aB.antic.phase !== 'none' ||
          dormReactionsRef.current.has(aA.key) ||
          dormReactionsRef.current.has(aB.key) ||
          (gState.active && gState.isDragging && (gState.actorKey === aA.key || gState.actorKey === aB.key));
        if (invalid) {
          pairChatRef.current = null;
        } else {
          const pA = getActorDrawPos(aA);
          const pB = getActorDrawPos(aB);
          if (!aA.extraSlot?.isSleeping && aA.path.length === 0) {
            aA.facingLeft = pB.x < pA.x;
          }
          if (!aB.extraSlot?.isSleeping && aB.path.length === 0) {
            aB.facingLeft = pA.x < pB.x;
          }
        }
      } else if (!snap.settings.reducedMotion && clockNow >= nextPairChatAtRef.current) {
        const chatPool = sortedActors
          .filter(
            (a) =>
              a.wantLounge &&
              a.rosterId &&
              a.antic.phase === 'none' &&
              !a.extraSlot?.isSleeping &&
              !dormReactionsRef.current.has(a.key) &&
              !(gState.active && gState.isDragging && gState.actorKey === a.key),
          )
          .map((a) => ({
            key: a.key,
            name: a.name,
            crosspetId: (a.appearance.crosspetId ?? 'doubao') as CrossPetCharacterId,
          }));
        const picked = pickRandomChatPair(chatPool);
        if (picked) {
          const started = startPairChat(picked[0], picked[1], clockNow);
          if (started) {
            pairChatRef.current = started;
            nextPairChatAtRef.current = started.expiresAt + 16000 + Math.random() * 10000;
          } else {
            nextPairChatAtRef.current = clockNow + 10000;
          }
        } else {
          nextPairChatAtRef.current = clockNow + 9000;
        }
      }

      const getActorPairChatRender = (
        a: ActorRuntime,
      ): { bubbleText: string | null; poseOverride: import('./crosspet-sprites.js').CrossPetPose } | null => {
        const pc = pairChatRef.current;
        if (!pc || !a.wantLounge || a.extraSlot?.isSleeping) return null;
        if (a.key !== pc.actorAKey && a.key !== pc.actorBKey) return null;
        const own = getPairChatDisplayForActor(pc, a.key, clockNow);
        if (own) {
          return { bubbleText: own.bubbleText, poseOverride: own.pose };
        }
        const listenPose = getPairChatPartnerPose(pc, a.key, a.appearance.crosspetId ?? 'doubao', clockNow);
        return listenPose ? { bubbleText: null, poseOverride: listenPose } : null;
      };

      const spriteH = isDollhouse ? 84 : 60;
      const sel = selectedRef.current;
      const cachedClubMotion = new Map<string, ReturnType<typeof computeClubActorMotion>>();
      const cachedAnticRender = new Map<string, ActorLoungeRenderState | null>();
      const cachedPairChat = new Map<
        string,
        { bubbleText: string | null; poseOverride: import('./crosspet-sprites.js').CrossPetPose } | null
      >();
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
          const pTreat = petTreatRef.current.get(node.pet.def.id) ?? null;
          const isPetDragged =
            gState.active && gState.isDragging && gState.targetKind === 'pet' && gState.petId === node.pet.def.id;
          renderStudioPetSprite(
            ctx,
            node.pet,
            clockNow,
            snap.settings.reducedMotion,
            pInfo?.pettedUntil ?? 0,
            pInfo?.bubble ?? null,
            isPetDragged
              ? {
                  active: true,
                  swingRad: gState.swingRad,
                  liftPx: 22,
                  dizzy: gState.dizzy,
                  bubbleText: getPetGrabBubble(node.pet.def, gState.dizzy),
                }
              : null,
            pTreat,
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
          const dormRx = dormReactionsRef.current.get(a.key);
          const clubMotion =
            isClubFloor && !isDragged
              ? computeClubActorMotion(clubStateRef.current, a.key, nowMs, snap.settings.reducedMotion, clockNow)
              : (isRoofFloor || isDormFloor) && !isDragged && a.extraSlot
                ? computeExtraFloorMotion(a.extraSlot, nowMs, a.phaseOffsetMs, snap.settings.reducedMotion, {
                    isHovered: hoveredKeyRef.current === a.key && !gState.active,
                    dormReaction: dormRx
                      ? {
                          kind: dormRx.kind,
                          elapsedMs: Math.max(0, clockNow - dormRx.startedAt),
                          bubbleText: dormRx.bubbleText,
                        }
                      : null,
                  })
                : null;
          cachedClubMotion.set(a.key, clubMotion);
          const anticRender = isExtraFloor ? null : getActorAnticRender(a);
          cachedAnticRender.set(a.key, anticRender);
          const pairChatRender = getActorPairChatRender(a);
          cachedPairChat.set(a.key, pairChatRender);
          const actorHeight =
            clubMotion?.spriteHeight ?? (isExtraFloor ? 76 : isDollhouse ? (a.isLiveBound ? 82 : 72) : 60);
          renderChibiCharacter(ctx, {
            x: pos.x,
            y: pos.y,
            name: a.name,
            appearance: a.appearance,
            avatarStyle: snap.settings.avatarStyle,
            spriteHeight: actorHeight,
            facingLeft: a.facingLeft,
            isTopExecutive: a.rosterId === 'emp-gm',
            isStandbyDim: isDollhouse && !isExtraFloor && !a.isLiveBound,
            duelBadge: isExtraFloor ? a.duelBadge : null,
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
            loungeAntic: anticRender,
            pairChat: pairChatRender,
            festivalPose: activeFestival?.pose ?? null,
            grabState: isDragged
              ? {
                  active: true,
                  swingRad: gState.swingRad,
                  liftPx: 24,
                  dizzy: gState.dizzy,
                  bubbleText: gState.dizzy
                    ? gState.dizzyBubble || '😵 老板别晃啦要晕船了！'
                    : gState.grabBubble || `👐 拎起 ${a.name} 中…`,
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
          clockNow,
        );
      }

      // Pass 3: Post-depth overlay — collaboration arcs, whip supervision scene, overhead badges & nameplates
      const actorByAgentId = new Map<string, ActorRuntime>();
      for (const a of sortedActors) {
        if (a.agentId) actorByAgentId.set(a.agentId, a);
      }
      ctx.save();
      for (const actor of sortedActors) {
        if (!actor.parentId) continue;
        const parentActor = actorByAgentId.get(actor.parentId);
        if (!parentActor || (!actor.isLiveBound && !parentActor.isLiveBound)) continue;
        const pPos = getActorDrawPos(parentActor);
        const aPos = getActorDrawPos(actor);
        const x0 = pPos.x;
        const y0 = pPos.y - 26;
        const x2 = aPos.x;
        const y2 = aPos.y - 26;
        const cx = (x0 + x2) / 2;
        const cy = Math.min(y0, y2) - 46;
        const arcColor =
          actor.workState === 'awaiting_approval'
            ? 'rgba(233, 168, 59, 0.85)'
            : actor.workState === 'error'
              ? 'rgba(224, 100, 80, 0.85)'
              : 'rgba(91, 142, 125, 0.78)';
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();

        if (!snap.settings.reducedMotion && !snap.settings.lowPerformanceMode) {
          const t = ((nowMs * 0.00055) + actor.phaseOffsetMs * 0.001) % 1;
          const inv = 1 - t;
          const px = inv * inv * x0 + 2 * inv * t * cx + t * t * x2;
          const py = inv * inv * y0 + 2 * inv * t * cy + t * t * y2;
          ctx.setLineDash([]);
          ctx.fillStyle = arcColor;
          ctx.beginPath();
          ctx.arc(px, py, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft warm chat arc connecting two idle peers currently in pair-chat banter
      if (pairChatRef.current) {
        const pc = pairChatRef.current;
        const aA = sortedActors.find((a) => a.key === pc.actorAKey);
        const aB = sortedActors.find((a) => a.key === pc.actorBKey);
        if (aA && aB) {
          const pA = getActorDrawPos(aA);
          const pB = getActorDrawPos(aB);
          const cx = (pA.x + pB.x) / 2;
          const cy = Math.min(pA.y, pB.y) - 52;
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = 'rgba(224, 122, 95, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y - 28);
          ctx.quadraticCurveTo(cx, cy, pB.x, pB.y - 28);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (!isExtraFloor) {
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
        if (isDollhouse && !isExtraFloor && a.dhRoomId) {
          const room = getDollhouseRoomById(a.dhRoomId);
          if (room) {
            labelOffsetY = Math.min(labelOffsetY, Math.max(0, room.y + room.h - 24 - pos.y));
          }
        }
        placedLabels.push({ x: pos.x, y: pos.y + labelOffsetY });

        const clubMotion = cachedClubMotion.get(a.key) ?? null;
        const anticRender = cachedAnticRender.get(a.key) ?? null;
        const pairChatRender = cachedPairChat.get(a.key) ?? null;
        const overlayHeight =
          clubMotion?.spriteHeight ?? (isExtraFloor ? 76 : isDollhouse ? (a.isLiveBound ? 82 : 72) : spriteH);
        renderCharacterOverlay(ctx, {
          x: pos.x,
          y: pos.y,
          name: a.name,
          appearance: a.appearance,
          avatarStyle: snap.settings.avatarStyle,
          spriteHeight: overlayHeight,
          facingLeft: a.facingLeft,
          isTopExecutive: a.rosterId === 'emp-gm',
          isStandbyDim: isDollhouse && !isExtraFloor && !a.isLiveBound,
          duelBadge: isExtraFloor ? a.duelBadge : null,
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
          loungeAntic: anticRender,
          pairChat: pairChatRender,
          festivalPose: activeFestival?.pose ?? null,
          grabState: isDragged
            ? {
                active: true,
                swingRad: gState.swingRad,
                liftPx: 24,
                dizzy: gState.dizzy,
                bubbleText: gState.dizzy
                  ? gState.dizzyBubble || '😵 老板别晃啦要晕船了！'
                  : gState.grabBubble || `👐 拎起 ${a.name} 中…`,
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

      // Weather, Festival & Confetti particles (skipped in low-performance mode)
      if (!snap.settings.lowPerformanceMode && !snap.settings.reducedMotion) {
        renderWeather(ctx, snap.settings.weather, weatherRef.current, viewW, viewH, dt);
      }
      if (!snap.settings.lowPerformanceMode && activeFestival) {
        renderFestivalDecor(ctx, activeFestival, viewW, viewH, nowMs, snap.settings.reducedMotion);
      }
      if (confettiRef.current.length > 0) {
        confettiRef.current = renderConfetti(ctx, confettiRef.current, dt);
      }

      // Soft camera shutter flash after exporting a PNG snapshot
      if (flashUntilRef.current > nowMs) {
        const remain = (flashUntilRef.current - nowMs) / 260;
        ctx.save();
        ctx.fillStyle = `rgba(255, 252, 245, ${Math.min(0.55, remain * 0.55)})`;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
    });
  }, [pace, snapshot.settings.lowPerformanceMode]);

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
    const isDormFloor = isDollhouse && activeFloorRef.current === -2;
    const baseHalfW = isDollhouse ? 38 : 30;
    const baseTopH = isDollhouse ? 88 : 64;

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
      const isBedSleeper = isDormFloor && Boolean(actor.extraSlot?.isSleeping);
      const actorHalfW = isBedSleeper ? 46 : baseHalfW;
      const actorTopH = isBedSleeper ? 102 : baseTopH;
      const actorBottomPad = isBedSleeper ? 14 : 18;
      if (
        world.worldX >= ax - actorHalfW &&
        world.worldX <= ax + actorHalfW &&
        world.worldY >= ay - actorTopH &&
        world.worldY <= ay + actorBottomPad
      ) {
        return actor;
      }
    }
    return null;
  };

  // Pointer pan / idle-actor grab-and-drag / cursor-centered zoom / click hit-testing
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (grabRef.current.active || dragRef.current.active) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const hit = hitTestActorAtClientPos(e.clientX, e.clientY);
    const world = clientToWorldPos(e.clientX, e.clientY);
    const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';

    if (hit && hit.wantLounge && hit.rosterId && world) {
      dormReactionsRef.current.delete(hit.key);
      if (
        pairChatRef.current &&
        (pairChatRef.current.actorAKey === hit.key || pairChatRef.current.actorBKey === hit.key)
      ) {
        pairChatRef.current = null;
      }
      const grabLine = pickCrossPetLine(
        hit.appearance.crosspetId,
        ['float', 'surprised', 'idle'],
        `拎起 ${hit.name} 中…`,
      );
      const dizzyLine = pickCrossPetLine(
        hit.appearance.crosspetId,
        ['dizzy', 'puffed', 'annoyed'],
        '老板别晃啦要晕船了！',
      );
      grabRef.current = {
        active: true,
        isDragging: false,
        pointerId: e.pointerId,
        targetKind: 'actor',
        actorKey: hit.key,
        petId: null,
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
        grabBubble: formatVoicedBubble('👐', grabLine),
        dizzyBubble: formatVoicedBubble('😵', dizzyLine),
        hoverRoomId: null,
        hoverExtraSlotIdx: null,
        hoverDropFloor: null,
        hoverTile: null,
      };
      return;
    }

    if (
      !hit &&
      world &&
      snapshotRef.current.settings.showPet &&
      snapshotRef.current.settings.showDecorProps
    ) {
      const petHit = hitTestDollhousePets(latestPetsRef.current, world.worldX, world.worldY);
      if (petHit) {
        grabRef.current = {
          active: true,
          isDragging: false,
          pointerId: e.pointerId,
          targetKind: 'pet',
          actorKey: null,
          petId: petHit.def.id,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastVxSign: 0,
          lastTime: performance.now(),
          worldX: petHit.x,
          worldY: petHit.y,
          swingRad: 0,
          shakeEnergy: 0,
          dizzy: false,
          grabBubble: '',
          dizzyBubble: '',
          hoverRoomId: null,
          hoverExtraSlotIdx: null,
          hoverDropFloor: null,
          hoverTile: null,
        };
        return;
      }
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
      const isPetTarget = g.targetKind === 'pet';
      const actor = !isPetTarget && g.actorKey ? actorsRef.current.get(g.actorKey) : undefined;
      const petDef = isPetTarget && g.petId ? STUDIO_PETS.find((p) => p.id === g.petId) : undefined;
      if (!g.isDragging && dist >= 6 && (actor || petDef)) {
        g.isDragging = true;
        if (actor) {
          clearAnticOnLiveBind(actorsRef.current, actor.key);
          actor.path = [];
          onIdleSelectRef.current?.(null);
          onPetSelectRef.current?.(null);
          onGrabbingChangeRef.current?.({ actorKey: actor.key, actorName: actor.name, hoverDropFloor: null });
        } else if (petDef) {
          onIdleSelectRef.current?.(null);
          onPetSelectRef.current?.(null);
          onGrabbingChangeRef.current?.({ actorKey: `pet:${petDef.id}`, actorName: petDef.name, hoverDropFloor: null });
        }
        studioAudio.playTone('grab');
        e.currentTarget.style.cursor = 'grabbing';
      }
      if (g.isDragging) {
        const dropEl =
          e.clientX < 180 && typeof document.elementsFromPoint === 'function'
            ? document
                .elementsFromPoint(e.clientX, e.clientY)
                .find((el) => el.closest?.('[data-drop-floor]'))
                ?.closest('[data-drop-floor]')
            : null;
        const hoverDropFloor = dropEl?.getAttribute('data-drop-floor') ?? null;
        if ((actor || petDef) && hoverDropFloor !== g.hoverDropFloor) {
          g.hoverDropFloor = hoverDropFloor;
          onGrabbingChangeRef.current?.({
            actorKey: actor ? actor.key : `pet:${petDef!.id}`,
            actorName: actor ? actor.name : petDef!.name,
            hoverDropFloor,
          });
        }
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
          const isRoofFloor = isDollhouse && activeFloorRef.current === 4;
          const isDormFloor = isDollhouse && activeFloorRef.current === -2;
          if (hoverDropFloor) {
            g.hoverRoomId = null;
            g.hoverExtraSlotIdx = null;
            g.hoverTile = null;
          } else if (isClubFloor) {
            g.hoverRoomId = hitTestClubRoom(world.worldX, world.worldY)?.id ?? null;
            g.hoverExtraSlotIdx = null;
            g.hoverTile = null;
          } else if (!isPetTarget && (isRoofFloor || isDormFloor)) {
            g.hoverRoomId = null;
            g.hoverExtraSlotIdx = hitTestExtraFloorSlot(
              isRoofFloor ? ROOF_SLOTS : DORM_SLOTS,
              world.worldX,
              world.worldY,
            );
            g.hoverTile = null;
          } else if (isDollhouse && !isRoofFloor && !isDormFloor) {
            g.hoverRoomId = hitTestDollhouseRoom(world.worldX, world.worldY)?.id ?? null;
            g.hoverExtraSlotIdx = null;
            g.hoverTile = null;
          } else if (!isDollhouse) {
            const raw = screenToTile(world.worldX, world.worldY);
            g.hoverTile = findNearestWalkable(Math.round(raw.x), Math.round(raw.y), BLOCKED_SET);
            g.hoverRoomId = null;
            g.hoverExtraSlotIdx = null;
          } else {
            g.hoverRoomId = null;
            g.hoverExtraSlotIdx = null;
            g.hoverTile = null;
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
    const currFloorHover = activeFloorRef.current;

    // Prioritize top return portals, then actors (so Dorm wardrobe/souvenir fixtures never swallow clicks on nearby employees)
    if (isDollhouseHover && worldHover) {
      if (currFloorHover === -1 && hitTestClubReturnPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'to_main';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
      if (currFloorHover === 4 && hitTestRoofReturnPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'to_main';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
      if (currFloorHover === -2 && hitTestDormReturnPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'to_main';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
      if (
        currFloorHover >= 0 &&
        currFloorHover <= 3 &&
        hitTestDollhouseClubPortal(worldHover.worldX, worldHover.worldY)
      ) {
        portalHoverRef.current = 'to_club';
        hoveredKeyRef.current = null;
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
    }

    const hovered = hitTestActorAtClientPos(e.clientX, e.clientY);
    hoveredKeyRef.current = hovered?.key ?? null;
    if (hovered) {
      portalHoverRef.current = null;
      e.currentTarget.style.cursor = hovered.wantLounge ? 'grab' : 'pointer';
      return;
    }

    if (isDollhouseHover && worldHover && currFloorHover === -2) {
      if (hitTestDormWardrobePortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'dorm_wardrobe';
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
      if (hitTestDormSouvenirPortal(worldHover.worldX, worldHover.worldY)) {
        portalHoverRef.current = 'dorm_souvenir';
        e.currentTarget.style.cursor = 'pointer';
        return;
      }
    }
    if (
      isDollhouseHover &&
      worldHover &&
      currFloorHover >= 0 &&
      currFloorHover <= 3 &&
      hqNoteTargetFloorRef.current !== null &&
      hitTestDollhouseHqNote(worldHover.worldX, worldHover.worldY)
    ) {
      portalHoverRef.current = 'hq_note';
      e.currentTarget.style.cursor = 'pointer';
      return;
    }
    portalHoverRef.current = null;

    if (worldHover && hitTestDollhousePets(latestPetsRef.current, worldHover.worldX, worldHover.worldY)) {
      e.currentTarget.style.cursor = 'grab';
    } else {
      e.currentTarget.style.cursor = '';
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
      g.targetKind = null;
      g.actorKey = null;
      g.petId = null;
      g.hoverExtraSlotIdx = null;
      g.hoverDropFloor = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);

      if (snapshotGrab.targetKind === 'pet' && snapshotGrab.petId) {
        const petDef = STUDIO_PETS.find((p) => p.id === snapshotGrab.petId);
        const now = Date.now();
        const isDemo = snapshotRef.current.isDemo;
        const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
        const currFloor = activeFloorRef.current;
        const currArea: PetArea =
          currFloor === -1 ? 'club' : currFloor === 4 ? 'roof' : currFloor === -2 ? 'dorm' : 'main';

        if (!wasDragging) {
          if (petDef) {
            const line = pickPetHappyLine(petDef);
            petInteractRef.current.set(petDef.id, {
              pettedUntil: now + 2600,
              bubble: line,
            });
            studioAudio.playTone('coax');
            onEarnSouvenirRef.current?.('pet');
            onIdleSelectRef.current?.(null);
            onSelect(null);
            onPetSelectRef.current?.(buildPetSelection(petDef.id, currArea));
            onClubEventRef.current?.(`🐾 ${petDef.name}：${line}`);
          }
          e.currentTarget.style.cursor = 'grab';
          return;
        }

        onGrabbingChangeRef.current?.(null);
        if (petDef) {
          const dropEl =
            typeof document.elementsFromPoint === 'function'
              ? document
                  .elementsFromPoint(e.clientX, e.clientY)
                  .find((el) => el.closest?.('[data-drop-floor]'))
                  ?.closest('[data-drop-floor]')
              : null;
          const dropTarget = dropEl?.getAttribute('data-drop-floor');
          if (isDollhouse && dropTarget) {
            const petFloorTargets: Record<string, { area: PetArea; roomId?: string; label: string }> = {
              roof: { area: 'roof', label: '☁️ 星愿天台花园' },
              club: { area: 'club', label: '🎮 B1 潮玩会所' },
              dorm: { area: 'dorm', label: '🛏️ B2 星梦宿舍' },
              main: { area: 'main', label: '🏛️ 主楼' },
              '3': { area: 'main', roomId: 'dh-hq', label: '3F 总指挥室 HQ' },
              '2': { area: 'main', roomId: 'dh-eng', label: '2F 软件开发' },
              '1': { area: 'main', roomId: 'dh-lounge', label: '1F 休息区' },
            };
            const dest = petFloorTargets[dropTarget];
            if (dest) {
              let destX: number;
              let destY: number;
              if (dest.roomId) {
                const room = getDollhouseRoomById(dest.roomId) ?? getDollhouseRoomForDepartment('lounge');
                const safe = clampPetDropPosition('main', room.x + room.w / 2, room.y + room.h - 22, room);
                destX = safe.x;
                destY = safe.y;
              } else {
                const defPos = getDefaultPetFloorPos(petDef, dest.area);
                destX = defPos.baseX;
                destY = defPos.baseY;
              }
              const placement: PetPlacement = {
                ...(petPlacementsRef.current.get(petDef.id) ?? { petId: petDef.id }),
                petId: petDef.id,
                dhArea: dest.area,
                dhX: destX,
                dhY: destY,
                dhPatrolX: 16,
                areaLabel: dest.label,
              };
              petPlacementsRef.current.set(petDef.id, placement);
              savePetPlacements(petPlacementsRef.current, isDemo);
              onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
              petInteractRef.current.set(petDef.id, {
                pettedUntil: now + 2600,
                bubble: snapshotGrab.dizzy ? '😵 转晕落地，晃了晃小脑袋！' : `🐾 来到「${dest.label}」啦～`,
              });
              onEarnSouvenirRef.current?.('pet_carrier');
              studioAudio.playTone('drop');
              onClubEventRef.current?.(`🐾 已把 ${petDef.name} 抱到「${dest.label}」啦！`);
              e.currentTarget.style.cursor = 'grab';
              return;
            }
          }

          let landX = snapshotGrab.worldX;
          let landY = snapshotGrab.worldY;
          let areaLabel = isDollhouse ? getPetAreaLabel(currArea) : '自定义位置';
          if (isDollhouse) {
            const hitRoom = currArea === 'main' ? hitTestDollhouseRoom(landX, landY) : null;
            const safe = clampPetDropPosition(currArea, landX, landY, hitRoom);
            landX = safe.x;
            landY = safe.y;
            if (hitRoom) areaLabel = hitRoom.label;
            const placement: PetPlacement = {
              ...(petPlacementsRef.current.get(petDef.id) ?? { petId: petDef.id }),
              petId: petDef.id,
              dhArea: currArea,
              dhX: safe.x,
              dhY: safe.y,
              dhPatrolX: 14,
              areaLabel,
            };
            petPlacementsRef.current.set(petDef.id, placement);
            savePetPlacements(petPlacementsRef.current, isDemo);
            onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
          } else {
            const raw = screenToTile(landX, landY);
            const safe = findNearestWalkable(Math.round(raw.x), Math.round(raw.y), BLOCKED_SET) ?? {
              tx: Math.round(petDef.isoTile.tx),
              ty: Math.round(petDef.isoTile.ty),
            };
            const scr = tileToScreen(safe.tx, safe.ty);
            landX = scr.x;
            landY = scr.y;
            const placement: PetPlacement = {
              ...(petPlacementsRef.current.get(petDef.id) ?? { petId: petDef.id }),
              petId: petDef.id,
              isoTx: safe.tx,
              isoTy: safe.ty,
              areaLabel,
            };
            petPlacementsRef.current.set(petDef.id, placement);
            savePetPlacements(petPlacementsRef.current, isDemo);
            onMovedPetsCountChangeRef.current?.(petPlacementsRef.current.size);
          }

          // Companion easter egg: detect nearest visible actor within 95px
          const vis = visibleFloorKeysRef.current;
          let nearestActor: ActorRuntime | null = null;
          let nearestDist = 95;
          for (const candidate of actorsRef.current.values()) {
            if (isDollhouse && vis && !vis.has(candidate.key)) continue;
            const ax = isDollhouse ? candidate.dhX : candidate.screenX;
            const ay = isDollhouse ? candidate.dhY : candidate.screenY;
            const d = Math.hypot(ax - landX, ay - landY);
            if (d <= nearestDist) {
              nearestDist = d;
              nearestActor = candidate;
            }
          }

          let bubble: string;
          if (nearestActor && !nearestActor.wantLounge) {
            bubble = `🐾 来给 ${nearestActor.name} 陪班加油啦！`;
          } else if (nearestActor && isDollhouse && currArea === 'dorm' && nearestActor.extraSlot?.isSleeping) {
            bubble = `💤 蜷在 ${nearestActor.name} 床边一起打盹～`;
          } else if (snapshotGrab.dizzy) {
            bubble = '😵 转晕落地，晃了晃小脑袋！';
          } else {
            bubble = pickPetHappyLine(petDef);
          }
          petInteractRef.current.set(petDef.id, {
            pettedUntil: now + 2800,
            bubble,
          });
          onEarnSouvenirRef.current?.('pet_carrier');
          studioAudio.playTone('drop');
          onClubEventRef.current?.(`🐾 ${petDef.name}：${bubble}`);
        }
        e.currentTarget.style.cursor = 'grab';
        return;
      }

      if (wasDragging) {
        onGrabbingChangeRef.current?.(null);
        const actor = snapshotGrab.actorKey ? actorsRef.current.get(snapshotGrab.actorKey) : undefined;
        if (actor && actor.wantLounge) {
          const now = Date.now();
          const isDollhouse = (snapshotRef.current.settings.sceneMode ?? 'isometric') === 'dollhouse';
          const currFloor = activeFloorRef.current;
          const isClubFloor = isDollhouse && currFloor === -1;
          const isRoofFloor = isDollhouse && currFloor === 4;
          const isDormFloor = isDollhouse && currFloor === -2;
          const currArea: DollhouseArea = isClubFloor
            ? 'club'
            : isRoofFloor
              ? 'roof'
              : isDormFloor
                ? 'dorm'
                : 'main';

          // Check cross-floor drag drop onto left navigation floor buttons
          const dropEl =
            typeof document.elementsFromPoint === 'function'
              ? document
                  .elementsFromPoint(e.clientX, e.clientY)
                  .find((el) => el.closest?.('[data-drop-floor]'))
                  ?.closest('[data-drop-floor]')
              : null;
          const dropTarget = dropEl?.getAttribute('data-drop-floor');
          if (isDollhouse && dropTarget) {
            const areaLabels: Record<string, { area: DollhouseArea; roomId?: string; label: string }> = {
              roof: { area: 'roof', label: '☁️ 星愿天台花园' },
              club: { area: 'club', label: '🎮 B1 潮玩会所' },
              dorm: { area: 'dorm', label: '🛏️ B2 星梦宿舍' },
              main: { area: 'main', label: '🏛️ 主楼工位' },
              '3': { area: 'main', roomId: 'dh-hq', label: '3F 主楼' },
              '2': { area: 'main', roomId: 'dh-eng', label: '2F 主楼' },
              '1': { area: 'main', roomId: 'dh-lounge', label: '1F 主楼' },
            };
            const dest = areaLabels[dropTarget];
            if (dest && (dest.area !== currArea || dest.roomId)) {
              const liveOccupiedInDest =
                dest.roomId &&
                Array.from(actorsRef.current.values()).some(
                  (other) => other.key !== actor.key && !other.wantLounge && other.dhRoomId === dest.roomId,
                );
              manualClubOverridesRef.current.delete(actor.key);
              manualRoofSlotsRef.current.delete(actor.key);
              manualDormSlotsRef.current.delete(actor.key);
              clubStateRef.current.lastParticipantSig = '';
              actor.dhFloorLock = dest.area;
              actor.dhLastArea = null;
              if (dest.roomId) {
                actor.dhRoomId = liveOccupiedInDest ? 'dh-lounge' : dest.roomId;
              }
              actor.manualHoldUntil = now + 300_000;
              onEarnSouvenirRef.current?.('move');
              studioAudio.playTone('drop');
              onClubEventRef.current?.(
                liveOccupiedInDest
                  ? `ℹ️ 「${dest.label}」正在真实工作中，已将 ${actor.name} 安排到 1F 休息区待命～`
                  : `🪽 已将 ${actor.name} 送往「${dest.label}」（保留 5 分钟）`,
              );
              e.currentTarget.style.cursor = 'grab';
              return;
            }
          }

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
            actor.dhLastArea = 'club';
          } else if (isRoofFloor || isDormFloor) {
            const slots = isRoofFloor ? ROOF_SLOTS : DORM_SLOTS;
            const manualMap = isRoofFloor ? manualRoofSlotsRef.current : manualDormSlotsRef.current;
            const targetIdx = hitTestExtraFloorSlot(slots, snapshotGrab.worldX, snapshotGrab.worldY);
            // Evict any other actor previously pinned to the exact same slot
            for (const [otherKey, otherIdx] of manualMap.entries()) {
              if (otherKey !== actor.key && otherIdx === targetIdx) {
                manualMap.delete(otherKey);
              }
            }
            manualMap.set(actor.key, targetIdx);
            const targetSlot = slots[targetIdx];
            actor.dhFloorLock = currArea;
            actor.dhLastArea = currArea;
            actor.dhX = targetSlot.x;
            actor.dhY = targetSlot.y;
            actor.dhTargetX = targetSlot.x;
            actor.dhTargetY = targetSlot.y;
            actor.dhInitialized = true;
            actor.facingLeft = targetSlot.facingLeft;
            actor.manualHoldUntil = now + 300_000;
            onClubEventRef.current?.(
              snapshotGrab.dizzy
                ? `😵 ${actor.name}：晃晕啦，先在「${targetSlot.badge}」歇会儿！`
                : `${isRoofFloor ? '☁️' : '🛏️'} ${actor.name} 已换到「${targetSlot.badge}」`,
            );
          } else if (isDollhouse) {
            const rawRoom =
              hitTestDollhouseRoom(snapshotGrab.worldX, snapshotGrab.worldY) ??
              getDollhouseRoomForDepartment('lounge');
            const liveOccupied = Array.from(actorsRef.current.values()).some(
              (other) => other.key !== actor.key && !other.wantLounge && other.dhRoomId === rawRoom.id,
            );
            const dropRoom = liveOccupied ? getDollhouseRoomForDepartment('lounge') : rawRoom;
            actor.dhRoomId = dropRoom.id;
            actor.dhFloorLock = 'main';
            actor.dhLastArea = 'main';
            manualClubOverridesRef.current.delete(actor.key);
            manualRoofSlotsRef.current.delete(actor.key);
            manualDormSlotsRef.current.delete(actor.key);
            actor.dhX = snapshotGrab.worldX;
            actor.dhY = snapshotGrab.worldY;
            actor.dhInitialized = true;
            actor.manualHoldUntil = now + 300_000;
            actor.antic = {
              phase: 'caught',
              startedAt: now,
              expiresAt: now + 2000,
              bubbleText: liveOccupied
                ? `ℹ️ 「${rawRoom.label}」工作中，先回休息区待命！`
                : snapshotGrab.dizzy
                  ? `😵 ${actor.name}：老板晃得我好晕！`
                  : `✨ ${actor.name} 搬进「${dropRoom.label}」啦`,
              partnerKey: null,
            };
            if (liveOccupied) {
              onClubEventRef.current?.(
                `ℹ️ 「${rawRoom.label}」正有员工真实工作中，已将 ${actor.name} 安排到 1F 休息区待命～`,
              );
            }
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
          onEarnSouvenirRef.current?.('move');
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
    const currFloorClick = activeFloorRef.current;
    if (isDollhouseClick && worldClick) {
      if (currFloorClick === -1 && hitTestClubReturnPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(0);
        return;
      }
      if (currFloorClick === 4 && hitTestRoofReturnPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(0);
        return;
      }
      if (currFloorClick === -2 && hitTestDormReturnPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(0);
        return;
      }
      if (
        currFloorClick >= 0 &&
        currFloorClick <= 3 &&
        hitTestDollhouseClubPortal(worldClick.worldX, worldClick.worldY)
      ) {
        studioAudio.playTone('click');
        onIdleSelectRef.current?.(null);
        onRequestFloorRef.current?.(-1);
        return;
      }
    }

    const hit = hitTestActorAtClientPos(e.clientX, e.clientY);

    if (!hit && isDollhouseClick && worldClick && currFloorClick === -2) {
      if (hitTestDormWardrobePortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onOpenModalRequestRef.current?.('customize');
        return;
      }
      if (hitTestDormSouvenirPortal(worldClick.worldX, worldClick.worldY)) {
        studioAudio.playTone('click');
        onOpenModalRequestRef.current?.('souvenirs');
        return;
      }
    }

    if (
      !hit &&
      isDollhouseClick &&
      worldClick &&
      currFloorClick >= 0 &&
      currFloorClick <= 3 &&
      hqNoteTargetFloorRef.current !== null &&
      hitTestDollhouseHqNote(worldClick.worldX, worldClick.worldY)
    ) {
      studioAudio.playTone('click');
      onIdleSelectRef.current?.(null);
      onRequestFloorRef.current?.(hqNoteTargetFloorRef.current);
      return;
    }

    if (hit && hit.wantLounge && hit.rosterId) {
      const now = Date.now();
      const isExtraFloorClick =
        isDollhouseClick && (currFloorClick === -1 || currFloorClick === 4 || currFloorClick === -2);
      const isSleepingInDorm =
        isDollhouseClick && currFloorClick === -2 && Boolean(hit.extraSlot?.isSleeping);
      const wasSlacking = !isExtraFloorClick && hit.antic.phase === 'slacking';
      const caughtKind = hit.antic.slackingKind;
      if (wasSlacking) {
        hit.antic = startCaughtAntic(now, hit.name, true, hit.appearance.crosspetId);
        hit.path = [];
        hit.nextSlackAt = now + 16000;
        studioAudio.playTone('alert');
        onAnticTriggeredRef.current?.({
          kind: 'catch',
          actorName: hit.name,
          targetCrosspetId: hit.appearance.crosspetId,
          slackingKind: caughtKind,
          message: `🕵️ 抓包 ${hit.name}：「${hit.antic.bubbleText.replace(/^❗\s*/, '')}」`,
        });
      } else if (isSleepingInDorm) {
        const sleepLine = pickCrossPetLine(
          hit.appearance.crosspetId,
          ['sleeping', 'yawn', 'tired'],
          '再睡五分钟，就五分钟……',
        );
        studioAudio.playTone('click');
        onAnticTriggeredRef.current?.({
          kind: 'catch',
          actorName: hit.name,
          targetCrosspetId: hit.appearance.crosspetId,
          slackingKind: 'nap',
          isDormBed: true,
          message: `「${sleepLine}」`,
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
      onPetSelectRef.current?.(null);
      onIdleSelectRef.current?.({
        key: hit.key,
        rosterId: hit.rosterId,
        name: hit.name,
        crosspetId: hit.appearance.crosspetId,
        phase: hit.antic.phase,
        bubbleText: hit.antic.bubbleText,
        supervisorPreviewName: supPreview?.name ?? null,
        heartTip: Boolean(supPreview?.heartTip),
        isSleepingInDorm,
      });
    } else if (hit) {
      studioAudio.playTone('click');
      onIdleSelectRef.current?.(null);
      onPetSelectRef.current?.(null);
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
        onEarnSouvenirRef.current?.('pet');
        onIdleSelectRef.current?.(null);
        onSelect(null);
        onPetSelectRef.current?.(buildPetSelection(petHit.def.id));
        onClubEventRef.current?.(`🐾 ${petHit.def.name}：${line}`);
      } else {
        onIdleSelectRef.current?.(null);
        onPetSelectRef.current?.(null);
        onSelect(null);
      }
    } else {
      onIdleSelectRef.current?.(null);
      onPetSelectRef.current?.(null);
      onSelect(null);
    }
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
        grabRef.current.targetKind = null;
        grabRef.current.actorKey = null;
        grabRef.current.petId = null;
        grabRef.current.hoverExtraSlotIdx = null;
        grabRef.current.hoverDropFloor = null;
        onGrabbingChangeRef.current?.(null);
      }}
      onPointerLeave={() => {
        hoveredKeyRef.current = null;
      }}
    />
  );
};
