import type { AgentWorkState, AvatarAppearance, AvatarStyle } from '@studio/shared';
import { getCrossPetImage, resolveCrossPetPose, resolveSafePoseForCharacter } from './crosspet-sprites.js';
import type { ActorLoungeRenderState } from './lounge-antics.js';
import {
  renderBonkStickEffect,
  renderCoaxHearts,
  renderComicBubble,
  renderMegaphoneBurst,
  renderNoodleCupCostume,
} from './lounge-effects.js';

export interface ChibiDrawParams {
  x: number;
  y: number;
  name: string;
  appearance: AvatarAppearance;
  avatarStyle?: AvatarStyle;
  facingLeft?: boolean;
  isTopExecutive?: boolean;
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
    );
    const pose = activeAntic
      ? resolveSafePoseForCharacter(charId, activeAntic.poseOverride)
      : basePose;
    const sprite = getCrossPetImage(charId, pose);
    if (sprite) {
      renderCrossPetSprite(ctx, p, sprite, facingLeft, activeAntic);
      return;
    }
  }

  const bounce = reducedMotion
    ? 0
    : isWalking
      ? Math.abs(Math.sin(nowMs * 0.015)) * -4.5
      : workState === 'coding' || workState === 'testing'
        ? Math.sin(nowMs * 0.02) * 1.2
        : Math.sin(nowMs * 0.004) * 1;

  const cy = y + bounce;

  ctx.save();

  // Floor ring: glowing sage for real live agents, subtle outline for selected
  if (isSelected) {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isLiveBound) {
    ctx.strokeStyle = p.isDemo ? '#E9A83B' : '#4EA885';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 14, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft shadow
  ctx.fillStyle = 'rgba(61, 44, 33, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chibi shoes / walking feet
  const stepOffset = isWalking && !reducedMotion ? Math.sin(nowMs * 0.018) * 3 : 0;
  ctx.fillStyle = '#4A3525';
  ctx.beginPath();
  ctx.ellipse(x - 4, cy + 6 + stepOffset, 3.5, 2.2, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 4, cy + 6 - stepOffset, 3.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chibi rounded torso (outfit)
  ctx.fillStyle = appearance.outfitColor;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 9, cy - 11, 18, 17, 7);
  ctx.fill();
  ctx.stroke();

  // Role collar / tie / apron accent
  ctx.fillStyle = appearance.accentColor;
  if (appearance.accessory === 'suit_tie') {
    ctx.beginPath();
    ctx.moveTo(x - 2, cy - 10);
    ctx.lineTo(x + 2, cy - 10);
    ctx.lineTo(x, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, cy - 7, 3, 0, Math.PI);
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
  ctx.arc(x - 10, cy - 4 + armWave, 3.3, 0, Math.PI * 2);
  ctx.arc(x + 10, cy - 4 - armWave, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big Q-version Chibi Head (signature big-head cute proportions!)
  const headY = cy - 23;
  ctx.fillStyle = appearance.skinTone;
  ctx.strokeStyle = '#3D2C21';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x, headY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(242, 132, 130, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x - 7.5, headY + 3.5, 2.8, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 7.5, headY + 3.5, 2.8, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes (blink asynchronously using per-character phase)
  const phase = p.phaseOffsetMs ?? 0;
  const isBlinking = !reducedMotion && Math.floor((nowMs + phase) / 150) % 27 === 0;
  ctx.fillStyle = '#2B211B';
  if (workState === 'error') {
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 6, headY - 1);
    ctx.lineTo(x - 3, headY + 1.5);
    ctx.lineTo(x - 6, headY + 4);
    ctx.moveTo(x + 6, headY - 1);
    ctx.lineTo(x + 3, headY + 1.5);
    ctx.lineTo(x + 6, headY + 4);
    ctx.stroke();
  } else if (isBlinking || (workState === 'idle' && !isLiveBound && Math.floor((nowMs + phase) / 1000) % 9 === 0)) {
    ctx.strokeStyle = '#2B211B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 6.5, headY + 1);
    ctx.lineTo(x - 2.5, headY + 1);
    ctx.moveTo(x + 2.5, headY + 1);
    ctx.lineTo(x + 6.5, headY + 1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x - 4.5, headY + 1, 2.1, 0, Math.PI * 2);
    ctx.arc(x + 4.5, headY + 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 5.1, headY + 0.3, 0.8, 0, Math.PI * 2);
    ctx.arc(x + 3.9, headY + 0.3, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute smile
  ctx.strokeStyle = '#5C4330';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, headY + 4.2, 2.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Hair styles
  ctx.fillStyle = appearance.hairColor;
  ctx.strokeStyle = '#2D1E16';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, headY - 3, 13.8, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();
  ctx.stroke();

  if (appearance.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.arc(x, headY - 17, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.hairStyle === 'ponytail') {
    ctx.beginPath();
    ctx.ellipse(x + 12, headY - 4, 4, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.hairStyle === 'spiky') {
    ctx.beginPath();
    ctx.moveTo(x - 6, headY - 14);
    ctx.lineTo(x - 2, headY - 21);
    ctx.lineTo(x + 2, headY - 15);
    ctx.lineTo(x + 6, headY - 20);
    ctx.lineTo(x + 8, headY - 13);
    ctx.closePath();
    ctx.fill();
  }

  // Role Accessories
  if (appearance.accessory === 'glasses_blueprint' || appearance.accessory === 'satchel_glasses') {
    ctx.strokeStyle = '#3D2C21';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x - 7.5, headY - 1.5, 5.5, 4.5);
    ctx.strokeRect(x + 2, headY - 1.5, 5.5, 4.5);
    ctx.beginPath();
    ctx.moveTo(x - 2, headY + 0.5);
    ctx.lineTo(x + 2, headY + 0.5);
    ctx.stroke();
  } else if (appearance.accessory === 'hoodie_headphones') {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, headY - 1, 14.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#3D405B';
    ctx.fillRect(x - 16, headY - 4, 3.5, 8);
    ctx.fillRect(x + 12.5, headY - 4, 3.5, 8);
  } else if (appearance.accessory === 'beret_brush') {
    ctx.fillStyle = '#E2849B';
    ctx.beginPath();
    ctx.ellipse(x + 2, headY - 15, 11, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (appearance.accessory === 'toolkit_visor') {
    ctx.fillStyle = '#F4A261';
    ctx.fillRect(x - 10, headY - 12, 20, 4);
  } else if (appearance.accessory === 'magnifier') {
    ctx.strokeStyle = '#4A7C9B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x + 13, cy - 6, 4.2, 0, Math.PI * 2);
    ctx.stroke();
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
    renderOverheadBadge(ctx, x, headY - 24, workState, isLiveBound, nowMs, reducedMotion, p.stepProgress);
    renderNamePill(ctx, x, y, p.name, isLiveBound, isSelected, p.isTopExecutive);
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
  const isCrossPet = avatarStyle === 'crosspet' && Boolean(getCrossPetImage(p.appearance.crosspetId ?? 'doubao', 'idle'));
  const bounce = reducedMotion
    ? 0
    : isWalking
      ? Math.abs(Math.sin(nowMs * 0.015)) * (isCrossPet ? -3.5 : -4.5)
      : isCrossPet
        ? Math.sin(nowMs * 0.004) * 1.1
        : workState === 'coding' || workState === 'testing'
          ? Math.sin(nowMs * 0.02) * 1.2
          : Math.sin(nowMs * 0.004) * 1;

  ctx.save();
  const isPassiveNap =
    isCrossPet &&
    !activeAntic &&
    !isLiveBound &&
    workState === 'idle' &&
    !reducedMotion &&
    Math.floor((nowMs + phaseOffsetMs) / 1600) % 12 === 11;
  const isAnticNap = activeAntic?.phase === 'slacking' && activeAntic.slackingKind === 'nap' && !activeAntic.isHoverPeek;

  if ((isPassiveNap || isAnticNap) && !reducedMotion) {
    const zFloat = ((nowMs + phaseOffsetMs) * 0.02) % 14;
    ctx.font = '700 10px sans-serif';
    ctx.fillStyle = 'rgba(92, 118, 141, 0.85)';
    ctx.fillText('Zzz', x + 15, y - CROSSPET_SPRITE_HEIGHT + 12 - zFloat);
  }

  const badgeY = isCrossPet ? y - CROSSPET_SPRITE_HEIGHT - 4 + bounce : y + bounce - 47;
  if (activeAntic) {
    if (activeAntic.phase === 'bonked') {
      renderBonkStickEffect(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    } else if (activeAntic.phase === 'megaphone_rally') {
      renderMegaphoneBurst(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    } else if (activeAntic.phase === 'coaxed') {
      renderCoaxHearts(ctx, x, y, activeAntic.elapsedMs, reducedMotion);
    }
    renderComicBubble(ctx, x, badgeY + 4, activeAntic.bubbleText, activeAntic.bubbleTone);
  } else {
    renderOverheadBadge(ctx, x, badgeY, workState, isLiveBound, nowMs, reducedMotion, p.stepProgress);
  }
  renderNamePill(ctx, x, (isCrossPet ? y + 2 : y) + labelOffsetY, p.name, isLiveBound, isSelected, p.isTopExecutive, p.isDemo);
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
  let bounce = reducedMotion
    ? 0
    : isWalking
      ? Math.abs(Math.sin(nowMs * 0.015)) * -3.5
      : Math.sin(nowMs * 0.004) * 1.1;
  let scaleX = 1;
  let scaleY = 1;
  let tiltRad = 0;

  if (activeAntic && !reducedMotion) {
    if (activeAntic.phase === 'caught' && activeAntic.elapsedMs < 600) {
      bounce = -Math.sin((activeAntic.elapsedMs / 600) * Math.PI) * 11;
    } else if (activeAntic.phase === 'slacking' && activeAntic.slackingKind === 'noodle_dance') {
      bounce = -Math.abs(Math.sin(nowMs * 0.012)) * 4.5;
      tiltRad = Math.sin(nowMs * 0.012) * 0.08;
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

  const targetH = CROSSPET_SPRITE_HEIGHT;
  const ratio = sprite.naturalWidth / Math.max(1, sprite.naturalHeight);
  const targetW = targetH * ratio;

  ctx.save();

  // Floor rings
  if (p.isTopExecutive) {
    ctx.strokeStyle = '#E9A83B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isSelected) {
    ctx.strokeStyle = '#E07A5F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 20, 9.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isLiveBound) {
    ctx.strokeStyle = p.isDemo ? '#E9A83B' : '#4EA885';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 17, 7.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dual-layer soft contact shadow on honey oak planks
  ctx.fillStyle = 'rgba(61, 44, 33, 0.14)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(61, 44, 33, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw CrossPet WebP anchored at feet (y + 10)
  ctx.save();
  ctx.translate(x, y + 10 + bounce);
  if (tiltRad !== 0) {
    ctx.rotate(tiltRad);
  }
  ctx.scale((facingLeft ? -1 : 1) * scaleX, scaleY);
  ctx.drawImage(sprite, -targetW / 2, -targetH, targetW, targetH);
  ctx.restore();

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

function renderNamePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  isLiveBound: boolean,
  isSelected: boolean,
  isTopExecutive = false,
  isDemo = false,
): void {
  ctx.font = '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  const baseName = isTopExecutive ? `👑 ${name}` : name;
  const label = isLiveBound ? `● ${baseName}` : baseName;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = isSelected
    ? '#E07A5F'
    : isLiveBound
      ? isTopExecutive || isDemo
        ? 'rgba(184, 115, 20, 0.94)'
        : 'rgba(47, 102, 83, 0.92)'
      : isTopExecutive
        ? 'rgba(255, 244, 214, 0.95)'
        : 'rgba(255, 250, 240, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - 6, y + 12, tw + 12, 16, 7);
  ctx.fill();
  if (isTopExecutive && !isSelected) {
    ctx.strokeStyle = '#D99B26';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = isSelected || isLiveBound ? '#FFFFFF' : isTopExecutive ? '#7A4800' : '#6A5240';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 20);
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
  const floatY = reducedMotion ? 0 : Math.sin(nowMs * 0.006) * 2;
  const by = y + floatY;

  let bg = '#FFFDF8';
  let fg = '#4A3525';
  let symbol = '…';

  switch (state) {
    case 'awaiting_approval':
      bg = '#F6AD55';
      fg = '#4A2500';
      symbol = '!';
      break;
    case 'error':
      bg = '#E05252';
      fg = '#FFFFFF';
      symbol = '✕';
      break;
    case 'completed':
      bg = '#4EA885';
      fg = '#FFFFFF';
      symbol = '✓';
      break;
    case 'coding':
      bg = '#E6F5EE';
      fg = '#2F6653';
      symbol = '</>';
      break;
    case 'reading':
      bg = '#EBF3F8';
      fg = '#34617D';
      symbol = '📖';
      break;
    case 'researching':
      bg = '#EFEBF4';
      fg = '#5A4A70';
      symbol = '🔍';
      break;
    case 'testing':
      bg = '#E6F5EE';
      fg = '#2F6653';
      symbol = '🧪';
      break;
    case 'planning':
      bg = '#FAF2DE';
      fg = '#8F5C0C';
      symbol = '📋';
      break;
    case 'running_command':
      bg = '#EBF0F5';
      fg = '#3C5368';
      symbol = '>_';
      break;
    case 'waiting':
      bg = '#FFF4DC';
      fg = '#8F5C0C';
      symbol = '⏳';
      break;
    case 'submitting':
      bg = '#E6F5EE';
      fg = '#2F6653';
      symbol = '📤';
      break;
    case 'processing':
    case 'unknown':
      bg = '#F3ECE2';
      fg = '#7A6250';
      symbol = '⋯';
      break;
    default:
      bg = '#F3ECE2';
      fg = '#7A6250';
      symbol = '•';
  }

  ctx.save();
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#5C4330';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 13, by - 11, 26, 18, 8);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 10px "Segoe UI Emoji", "PingFang SC", sans-serif';
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, x, by - 2);

  // Real step checklist mini progress bar ONLY when update_steps reported real counts
  if (stepProgress && stepProgress.total > 0) {
    const pct = Math.max(0, Math.min(1, stepProgress.completed / stepProgress.total));
    ctx.fillStyle = 'rgba(61, 44, 33, 0.25)';
    ctx.fillRect(x - 11, by + 9, 22, 3);
    ctx.fillStyle = '#4EA885';
    ctx.fillRect(x - 11, by + 9, Math.round(22 * pct), 3);
  }
  ctx.restore();
}
