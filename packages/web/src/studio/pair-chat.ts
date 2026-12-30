import type { CrossPetCharacterId, StudioLanguage } from '@studio/shared';
import { getCrossPetBaseId, translateCrossPetLine } from './crosspet-lore.js';
import { getStudioLang } from './i18n.js';
import {
  CROSSPET_PAIR_CHAT_DATA,
  type PairChatDialog,
  type PairChatTiers,
} from './crosspet-lore.generated.js';
import { resolveSafePoseForCharacter, type CrossPetPose } from './crosspet-sprites.js';

export interface PairChatParticipant {
  key: string;
  name: string;
  crosspetId: CrossPetCharacterId;
}

export interface ScheduledPairTurn {
  actorKey: string;
  speakerId: CrossPetCharacterId;
  text: string;
  pose: CrossPetPose;
  startAt: number;
  endAt: number;
}

export interface ActivePairChat {
  id: string;
  actorAKey: string;
  actorBKey: string;
  startedAt: number;
  expiresAt: number;
  turns: ScheduledPairTurn[];
}

export interface PairChatActorDisplay {
  bubbleText: string;
  pose: CrossPetPose;
  isSpeaking: boolean;
  partnerKey: string;
}

export const PAIR_CHAT_TURN_GAP_MS = 2500;
export const PAIR_CHAT_LINGER_MS = 5600;

export function inferPairChatPose(
  text: string,
  explicitPose?: string | null,
): CrossPetPose {
  if (explicitPose) {
    if (
      explicitPose === 'happy' ||
      explicitPose === 'listening' ||
      explicitPose === 'puffed' ||
      explicitPose === 'surprised' ||
      explicitPose === 'proud' ||
      explicitPose === 'oops' ||
      explicitPose === 'thinking' ||
      explicitPose === 'idle'
    ) {
      return explicitPose;
    }
  }
  if (/胖/.test(text)) return 'puffed';
  if (/[！～]|嘿嘿|:3/.test(text)) return 'happy';
  if (/？/.test(text)) return 'listening';
  return 'idle';
}

function pairKeyOf(baseA: string, baseB: string): string {
  return baseA < baseB ? `${baseA}+${baseB}` : `${baseB}+${baseA}`;
}

function flattenTiers(tiers: PairChatTiers | undefined): PairChatDialog[] {
  if (!tiers || !Array.isArray(tiers)) return [];
  const out: PairChatDialog[] = [];
  for (const tier of tiers) {
    if (Array.isArray(tier)) {
      for (const dlg of tier) {
        if (Array.isArray(dlg) && dlg.length >= 2) {
          out.push(dlg);
        }
      }
    }
  }
  return out;
}

function pickFrom<T>(arr: T[], rng: () => number): T | null {
  if (arr.length === 0) return null;
  return arr[Math.floor(Math.abs(rng()) * arr.length) % arr.length];
}

export function pickPairChatDialog(
  a: PairChatParticipant,
  b: PairChatParticipant,
  rng: () => number = Math.random,
): PairChatDialog | null {
  const baseA = getCrossPetBaseId(a.crosspetId);
  const baseB = getCrossPetBaseId(b.crosspetId);
  if (baseA === baseB) return null;

  // 1. Special cross-skin combos (e.g. claude-saint + gpt-onesie, claude + deepseek-hoodie)
  const comboKeys = [
    `${a.crosspetId}+${b.crosspetId}`,
    `${b.crosspetId}+${a.crosspetId}`,
    `${a.crosspetId}+${baseB}`,
    `${baseB}+${a.crosspetId}`,
    `${baseA}+${b.crosspetId}`,
    `${b.crosspetId}+${baseA}`,
  ];
  for (const ck of comboKeys) {
    const comboDialogs = flattenTiers(CROSSPET_PAIR_CHAT_DATA.combos[ck]);
    if (comboDialogs.length > 0 && rng() < 0.72) {
      return pickFrom(comboDialogs, rng);
    }
  }

  // 2. Personality-changing skins (SKIN_PAIRS)
  const skinCandidates: PairChatDialog[] = [];
  const skinA = CROSSPET_PAIR_CHAT_DATA.skinPairs[a.crosspetId]?.[baseB];
  if (skinA) skinCandidates.push(...flattenTiers(skinA));
  const skinB = CROSSPET_PAIR_CHAT_DATA.skinPairs[b.crosspetId]?.[baseA];
  if (skinB) skinCandidates.push(...flattenTiers(skinB));
  if (skinCandidates.length > 0 && rng() < 0.68) {
    return pickFrom(skinCandidates, rng);
  }

  // 3. Outfit compliments (OUTFITS + PRAISE) when either peer wears a seasonal/special outfit
  const outfitWearers: Array<{ wearerBase: string; wearerSkin: string; praiserBase: string }> = [];
  if (CROSSPET_PAIR_CHAT_DATA.outfits[a.crosspetId]?.length) {
    outfitWearers.push({ wearerBase: baseA, wearerSkin: a.crosspetId, praiserBase: baseB });
  }
  if (CROSSPET_PAIR_CHAT_DATA.outfits[b.crosspetId]?.length) {
    outfitWearers.push({ wearerBase: baseB, wearerSkin: b.crosspetId, praiserBase: baseA });
  }
  if (outfitWearers.length > 0 && rng() < 0.28) {
    const picked = pickFrom(outfitWearers, rng)!;
    const praisePool =
      CROSSPET_PAIR_CHAT_DATA.praise[picked.praiserBase] ??
      CROSSPET_PAIR_CHAT_DATA.praise['*'] ??
      ['这身衣服真好看！'];
    const replyPool = CROSSPET_PAIR_CHAT_DATA.outfits[picked.wearerSkin] ?? [];
    const praiseLine = pickFrom(praisePool, rng);
    const replyLine = pickFrom(replyPool, rng);
    if (praiseLine && replyLine) {
      return [
        [picked.praiserBase, praiseLine, 'happy'],
        [picked.wearerBase, replyLine, 'happy'],
      ];
    }
  }

  // 4. All 55 base character canon pair dialogues
  const baseKey = pairKeyOf(baseA, baseB);
  const baseDialogs = flattenTiers(CROSSPET_PAIR_CHAT_DATA.lines[baseKey]);
  return pickFrom(baseDialogs, rng);
}

