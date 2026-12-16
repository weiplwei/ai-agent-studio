import React, { useEffect, useRef } from 'react';
import type { AgentInstance, AgentWorkState, AvatarAppearance, DepartmentId, RosterEmployee, StudioSnapshot } from '@studio/shared';
import {
  FURNITURE,
  GLASS_PARTITIONS,
  ROOMS,
  SEAT_ANCHORS,
  buildBlockedSet,
  tileToScreen,
} from './iso-map.js';
import { findPath, type GridStep } from './pathfinding.js';
import {
  renderFurnitureItem,
  renderGlassPartitionSegment,
  renderRoomLabels,
  renderStudioFloor,
  renderStudioPet,
} from './room-renderer.js';
import { renderChibiCharacter } from './chibi-renderer.js';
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
}

interface StudioCanvasProps {
  snapshot: StudioSnapshot;
  selected: SelectedEntity | null;
  onSelect: (sel: SelectedEntity | null) => void;
  resetCameraSeq: number;
}

const DEFAULT_OVERFLOW_APPEARANCE: AvatarAppearance = {
  crosspetId: 'doubao',
  hairStyle: 'parted',
  hairColor: '#4A5568',
  skinTone: '#FFE0C4',
  outfitColor: '#4A7C9B',
  accentColor: '#F2CC8F',
  accessory: 'hoodie_headphones',
};

const BLOCKED_SET = buildBlockedSet();

