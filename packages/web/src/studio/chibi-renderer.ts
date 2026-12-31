import type { AgentWorkState, AvatarAppearance, AvatarStyle } from '@studio/shared';
import {
  getCrossPetImage,
  resolveCrossPetPose,
  resolveSafePoseForCharacter,
  type CrossPetPose,
} from './crosspet-sprites.js';
import type { ActorLoungeRenderState } from './lounge-antics.js';
import {
  renderBonkStickEffect,
  renderCoaxHearts,
  renderComicBubble,
  renderMegaphoneBurst,
  renderNoodleCupCostume,
} from './lounge-effects.js';
import {
  getExtraFloorBadgeLabel,
  getStudioLang,
  tx,
} from './i18n.js';

export interface ChibiClubMotion {
  poseOverride: CrossPetPose;
  offsetX: number;
  offsetY: number;
  tiltRad: number;
  tiltPivotRatio?: number;
  scaleX: number;
  scaleY: number;
  hideShadow?: boolean;
  seatedClipY?: number;
  quiltClip?: { centerY: number; edgeY: number; halfWidth?: number };
  nameplateOffsetY?: number;
  isDormBed?: boolean;
  isDormHoverPeek?: boolean;
  dormReaction?: {
    kind: 'coaxed' | 'snooze' | 'waking' | 'supervised';
    elapsedMs: number;
    bubbleText: string;
  } | null;
  spriteHeight?: number;
}

export interface ChibiGrabState {
  active: boolean;
  swingRad: number;
  liftPx: number;
  dizzy: boolean;
  bubbleText: string;
}

export interface ChibiDrawParams {
  x: number;
  y: number;
  name: string;
  appearance: AvatarAppearance;
  avatarStyle?: AvatarStyle;
  spriteHeight?: number;
  facingLeft?: boolean;
  isTopExecutive?: boolean;
  isStandbyDim?: boolean;
  duelBadge?: string | null;
  clubMotion?: ChibiClubMotion | null;
  stepProgress?: { completed: number; total: number } | null;
  workState: AgentWorkState;
  isLiveBound: boolean;
  isSelected: boolean;
  isWalking: boolean;
  nowMs: number;
  reducedMotion: boolean;
  isDemo: boolean;
  phaseOffsetMs?: number;
  skipOverlay?: boolean;
  loungeAntic?: ActorLoungeRenderState | null;
  pairChat?: { bubbleText: string | null; poseOverride: CrossPetPose } | null;
  festivalPose?: CrossPetPose | null;
  grabState?: ChibiGrabState | null;
}

const CROSSPET_SPRITE_HEIGHT = 60;