export function startPairChat(
  a: PairChatParticipant,
  b: PairChatParticipant,
  nowMs: number,
  rng: () => number = Math.random,
  lang: StudioLanguage = getStudioLang(),
): ActivePairChat | null {
  const dialog = pickPairChatDialog(a, b, rng);
  if (!dialog || dialog.length === 0) return null;

  const baseA = getCrossPetBaseId(a.crosspetId);
  const baseB = getCrossPetBaseId(b.crosspetId);

  const turns: ScheduledPairTurn[] = [];
  let cursor = nowMs;
  for (let i = 0; i < dialog.length; i += 1) {
    const [who, rawText, explicitPose] = dialog[i];
    const whoBase = getCrossPetBaseId(who);
    const participant = whoBase === baseA ? a : whoBase === baseB ? b : i % 2 === 0 ? a : b;
    const rawPose = inferPairChatPose(rawText, explicitPose);
    const safePose = resolveSafePoseForCharacter(participant.crosspetId, rawPose);
    turns.push({
      actorKey: participant.key,
      speakerId: participant.crosspetId,
      text: translateCrossPetLine(rawText, lang),
      pose: safePose,
      startAt: cursor,
      endAt: cursor + PAIR_CHAT_LINGER_MS,
    });
    if (i < dialog.length - 1) {
      cursor += PAIR_CHAT_TURN_GAP_MS;
    }
  }

  const expiresAt = turns[turns.length - 1].startAt + PAIR_CHAT_LINGER_MS;
  return {
    id: `pc-${nowMs}-${a.key}-${b.key}`,
    actorAKey: a.key,
    actorBKey: b.key,
    startedAt: nowMs,
    expiresAt,
    turns,
  };
}

export function getPairChatDisplayForActor(
  chat: ActivePairChat | null,
  actorKey: string,
  nowMs: number,
): PairChatActorDisplay | null {
  if (!chat || nowMs > chat.expiresAt) return null;
  if (actorKey !== chat.actorAKey && actorKey !== chat.actorBKey) return null;

  const partnerKey = actorKey === chat.actorAKey ? chat.actorBKey : chat.actorAKey;
  let latestOwnTurn: ScheduledPairTurn | null = null;
  let currentSpeakerKey: string | null = null;

  for (const turn of chat.turns) {
    if (nowMs >= turn.startAt) {
      currentSpeakerKey = turn.actorKey;
      if (turn.actorKey === actorKey) {
        latestOwnTurn = turn;
      }
    }
  }

  if (!latestOwnTurn) {
    // Waiting for the partner's first line to finish — show attentive listening pose without bubble yet
    return null;
  }

  return {
    bubbleText: `💬 ${latestOwnTurn.text}`,
    pose: latestOwnTurn.pose,
    isSpeaking: currentSpeakerKey === actorKey,
    partnerKey,
  };
}

export function getPairChatPartnerPose(
  chat: ActivePairChat | null,
  actorKey: string,
  crosspetId: CrossPetCharacterId,
  nowMs: number,
): CrossPetPose | null {
  if (!chat || nowMs > chat.expiresAt) return null;
  if (actorKey !== chat.actorAKey && actorKey !== chat.actorBKey) return null;
  const own = getPairChatDisplayForActor(chat, actorKey, nowMs);
  if (own) return own.pose;
  // Partner is speaking first — listen attentively!
  return resolveSafePoseForCharacter(crosspetId, 'listening');
}

export function pickRandomChatPair(
  candidates: PairChatParticipant[],
  preferredKey?: string | null,
  rng: () => number = Math.random,
): [PairChatParticipant, PairChatParticipant] | null {
  if (candidates.length < 2) return null;

  const distinctPairs: Array<[PairChatParticipant, PairChatParticipant]> = [];
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      if (getCrossPetBaseId(candidates[i].crosspetId) !== getCrossPetBaseId(candidates[j].crosspetId)) {
        distinctPairs.push([candidates[i], candidates[j]]);
      }
    }
  }
  if (distinctPairs.length === 0) return null;

  if (preferredKey) {
    const withPreferred = distinctPairs.filter(
      ([a, b]) => a.key === preferredKey || b.key === preferredKey,
    );
    if (withPreferred.length > 0) {
      return pickFrom(withPreferred, rng);
    }
  }
  return pickFrom(distinctPairs, rng);
}