function pickSeatForActor(
  department: DepartmentId,
  workState: AgentWorkState,
  isLiveBound: boolean,
  usedSeats: Set<string>,
  seedIndex: number,
): { tx: number; ty: number } {
  const wantLounge = !isLiveBound && workState === 'idle';
  const targetRoom = wantLounge ? 'lounge' : department;
  const roomSeats = SEAT_ANCHORS.filter((s) => s.roomId === targetRoom);
  const pool = roomSeats.length > 0 ? roomSeats : SEAT_ANCHORS.filter((s) => s.roomId === 'hq');

  for (const seat of pool) {
    if (!usedSeats.has(seat.id)) {
      usedSeats.add(seat.id);
      return { tx: seat.tx, ty: seat.ty };
    }
  }
  const fallback = pool[seedIndex % pool.length];
  const jitterX = ((seedIndex % 3) - 1) * 0.8;
  const jitterY = ((Math.floor(seedIndex / 3) % 2) - 0.5) * 0.8;
  return { tx: fallback.tx + jitterX, ty: fallback.ty + jitterY };
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  snapshot,
  selected,
  onSelect,
  resetCameraSeq,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const selectedRef = useRef(selected);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const cameraRef = useRef({ x: -20, y: -325, zoom: 0.88 });
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; camX: number; camY: number }>({
    active: false,
    moved: false,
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

  // Reset camera centered on studio when requested
  useEffect(() => {
    cameraRef.current = { x: -20, y: -325, zoom: 0.88 };
  }, [resetCameraSeq]);

  // Trigger celebratory confetti when real task completes
  useEffect(() => {
    if (snapshot.celebrationTrigger > prevCelebrationRef.current) {
      prevCelebrationRef.current = snapshot.celebrationTrigger;
      const canvas = canvasRef.current;
      if (canvas && !snapshot.settings.reducedMotion) {
        confettiRef.current.push(...spawnCelebrationConfetti(canvas.width / 2, canvas.height / 3));
        studioAudio.playTone('success');
      }
    }
  }, [snapshot.celebrationTrigger, snapshot.settings.reducedMotion]);

  // Reconcile actors from snapshot roster + active overflow agents
  useEffect(() => {
    const map = actorsRef.current;
    const nextKeys = new Set<string>();
    const usedSeats = new Set<string>();
    const agentById = new Map<string, AgentInstance>();
    for (const a of snapshot.agents) {
      agentById.set(a.id, a);
    }

    const maxChars = snapshot.settings.lowPerformanceMode
      ? Math.min(10, snapshot.settings.maxVisibleAgents)
      : snapshot.settings.maxVisibleAgents;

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

      const seat = pickSeatForActor(dept, workState, isLiveBound, usedSeats, idx);
      const existing = map.get(key);
      if (!existing) {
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
          nextWanderAt: Date.now() + 4000 + idx * 900,
        });
      } else {
        existing.agentId = boundAgent?.id ?? null;
        existing.name = emp.name;
        existing.appearance = emp.appearance;
        existing.workState = workState;
        existing.department = dept;
        existing.isLiveBound = isLiveBound;
        existing.isDemo = snapshot.isDemo;
        existing.parentId = boundAgent?.parentId ?? null;
        existing.stepProgress = boundAgent?.stepProgress ?? null;
        if (
          Math.abs(existing.targetTx - seat.tx) > 1.2 ||
          Math.abs(existing.targetTy - seat.ty) > 1.2
        ) {
          existing.targetTx = seat.tx;
          existing.targetTy = seat.ty;
          existing.path = findPath({ tx: existing.tx, ty: existing.ty }, seat, BLOCKED_SET);
        }
      }
    });

    // 2. Overflow live subagents beyond permanent roster seats
    const overflowAgents = snapshot.agents.filter(
      (a) => a.isLive && !a.rosterEmployeeId,
    );
    overflowAgents.forEach((ag, idx) => {
      if (count >= maxChars) return;
      count += 1;
      const key = `agent:${ag.id}`;
      nextKeys.add(key);
      const seat = pickSeatForActor(ag.department, ag.workState, true, usedSeats, idx + 10);
      const existing = map.get(key);
      if (!existing) {
        const scr = tileToScreen(seat.tx, seat.ty);
        map.set(key, {
          key,
          rosterId: null,
          agentId: ag.id,
          name: ag.displayName,
          appearance: DEFAULT_OVERFLOW_APPEARANCE,
          workState: ag.workState,
          department: ag.department,
          isLiveBound: true,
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
        });
      } else {
        existing.name = ag.displayName;
        existing.workState = ag.workState;
        existing.department = ag.department;
        existing.parentId = ag.parentId;
        existing.stepProgress = ag.stepProgress ?? null;
        if (Math.abs(existing.targetTx - seat.tx) > 1.2 || Math.abs(existing.targetTy - seat.ty) > 1.2) {
          existing.targetTx = seat.tx;
          existing.targetTy = seat.ty;
          existing.path = findPath({ tx: existing.tx, ty: existing.ty }, seat, BLOCKED_SET);
        }
      }
    });

    for (const k of map.keys()) {
      if (!nextKeys.has(k)) {
        map.delete(k);
      }
    }
  }, [snapshot]);

  // Main render & local movement loop (100% local, zero model tokens)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, snapshotRef.current.settings.lowPerformanceMode ? 1 : 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      weatherRef.current = createWeatherParticles(38, rect.width, rect.height);
    };

    resize();
    window.addEventListener('resize', resize);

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

      // Update local actor movement (A* pathing + idle lounge wander)
      const clockNow = Date.now();
      for (const actor of actorsRef.current.values()) {
        if (!actor.isLiveBound && actor.workState === 'idle' && !snap.settings.reducedMotion && clockNow > actor.nextWanderAt) {
          actor.nextWanderAt = clockNow + 6000 + Math.random() * 6000;
          const loungeSeats = SEAT_ANCHORS.filter((s) => s.roomId === 'lounge');
          const pick = loungeSeats[Math.floor(Math.random() * loungeSeats.length)];
          if (pick) {
            actor.targetTx = pick.tx + (Math.random() - 0.5) * 1.4;
            actor.targetTy = pick.ty + (Math.random() - 0.5) * 1.0;
            actor.path = findPath({ tx: actor.tx, ty: actor.ty }, { tx: actor.targetTx, ty: actor.targetTy }, BLOCKED_SET);
          }
        }

        if (actor.path.length > 0) {
          const next = actor.path[0];
          const dx = next.tx - actor.tx;
          const dy = next.ty - actor.ty;
          const dist = Math.hypot(dx, dy);
          const speed = snap.settings.reducedMotion ? 16 : 3.2;
          if (dist < speed * dt) {
            actor.tx = next.tx;
            actor.ty = next.ty;
            actor.path.shift();
          } else {
            actor.tx += (dx / dist) * speed * dt;
            actor.ty += (dy / dist) * speed * dt;
          }
        } else {
          const dx = actor.targetTx - actor.tx;
          const dy = actor.targetTy - actor.ty;
          if (Math.hypot(dx, dy) > 0.05) {
            actor.tx += dx * Math.min(1, dt * 6);
            actor.ty += dy * Math.min(1, dt * 6);
          }
        }
        const scr = tileToScreen(actor.tx, actor.ty);
        if (Math.abs(scr.x - actor.screenX) > 0.25) {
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

      renderStudioFloor(ctx, snap.settings.officeTheme, snap.settings.dayNightMode, snap.settings.showDecorProps, busyRooms, nowMs);

      // Depth-sorted furniture + glass partitions + characters + pet
      type Renderable =
        | { kind: 'furn'; depth: number; item: (typeof FURNITURE)[number] }
        | { kind: 'glass'; depth: number; seg: (typeof GLASS_PARTITIONS)[number] }
        | { kind: 'actor'; depth: number; actor: ActorRuntime }
        | { kind: 'pet'; depth: number };

      const queue: Renderable[] = [];
      for (const f of FURNITURE) {
        queue.push({ kind: 'furn', depth: f.tx + f.ty, item: f });
      }
      if (snap.settings.showDecorProps) {
        for (const g of GLASS_PARTITIONS) {
          queue.push({ kind: 'glass', depth: (g.x1 + g.x2) * 0.5 + (g.y1 + g.y2) * 0.5 - 0.25, seg: g });
        }
      }
      for (const actor of actorsRef.current.values()) {
        queue.push({ kind: 'actor', depth: actor.tx + actor.ty + 0.15, actor });
      }
      if (snap.settings.showPet && snap.settings.showDecorProps) {
        queue.push({ kind: 'pet', depth: 27.5 + 26.2 });
      }
      queue.sort((a, b) => a.depth - b.depth);

      // Draw parent -> child collaboration arcs for active subagents
      const actorByAgentId = new Map<string, ActorRuntime>();
      for (const a of actorsRef.current.values()) {
        if (a.agentId) actorByAgentId.set(a.agentId, a);
      }
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(224, 122, 95, 0.65)';
      ctx.lineWidth = 2;
      for (const actor of actorsRef.current.values()) {
        if (actor.isLiveBound && actor.parentId) {
          const parentActor = actorByAgentId.get(actor.parentId);
          if (parentActor) {
            ctx.beginPath();
            ctx.moveTo(parentActor.screenX, parentActor.screenY - 18);
            ctx.quadraticCurveTo(
              (parentActor.screenX + actor.screenX) / 2,
              Math.min(parentActor.screenY, actor.screenY) - 55,
              actor.screenX,
              actor.screenY - 18,
            );
            ctx.stroke();
          }
        }
      }
      ctx.restore();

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
          renderGlassPartitionSegment(ctx, node.seg);
        } else if (node.kind === 'pet') {
          renderStudioPet(ctx, nowMs, snap.settings.reducedMotion);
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
          });
        }
      }

      renderRoomLabels(ctx, busyRooms);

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
    };
  }, []);

  // Mouse pan / zoom / click hit-testing
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) {
      dragRef.current.moved = true;
      cameraRef.current.x = dragRef.current.camX + dx;
      cameraRef.current.y = dragRef.current.camY + dy;
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    const worldX = (e.clientX - rect.left - rect.width / 2 - cam.x) / cam.zoom;
    const worldY = (e.clientY - rect.top - rect.height / 2 - cam.y) / cam.zoom;

    let closest: ActorRuntime | null = null;
    let bestDist = 38;
    for (const actor of actorsRef.current.values()) {
      const d = Math.hypot(worldX - actor.screenX, worldY - (actor.screenY - 22));
      if (d < bestDist) {
        bestDist = d;
        closest = actor;
      }
    }

    if (closest) {
      studioAudio.playTone('click');
      onSelect({ rosterId: closest.rosterId, agentId: closest.agentId });
    } else {
      onSelect(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    const nextZoom = Math.max(0.45, Math.min(2.1, cameraRef.current.zoom * factor));
    cameraRef.current.zoom = nextZoom;
  };

  // Expose room list ref sanity check
  void ROOMS;

  return (
    <canvas
      ref={canvasRef}
      className="studio-canvas"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        dragRef.current.active = false;
      }}
      onWheel={handleWheel}
    />
  );
};