export function renderChibiCharacter(ctx: CanvasRenderingContext2D, p: ChibiDrawParams): void {
  const {
    x,
    y,
    appearance,
    avatarStyle = 'crosspet',
    facingLeft = false,
    workState,
    isLiveBound,
    isSelected,
    isWalking,
    nowMs,
    reducedMotion,
  } = p;

  const activeAntic = !isLiveBound && workState === 'idle' ? p.loungeAntic ?? null : null;
  const grab = p.grabState?.active ? p.grabState : null;
  const pairChat = !grab && !activeAntic && !isLiveBound && workState === 'idle' ? p.pairChat ?? null : null;

  if (avatarStyle === 'crosspet') {
    const charId = appearance.crosspetId ?? 'doubao';
    const basePose = resolveCrossPetPose(
      workState,
      isWalking,
      isLiveBound,
      nowMs,
      reducedMotion,
      charId,
      p.phaseOffsetMs ?? 0,
      p.festivalPose ?? null,
    );
    const pose = grab
      ? resolveSafePoseForCharacter(charId, grab.dizzy ? 'dizzy' : 'float')
      : activeAntic
        ? resolveSafePoseForCharacter(charId, activeAntic.poseOverride)
        : pairChat
          ? resolveSafePoseForCharacter(charId, pairChat.poseOverride)
          : p.clubMotion
            ? resolveSafePoseForCharacter(charId, p.clubMotion.poseOverride)
            : basePose;
    const sprite = getCrossPetImage(charId, pose);
    if (sprite) {
      renderCrossPetSprite(ctx, p, sprite, facingLeft, grab ? null : activeAntic);
      return;
    }
  }

  const club = !grab ? p.clubMotion ?? null : null;
  const bounce = reducedMotion
    ? 0
    : club
      ? club.offsetY
      : isWalking
        ? Math.abs(Math.sin(nowMs * 0.015)) * -4.5
        : workState === 'coding' || workState === 'testing'
          ? Math.sin(nowMs * 0.02) * 1.2
          : Math.sin(nowMs * 0.004) * 1;

  const drawX = x + (club ? club.offsetX : 0);
  const cy = y + bounce - (grab?.liftPx ?? 0);
  const headY = cy - 23;

  ctx.save();

  // Floor ring: glowing sage for real live workers, subtle outline for selected
  if (isSelected) {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isLiveBound) {
    ctx.strokeStyle = p.isDemo ? '#E9A83B' : '#4EA885';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 14, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft shadow (hidden on beds/swings/chairs)
  if (!club?.hideShadow) {
    ctx.fillStyle = 'rgba(61, 44, 33, 0.22)';
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  if (club?.seatedClipY !== undefined) {
    ctx.beginPath();
    ctx.rect(drawX - 40, y - 90, 80, club.seatedClipY - (y - 90));
    ctx.clip();
  }
  if (grab) {
    ctx.translate(drawX, cy - 18);
    ctx.rotate(grab.swingRad);
    ctx.translate(-drawX, -(cy - 18));
  } else if (club && club.tiltRad !== 0) {
    ctx.translate(drawX, y + 8 + bounce);
    ctx.rotate(club.tiltRad);
    ctx.translate(-drawX, -(y + 8 + bounce));
  }

  // Chibi shoes / walking feet
  const stepOffset = isWalking && !reducedMotion ? Math.sin(nowMs * 0.018) * 3 : 0;
  ctx.fillStyle = '#4A3525';
  ctx.beginPath();
  ctx.ellipse(drawX - 4, cy + 6 + stepOffset, 3.5, 2.2, 0, 0, Math.PI * 2);
  ctx.ellipse(drawX + 4, cy + 6 - stepOffset, 3.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chibi rounded torso (outfit)
  ctx.fillStyle = appearance.outfitColor;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(drawX - 9, cy - 11, 18, 17, 7);
  ctx.fill();
  ctx.stroke();

  // Role collar / tie / apron accent
  ctx.fillStyle = appearance.accentColor;
  if (appearance.accessory === 'suit_tie') {
    ctx.beginPath();
    ctx.moveTo(drawX - 2, cy - 10);
    ctx.lineTo(drawX + 2, cy - 10);
    ctx.lineTo(drawX, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(drawX, cy - 7, 3, 0, Math.PI);
    ctx.fill();
  }

  // Animated arms
  const armWave =
    !reducedMotion && (workState === 'coding' || workState === 'testing' || workState === 'running_command')
      ? Math.sin(nowMs * 0.028) * 2.5
      : 0;
  ctx.fillStyle = appearance.skinTone;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(drawX - 10, cy - 4 + armWave, 3.3, 0, Math.PI * 2);
  ctx.arc(drawX + 10, cy - 4 - armWave, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big Q-version Chibi Head (signature big-head cute proportions!)
  ctx.fillStyle = appearance.skinTone;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(drawX, headY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(242, 132, 130, 0.45)';
  ctx.beginPath();
  ctx.ellipse(drawX - 7.5, headY + 3.5, 2.8, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(drawX + 7.5, headY + 3.5, 2.8, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes (blink asynchronously using per-character phase)
  const phase = p.phaseOffsetMs ?? 0;
  const isBlinking = !reducedMotion && Math.floor((nowMs + phase) / 150) % 27 === 0;
  ctx.fillStyle = '#2B211B';
  if (workState === 'error') {
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(drawX - 6, headY - 1);
    ctx.lineTo(drawX - 3, headY + 1.5);
    ctx.lineTo(drawX - 6, headY + 4);
    ctx.moveTo(drawX + 6, headY - 1);
    ctx.lineTo(drawX + 3, headY + 1.5);
    ctx.lineTo(drawX + 6, headY + 4);
    ctx.stroke();
  } else if (isBlinking || (workState === 'idle' && !isLiveBound && Math.floor((nowMs + phase) / 1000) % 9 === 0)) {
    ctx.strokeStyle = '#2B211B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(drawX - 6.5, headY + 1);
    ctx.lineTo(drawX - 2.5, headY + 1);
    ctx.moveTo(drawX + 2.5, headY + 1);
    ctx.lineTo(drawX + 6.5, headY + 1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(drawX - 4.5, headY + 1, 2.1, 0, Math.PI * 2);
    ctx.arc(drawX + 4.5, headY + 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(drawX - 5.1, headY + 0.3, 0.8, 0, Math.PI * 2);
    ctx.arc(drawX + 3.9, headY + 0.3, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute smile
  ctx.strokeStyle = '#5C4330';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(drawX, headY + 4.2, 2.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Hair styles
  ctx.fillStyle = appearance.hairColor;
  ctx.strokeStyle = '#2D1E16';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(drawX, headY - 3, 13.8, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();
  ctx.stroke();

  if (appearance.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.arc(drawX, headY - 17, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.hairStyle === 'ponytail') {
    ctx.beginPath();
    ctx.ellipse(drawX + 12, headY - 4, 4, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.hairStyle === 'spiky') {
    ctx.beginPath();
    ctx.moveTo(drawX - 6, headY - 14);
    ctx.lineTo(drawX - 2, headY - 21);
    ctx.lineTo(drawX + 2, headY - 15);
    ctx.lineTo(drawX + 6, headY - 20);
    ctx.lineTo(drawX + 8, headY - 13);
    ctx.closePath();
    ctx.fill();
  }

  // Role Accessories
  if (appearance.accessory === 'glasses_blueprint' || appearance.accessory === 'satchel_glasses') {
    ctx.strokeStyle = '#3D2C21';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(drawX - 7.5, headY - 1.5, 5.5, 4.5);
    ctx.strokeRect(drawX + 2, headY - 1.5, 5.5, 4.5);
    ctx.beginPath();
    ctx.moveTo(drawX - 2, headY + 0.5);
    ctx.lineTo(drawX + 2, headY + 0.5);
    ctx.stroke();
  } else if (appearance.accessory === 'hoodie_headphones') {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(drawX, headY - 1, 14.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#3D405B';
    ctx.fillRect(drawX - 16, headY - 4, 3.5, 8);
    ctx.fillRect(drawX + 12.5, headY - 4, 3.5, 8);
  } else if (appearance.accessory === 'beret_brush') {
    ctx.fillStyle = '#E2849B';
    ctx.beginPath();
    ctx.ellipse(drawX + 2, headY - 15, 11, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.accessory === 'toolkit_visor') {
    ctx.fillStyle = '#F4A261';
    ctx.fillRect(drawX - 10, headY - 12, 20, 4);
  } else if (appearance.accessory === 'magnifier') {
    ctx.strokeStyle = '#4A7C9B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(drawX + 13, cy - 6, 4.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  if (activeAntic?.phase === 'slacking' && activeAntic.slackingKind === 'noodle_dance') {
    renderNoodleCupCostume(
      ctx,
      drawX,
      y,
      nowMs,
      activeAntic.noodleVariant ?? 'seafood',
      reducedMotion,
    );
  }

  if (!p.skipOverlay) {
    renderOverheadBadge(ctx, drawX, headY - 24, workState, isLiveBound, nowMs, reducedMotion, p.stepProgress);
    renderNamePill(ctx, drawX, y, p.name, isLiveBound, isSelected, p.isTopExecutive);
  }
  ctx.restore();
}

export function renderCharacterOverlay(
  ctx: CanvasRenderingContext2D,
  p: ChibiDrawParams & { labelOffsetY?: number },
): void {
  const {
    x,
    y,
    avatarStyle = 'crosspet',
    workState,
    isLiveBound,
    isSelected,
    isWalking,
    nowMs,
    reducedMotion,
    phaseOffsetMs = 0,
    labelOffsetY = 0,
  } = p;

  const activeAntic = !isLiveBound && workState === 'idle' ? p.loungeAntic ?? null : null;
  const grab = p.grabState?.active ? p.grabState : null;
  const club = !grab ? p.clubMotion ?? null : null;
  const pairChat =
    !grab && !activeAntic && !club?.dormReaction && !isLiveBound && workState === 'idle'
      ? p.pairChat ?? null
      : null;
  const spriteH = club?.spriteHeight ?? p.spriteHeight ?? CROSSPET_SPRITE_HEIGHT;
  const charId = p.appearance.crosspetId ?? 'doubao';
  const basePose = resolveCrossPetPose(
    workState,
    isWalking,
    isLiveBound,
    nowMs,
    reducedMotion,
    charId,
    phaseOffsetMs,
    p.festivalPose ?? null,
  );
  const resolvedPose = grab
    ? resolveSafePoseForCharacter(charId, grab.dizzy ? 'dizzy' : 'float')
    : activeAntic
      ? resolveSafePoseForCharacter(charId, activeAntic.poseOverride)
      : pairChat
        ? resolveSafePoseForCharacter(charId, pairChat.poseOverride)
        : club
          ? resolveSafePoseForCharacter(charId, club.poseOverride)
          : basePose;
  const isCrossPet = avatarStyle === 'crosspet' && Boolean(getCrossPetImage(charId, resolvedPose));
  const bounce = reducedMotion
    ? 0
    : club
      ? club.offsetY
      : isWalking
        ? Math.abs(Math.sin(nowMs * 0.015)) * (isCrossPet ? -3.5 : -4.5)
        : isCrossPet
          ? Math.sin(nowMs * 0.004) * 1.1
          : workState === 'coding' || workState === 'testing'
            ? Math.sin(nowMs * 0.02) * 1.2
            : Math.sin(nowMs * 0.004) * 1;
  const cx = x + (club ? club.offsetX : 0);

  ctx.save();
  const isPassiveNap =
    isCrossPet &&
    !grab &&
    !club &&
    !p.duelBadge &&
    !activeAntic &&
    !isLiveBound &&
    workState === 'idle' &&
    !reducedMotion &&
    Math.floor((nowMs + phaseOffsetMs) / 1600) % 12 === 11;
  const isAnticNap = !grab && activeAntic?.phase === 'slacking' && activeAntic.slackingKind === 'nap' && !activeAntic.isHoverPeek;
  const isDormBed = Boolean(!grab && club?.isDormBed);

  if ((isPassiveNap || isAnticNap) && !isDormBed && !reducedMotion) {
    const zFloat = ((nowMs + phaseOffsetMs) * 0.02) % 14;
    ctx.font = '700 10px sans-serif';
    ctx.fillStyle = 'rgba(92, 118, 141, 0.85)';
    ctx.fillText('Zzz', cx + 15, y - spriteH + 12 - zFloat);
  }

  const liftPx = grab?.liftPx ?? 0;
  const badgeY = isCrossPet ? y - spriteH - 4 + bounce - liftPx : y + bounce - 47 - liftPx;
  if (grab) {
    renderComicBubble(ctx, cx, badgeY + 4, grab.bubbleText, grab.dizzy ? 'bonk' : 'alert');
  } else if (activeAntic) {
    if (activeAntic.phase === 'bonked') {
      renderBonkStickEffect(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    } else if (activeAntic.phase === 'megaphone_rally') {
      renderMegaphoneBurst(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    } else if (activeAntic.phase === 'coaxed') {
      renderCoaxHearts(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    }
    renderComicBubble(ctx, cx, badgeY + 4, activeAntic.bubbleText, activeAntic.bubbleTone);
  } else if (club?.dormReaction) {
    if (club.dormReaction.kind === 'coaxed') {
      renderCoaxHearts(ctx, cx, y - (club.isDormBed ? 22 : 0), club.dormReaction.elapsedMs, reducedMotion);
      renderComicBubble(ctx, cx, badgeY + 4, club.dormReaction.bubbleText, 'coax');
    } else if (club.dormReaction.kind === 'snooze') {
      renderSnoozeStars(ctx, cx, y - spriteH + 14, club.dormReaction.elapsedMs, reducedMotion);
      renderComicBubble(ctx, cx, badgeY + 4, club.dormReaction.bubbleText, 'slack');
    } else if (club.dormReaction.kind === 'waking') {
      renderBonkStickEffect(ctx, cx, y - 22, club.dormReaction.elapsedMs, reducedMotion);
      renderComicBubble(ctx, cx, badgeY + 4, club.dormReaction.bubbleText, 'bonk');
    } else {
      renderComicBubble(ctx, cx, badgeY + 4, club.dormReaction.bubbleText, 'whip');
    }
  } else if (isDormBed && club?.isDormHoverPeek) {
    renderComicBubble(ctx, cx, badgeY + 4, tx('👀 唔…老板来了？', '👀 Uh… is the Boss here?'), 'alert');
  } else if (pairChat?.bubbleText) {
    renderComicBubble(ctx, cx, badgeY + 4, pairChat.bubbleText, 'coax');
  } else if (isDormBed) {
    renderCompactSleepZz(ctx, cx, y - spriteH + bounce, nowMs, phaseOffsetMs, reducedMotion);
  } else if (p.duelBadge && !isLiveBound) {
    renderDuelTag(ctx, cx, badgeY, getExtraFloorBadgeLabel(p.duelBadge));
  } else {
    renderOverheadBadge(ctx, cx, badgeY, workState, isLiveBound, nowMs, reducedMotion, p.stepProgress);
  }
  renderNamePill(
    ctx,
    x,
    (isCrossPet ? y + 2 : y) + labelOffsetY + (club?.nameplateOffsetY ?? 0),
    p.name,
    isLiveBound,
    isSelected,
    p.isTopExecutive,
    p.isDemo,
    Boolean(p.isStandbyDim),
  );
  ctx.restore();
}

function renderCrossPetSprite(
  ctx: CanvasRenderingContext2D,
  p: ChibiDrawParams,
  sprite: HTMLImageElement,
  facingLeft: boolean,
  activeAntic: ActorLoungeRenderState | null = null,
): void {
  const { x, y, workState, isLiveBound, isSelected, isWalking, nowMs, reducedMotion } = p;
  const grab = p.grabState?.active ? p.grabState : null;
  const club = !grab ? p.clubMotion ?? null : null;

  let bounce = reducedMotion
    ? 0
    : club
      ? club.offsetY
      : isWalking
        ? Math.abs(Math.sin(nowMs * 0.015)) * -3.5
        : Math.sin(nowMs * 0.004) * 1.1;
  let scaleX = club ? club.scaleX : 1;
  let scaleY = club ? club.scaleY : 1;
  let tiltRad = club ? club.tiltRad : 0;
  const drawX = x + (club ? club.offsetX : 0);

  if (activeAntic && !reducedMotion) {
    if (activeAntic.phase === 'caught' && activeAntic.elapsedMs < 600) {
      bounce = -Math.sin((activeAntic.elapsedMs / 600) * Math.PI) * 11;
    } else if (activeAntic.phase === 'slacking' && activeAntic.slackingKind === 'noodle_dance') {
      bounce = -Math.abs(Math.sin(nowMs * 0.012)) * 4.5;
      tiltRad = Math.sin(nowMs * 0.012) * 0.08;
    } else if (activeAntic.phase === 'slacking' && activeAntic.slackingKind === 'nap' && !activeAntic.isHoverPeek) {
      const b = Math.sin((nowMs + (p.phaseOffsetMs ?? 0)) * ((Math.PI * 2) / 4100));
      bounce = -((b + 1) * 0.5) * 1.8;
      tiltRad = 0.085;
    } else if (activeAntic.phase === 'bonked' && activeAntic.elapsedMs < 1700) {
      const impact = (activeAntic.elapsedMs % 420) / 420;
      if (impact > 0.35 && impact < 0.72) {
        scaleY = 0.88;
        scaleX = 1.09;
      }
    } else if (activeAntic.phase === 'whipped' && activeAntic.partnerScreenPos) {
      tiltRad = Math.sin(nowMs * 0.03) * 0.05;
    }
  }

  const targetH = club?.spriteHeight ?? p.spriteHeight ?? CROSSPET_SPRITE_HEIGHT;
  const ratio = sprite.naturalWidth / Math.max(1, sprite.naturalHeight);
  const targetW = targetH * ratio;
  const liftPx = grab?.liftPx ?? 0;
  const shadowScale = Math.max(0.62, 1 - liftPx / 72);

  ctx.save();

  // Floor rings: soft glowing aura + crisp ring for real live workers (hide on beds/swings/chairs)
  if (p.isTopExecutive && !club?.hideShadow) {
    ctx.strokeStyle = '#E9A83B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isSelected) {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 20, 9.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isLiveBound) {
    ctx.fillStyle = p.isDemo ? 'rgba(233, 168, 59, 0.22)' : 'rgba(78, 168, 133, 0.24)';
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 23, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = p.isDemo ? '#E9A83B' : '#4EA885';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 17, 7.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dual-layer soft contact shadow (hidden when seated in chairs; shrinks gracefully when grabbed)
  if (!club?.hideShadow) {
    ctx.fillStyle = 'rgba(61, 44, 33, 0.14)';
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 15 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(61, 44, 33, 0.22)';
    ctx.beginPath();
    ctx.ellipse(drawX, y + 8, 10 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw CrossPet WebP anchored at feet (y + 10) minus liftPx, rotating around pinch point when grabbed
  ctx.save();
  if (club?.quiltClip) {
    const qHalfW = club.quiltClip.halfWidth ?? targetW * 0.62;
    const topBound = y - targetH - 48;
    const { centerY, edgeY } = club.quiltClip;
    const ctrlY = 2 * centerY - edgeY;
    ctx.beginPath();
    ctx.moveTo(drawX - qHalfW, topBound);
    ctx.lineTo(drawX + qHalfW, topBound);
    ctx.lineTo(drawX + qHalfW, edgeY);
    ctx.quadraticCurveTo(drawX, ctrlY, drawX - qHalfW, edgeY);
    ctx.closePath();
    ctx.clip();
  } else if (club?.seatedClipY !== undefined) {
    ctx.beginPath();
    ctx.rect(drawX - targetW, y - targetH - 40, targetW * 2, club.seatedClipY - (y - targetH - 40));
    ctx.clip();
  }
  if (p.isStandbyDim && !isLiveBound && !isSelected && !grab) {
    ctx.globalAlpha = 0.9;
  }
  if (grab) {
    ctx.translate(drawX, y + 10 - liftPx - targetH * 0.72);
    ctx.rotate(grab.swingRad);
    ctx.translate(0, targetH * 0.72);
  } else {
    const pivotRatio =
      club?.tiltPivotRatio ??
      (activeAntic?.phase === 'slacking' && activeAntic.slackingKind === 'nap' ? 0.55 : 0);
    const pivotY = targetH * pivotRatio;
    ctx.translate(drawX, y + 10 + bounce - pivotY);
    if (tiltRad !== 0) {
      ctx.rotate(tiltRad);
    }
    ctx.translate(0, pivotY);
  }
  ctx.scale((facingLeft ? -1 : 1) * scaleX, scaleY);
  ctx.drawImage(sprite, -targetW / 2, -targetH, targetW, targetH);
  ctx.restore();

  if (club?.quiltClip) {
    const seamHalfW = targetW * 0.34;
    const { centerY, edgeY } = club.quiltClip;
    const seamEdgeY = centerY + (edgeY - centerY) * 0.55;
    const seamCtrlY = 2 * centerY - seamEdgeY;
    ctx.save();
    ctx.strokeStyle = 'rgba(74, 53, 37, 0.16)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(drawX - seamHalfW, seamEdgeY);
    ctx.quadraticCurveTo(drawX, seamCtrlY, drawX + seamHalfW, seamEdgeY);
    ctx.stroke();
    ctx.restore();
  }

  if (activeAntic?.phase === 'slacking' && activeAntic.slackingKind === 'noodle_dance') {
    renderNoodleCupCostume(
      ctx,
      x,
      y,
      nowMs,
      activeAntic.noodleVariant ?? 'seafood',
      reducedMotion,
    );
  }

  if (!p.skipOverlay) {
    const phase = p.phaseOffsetMs ?? 0;
    if (!activeAntic && !isLiveBound && workState === 'idle' && !reducedMotion && Math.floor((nowMs + phase) / 1600) % 12 === 11) {
      const zFloat = ((nowMs + phase) * 0.02) % 14;
      ctx.font = '700 10px sans-serif';
      ctx.fillStyle = 'rgba(92, 118, 141, 0.85)';
      ctx.fillText('Zzz', x + 15, y - targetH + 12 - zFloat);
    }

    if (activeAntic) {
      if (activeAntic.phase === 'bonked') {
        renderBonkStickEffect(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
      } else if (activeAntic.phase === 'megaphone_rally') {
        renderMegaphoneBurst(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
      } else if (activeAntic.phase === 'coaxed') {
        renderCoaxHearts(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
      }
      renderComicBubble(ctx, x, y - targetH + bounce, activeAntic.bubbleText, activeAntic.bubbleTone);
    } else {
      renderOverheadBadge(ctx, x, y - targetH - 4 + bounce, workState, isLiveBound, nowMs, reducedMotion, p.stepProgress);
    }
    renderNamePill(ctx, x, y + 2, p.name, isLiveBound, isSelected, p.isTopExecutive);
  }
  ctx.restore();
}

function renderDuelTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string): void {
  ctx.save();
  ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const tw = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(255, 251, 240, 0.94)';
  ctx.strokeStyle = '#E07A5F';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x - tw / 2, y - 11, tw, 17, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5C4330';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 2);
  ctx.restore();
}

function renderNamePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  isLiveBound: boolean,
  isSelected: boolean,
  isTopExecutive = false,
  isDemo = false,
  isStandbyDim = false,
): void {
  ctx.font = isLiveBound
    ? '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif'
    : '600 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const baseName = isTopExecutive ? `👑 ${name}` : name;
  const label = isLiveBound
    ? `● ${baseName}`
    : isStandbyDim
      ? `${baseName} · 待命`
      : baseName;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = isSelected
    ? '#E07A5F'
    : isLiveBound
      ? isTopExecutive || isDemo
        ? 'rgba(184, 115, 20, 0.96)'
        : 'rgba(42, 116, 90, 0.96)'
      : isTopExecutive && !isStandbyDim
        ? 'rgba(255, 244, 214, 0.95)'
        : isStandbyDim
          ? 'rgba(255, 250, 244, 0.84)'
          : 'rgba(255, 250, 240, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - 6, y + 10, tw + 12, 15, 7);
  ctx.fill();
  if (isTopExecutive && !isSelected) {
    ctx.strokeStyle = isLiveBound ? '#F7D277' : 'rgba(217, 155, 38, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle =
    isSelected || isLiveBound ? '#FFFFFF' : isStandbyDim ? '#7A6656' : isTopExecutive ? '#7A4800' : '#6A5240';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 17.5);
}

function renderOverheadBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  state: AgentWorkState,
  isLiveBound: boolean,
  nowMs: number,
  reducedMotion: boolean,
  stepProgress?: { completed: number; total: number } | null,
): void {
  if (!isLiveBound && state === 'idle') {
    return;
  }
  const floatY = reducedMotion ? 0 : Math.sin(nowMs * 0.006) * 1.8;
  const by = y + floatY;

  const isEn = getStudioLang() === 'en';
  let bg = '#FFFDF8';
  let border = '#5C4330';
  let fg = '#4A3525';
  let symbol = isEn ? '⋯ Working' : '⋯ 处理中';

  switch (state) {
    case 'awaiting_approval':
      bg = '#F6AD55';
      border = '#B45309';
      fg = '#4A2500';
      symbol = isEn ? '⚠ Approval' : '⚠ 待审批';
      break;
    case 'error':
      bg = '#E05252';
      border = '#991B1B';
      fg = '#FFFFFF';
      symbol = isEn ? '✕ Error' : '✕ 出错';
      break;
    case 'completed':
      bg = '#4EA885';
      border = '#2F6653';
      fg = '#FFFFFF';
      symbol = isEn ? '✓ Done' : '✓ 已完成';
      break;
    case 'coding':
      bg = '#E6F5EE';
      border = '#3C886B';
      fg = '#235342';
      symbol = isEn ? '</> Coding' : '</> 编码中';
      break;
    case 'reading':
      bg = '#EBF3F8';
      border = '#4A7C9B';
      fg = '#284C63';
      symbol = isEn ? '📖 Reading' : '📖 读代码';
      break;
    case 'researching':
      bg = '#EFEBF8';
      border = '#6D5B97';
      fg = '#4B3C70';
      symbol = isEn ? '🔍 Research' : '🔍 查资料';
      break;
    case 'testing':
      bg = '#E6F5EE';
      border = '#3C886B';
      fg = '#235342';
      symbol = isEn ? '🧪 Testing' : '🧪 跑测试';
      break;
    case 'planning':
      bg = '#FFF4DA';
      border = '#C58B1E';
      fg = '#7A4D08';
      symbol = isEn ? '📋 Planning' : '📋 规划中';
      break;
    case 'running_command':
      bg = '#EBF0F5';
      border = '#4A627A';
      fg = '#2D3F52';
      symbol = isEn ? '>_ Running' : '>_ 跑命令';
      break;
    case 'waiting':
      bg = '#FFF4DC';
      border = '#C58B1E';
      fg = '#7A4D08';
      symbol = isEn ? '⏳ Waiting' : '⏳ 等待中';
      break;
    case 'submitting':
      bg = '#E6F5EE';
      border = '#3C886B';
      fg = '#235342';
      symbol = isEn ? '📤 Shipping' : '📤 交付中';
      break;
    case 'processing':
    case 'unknown':
      bg = '#F3ECE2';
      border = '#7A6250';
      fg = '#5C4330';
      symbol = isEn ? '⋯ Working' : '⋯ 处理中';
      break;
    default:
      bg = '#F3ECE2';
      border = '#7A6250';
      fg = '#5C4330';
      symbol = isEn ? '• Active' : '• 运行中';
  }

  ctx.save();
  ctx.font = '800 9.5px "Segoe UI Emoji", "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const pillW = Math.max(46, Math.round(ctx.measureText(symbol).width + 14));
  ctx.shadowColor = 'rgba(61, 44, 33, 0.22)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - pillW / 2, by - 12, pillW, 19, 9);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, x, by - 2.5);

  // Real step checklist mini progress bar ONLY when update_steps reported real counts
  if (stepProgress && stepProgress.total > 0) {
    const barW = Math.max(28, pillW - 10);
    const pct = Math.max(0, Math.min(1, stepProgress.completed / stepProgress.total));
    ctx.fillStyle = 'rgba(61, 44, 33, 0.25)';
    ctx.beginPath();
    ctx.roundRect(x - barW / 2, by + 9, barW, 3.5, 2);
    ctx.fill();
    ctx.fillStyle = '#4EA885';
    ctx.beginPath();
    ctx.roundRect(x - barW / 2, by + 9, Math.max(3, Math.round(barW * pct)), 3.5, 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderCompactSleepZz(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  nowMs: number,
  phaseOffsetMs: number,
  reducedMotion: boolean,
): void {
  const bob = reducedMotion ? 0 : Math.sin((nowMs + phaseOffsetMs) * ((Math.PI * 2) / 3600)) * 2.2;
  const px = cx + 26;
  const py = topY + 14 + bob;
  ctx.save();
  ctx.shadowColor = 'rgba(74, 53, 98, 0.2)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = 'rgba(255, 250, 245, 0.94)';
  ctx.strokeStyle = 'rgba(138, 118, 184, 0.78)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(px - 11, py - 8, 22, 16, 8);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = '#6856A8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Zz', px, py + 0.5);

  if (!reducedMotion) {
    const cycle = ((nowMs + phaseOffsetMs) % 2400) / 2400;
    const alpha = Math.sin(cycle * Math.PI) * 0.78;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = '700 8.5px sans-serif';
    ctx.fillStyle = '#7E6BBF';
    ctx.fillText('z', px + 10 + cycle * 4, py - 10 - cycle * 9);
  }
  ctx.restore();
}

function renderSnoozeStars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  elapsedMs: number,
  reducedMotion: boolean,
): void {
  const stars = [
    { dx: -24, dy: 4, phase: 0, size: 11 },
    { dx: 24, dy: 0, phase: 1.7, size: 12 },
    { dx: 4, dy: -12, phase: 3.1, size: 10 },
  ];
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const s of stars) {
    const pulse = reducedMotion ? 0.9 : 0.45 + 0.55 * Math.abs(Math.sin(elapsedMs * 0.0055 + s.phase));
    const lift = reducedMotion ? 0 : Math.sin(elapsedMs * 0.004 + s.phase) * 3;
    ctx.globalAlpha = pulse;
    ctx.font = `700 ${s.size}px sans-serif`;
    ctx.fillStyle = '#F2B84B';
    ctx.fillText('✦', cx + s.dx, topY + s.dy + lift);
  }
  ctx.restore();
}
