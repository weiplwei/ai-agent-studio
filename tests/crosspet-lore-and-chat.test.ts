import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VALID_CROSSPET_IDS, type CrossPetCharacterId } from '@studio/shared';
import {
  getCrossPetBaseId,
  getCrossPetGreeting,
  getCrossPetPersona,
  getSignatureActionsForCharacter,
  pickCrossPetLine,
  pickSignatureAction,
  translateCrossPetLine,
} from '../packages/web/src/studio/crosspet-lore.js';
import {
  CROSSPET_EN_LINES,
  CROSSPET_PAIR_CHAT_DATA,
} from '../packages/web/src/studio/crosspet-lore.generated.js';
import {
  getCrossPetOutfitLabels,
  getDepartmentLabel,
  getWorkStateLabel,
} from '../packages/web/src/studio/i18n.js';
import {
  CROSSPET_PORTRAIT_IDS,
  resolveCrossPetPose,
  resolveCrossPetPortrait,
  resolveSafePoseForCharacter,
  type CrossPetPose,
} from '../packages/web/src/studio/crosspet-sprites.js';
import {
  FESTIVAL_CATALOG,
  FESTIVAL_ORDER,
  detectCalendarFestival,
  resolveActiveFestival,
} from '../packages/web/src/studio/festivals.js';
import {
  pickRandomSlacking,
  resolveAnticRenderState,
  startBonkAntic,
  startCoaxAntic,
  startSignatureAntic,
} from '../packages/web/src/studio/lounge-antics.js';
import {
  getPairChatDisplayForActor,
  getPairChatPartnerPose,
  pickPairChatDialog,
  pickRandomChatPair,
  startPairChat,
  type PairChatParticipant,
} from '../packages/web/src/studio/pair-chat.js';

describe('CrossPet character lore, signature poses & pair-chat theater', () => {
  it('provides persona profiles, greetings, and fallback lines for all 27 playable characters/skins', () => {
    const allIds = Array.from(VALID_CROSSPET_IDS);
    expect(allIds.length).toBe(27);

    const altPersonaSkins: CrossPetCharacterId[] = [
      'claude-saint',
      'gpt-onesie',
      'gemini-magician',
      'deepseek-hoodie',
      'kimi-street',
      'qwen-office',
    ];

    for (const id of allIds) {
      const persona = getCrossPetPersona(id);
      expect(persona.title.length, `missing title for ${id}`).toBeGreaterThan(0);
      expect(persona.archetype.length, `missing archetype for ${id}`).toBeGreaterThan(0);
      expect(persona.speechStyle.length, `missing speechStyle for ${id}`).toBeGreaterThan(0);
      expect(persona.greeting.length, `missing greeting for ${id}`).toBeGreaterThan(0);
      expect(getCrossPetGreeting(id)).toBe(persona.greeting);
      expect(persona.hasAltPersona).toBe(altPersonaSkins.includes(id));

      // Even skins without local lines (e.g. gpt-astra) cleanly inherit base lines
      const line = pickCrossPetLine(id, ['idle', 'happy'], '__FALLBACK__', () => 0);
      expect(line).not.toBe('__FALLBACK__');
    }

    // Verify specific upstream canon details
    expect(getCrossPetPersona('hunyuan').archetype).toContain('算盘');
    expect(getCrossPetPersona('deepseek-hoodie').greeting).toContain('Claude');
    expect(getCrossPetPersona('gemini-antigravity').greeting).toContain('水手服');
    expect(getCrossPetPersona('qwen-office').hasAltPersona).toBe(true);
    expect(getCrossPetPersona('kimi-street').hasAltPersona).toBe(true);
  });

  it('verifies every signature pose + listening exists on disk, is safe across all 27x43 combinations, and is whitelisted in package-plugin.mjs', () => {
    const root = path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'crosspet');
    const pkgScript = fs.readFileSync(
      path.resolve(process.cwd(), 'scripts', 'package-plugin.mjs'),
      'utf8',
    );

    const signatureAndChatPoses: CrossPetPose[] = [
      'listening',
      'float',
      'clawd',
      'eat',
      'slack',
      'swim',
      'conduct',
      'factcheck',
      'sass',
      'masked',
      'soldout',
      'starspin',
      'gift',
      'filming',
      'penguin_scarf',
    ];

    for (const pose of signatureAndChatPoses) {
      expect(pkgScript, `scripts/package-plugin.mjs missing pose ${pose}`).toContain(`'${pose}'`);
    }

    for (const id of VALID_CROSSPET_IDS) {
      // Every declared signature action for this character/skin must exist on disk directly
      const sigs = getSignatureActionsForCharacter(id);
      for (const s of sigs) {
        expect(resolveSafePoseForCharacter(id, s.pose)).toBe(s.pose);
        const f = path.join(root, id, `${s.pose}.webp`);
        expect(fs.existsSync(f), `missing signature sprite ${id}/${s.pose}.webp`).toBe(true);
      }

      // Cross-character safety: requesting ANY signature pose on ANY skin resolves to an existing sprite file
      for (const pose of signatureAndChatPoses) {
        const safe = resolveSafePoseForCharacter(id, pose);
        const f = path.join(root, id, `${safe}.webp`);
        expect(fs.existsSync(f), `resolved pose ${id}/${safe}.webp missing (from ${pose})`).toBe(true);
      }
    }
  });

  it('triggers character-voiced lounge antics and signature moves cleanly', () => {
    const hySig = pickSignatureAction('hunyuan', () => 0);
    expect(hySig?.pose).toBe('penguin_scarf');
    expect(hySig?.line.length).toBeGreaterThan(0);

    const antic = startSignatureAntic(1000, 'deepseek', () => 0);
    expect(antic.phase).toBe('slacking');
    expect(antic.slackingKind).toBe('signature');
    expect(antic.signaturePose).toBe('eat');

    const rendered = resolveAnticRenderState(antic, 1500, 'deepseek', false);
    expect(rendered?.poseOverride).toBe('eat');

    // Random slacking at rng=0.9 hits signature branch for characters with signature actions
    const randSig = pickRandomSlacking(1000, 'minimax', () => 0.9);
    expect(randSig.slackingKind).toBe('signature');
    expect(randSig.signaturePose).toBe('filming');

    // GPT has no goofy idleAction -> falls back gracefully without crashing
    const gptSig = startSignatureAntic(1000, 'gpt', () => 0);
    expect(gptSig.signaturePose).toBe('proud');

    const hyBonk = startBonkAntic(1000, '混元', 'hunyuan', () => 0);
    expect(hyBonk.bubbleText).toContain('🪵');
    const dsCoax = startCoaxAntic(1000, 'DeepSeek', 'deepseek', () => 0);
    expect(dsCoax.bubbleText).toContain('🫧');
  });

  it('supports all 55 base pairs, 6 skin pairs, 3 crossover combos, outfit compliments, and staggered turn timing', () => {
    expect(Object.keys(CROSSPET_PAIR_CHAT_DATA.lines).length).toBe(55);
    expect(Object.keys(CROSSPET_PAIR_CHAT_DATA.skinPairs).length).toBe(6);
    expect(Object.keys(CROSSPET_PAIR_CHAT_DATA.combos).length).toBe(3);

    const baseIds: CrossPetCharacterId[] = [
      'claude',
      'deepseek',
      'gemini',
      'glm',
      'gpt',
      'grok',
      'qwen',
      'kimi',
      'doubao',
      'minimax',
      'hunyuan',
    ];

    // Verify every single pair of the 11 base characters produces a valid 2+ turn script
    for (let i = 0; i < baseIds.length; i += 1) {
      for (let j = i + 1; j < baseIds.length; j += 1) {
        const a: PairChatParticipant = { key: `roster:${baseIds[i]}`, name: baseIds[i], crosspetId: baseIds[i] };
        const b: PairChatParticipant = { key: `roster:${baseIds[j]}`, name: baseIds[j], crosspetId: baseIds[j] };
        const dlg = pickPairChatDialog(a, b, () => 0);
        expect(dlg && dlg.length >= 2, `missing pair-chat for ${baseIds[i]}+${baseIds[j]}`).toBe(true);
      }
    }

    // Same base character cannot pair-chat with itself
    const sameA: PairChatParticipant = { key: 'roster:1', name: 'Gemini A', crosspetId: 'gemini' };
    const sameB: PairChatParticipant = { key: 'roster:2', name: 'Gemini B', crosspetId: 'gemini-antigravity' };
    expect(getCrossPetBaseId(sameA.crosspetId)).toBe(getCrossPetBaseId(sameB.crosspetId));
    expect(pickPairChatDialog(sameA, sameB)).toBeNull();

    // Crossover combo (claude-saint + gpt-onesie) and staggered turn timeline
    const saint: PairChatParticipant = { key: 'roster:emp-dev-1', name: 'Claude', crosspetId: 'claude-saint' };
    const onesie: PairChatParticipant = { key: 'roster:emp-arch', name: 'GPT', crosspetId: 'gpt-onesie' };
    const chat = startPairChat(saint, onesie, 10_000, () => 0.1);
    expect(chat).not.toBeNull();
    expect(chat!.turns.length).toBeGreaterThanOrEqual(2);

    const firstKey = chat!.turns[0].actorKey;
    const secondKey = firstKey === saint.key ? onesie.key : saint.key;
    const secondId = secondKey === saint.key ? saint.crosspetId : onesie.crosspetId;

    // At t=0: first speaker shows bubble, second speaker listens attentively without bubble yet
    const firstNow = getPairChatDisplayForActor(chat, firstKey, 10_100);
    expect(firstNow?.bubbleText).toContain('💬');
    expect(firstNow?.isSpeaking).toBe(true);
    expect(getPairChatDisplayForActor(chat, secondKey, 10_100)).toBeNull();
    expect(getPairChatPartnerPose(chat, secondKey, secondId, 10_100)).toBe('listening');

    // After reply starts: both bubbles are readable together, second speaker is active
    const replyAt = chat!.turns[1].startAt + 100;
    const secondNow = getPairChatDisplayForActor(chat, secondKey, replyAt);
    expect(secondNow?.bubbleText).toContain('💬');
    expect(secondNow?.isSpeaking).toBe(true);
    expect(getPairChatDisplayForActor(chat, firstKey, replyAt)).not.toBeNull();

    // After expiry: both clear cleanly
    expect(getPairChatDisplayForActor(chat, firstKey, chat!.expiresAt + 1)).toBeNull();
    expect(getPairChatPartnerPose(chat, secondKey, secondId, chat!.expiresAt + 1)).toBeNull();

    // Preferred participant pairing
    const picked = pickRandomChatPair(
      [
        saint,
        onesie,
        { key: 'roster:emp-hunyuan', name: '混元', crosspetId: 'hunyuan' },
      ],
      'roster:emp-hunyuan',
      () => 0,
    );
    expect(picked).not.toBeNull();
    expect(picked!.some((p) => p.key === 'roster:emp-hunyuan')).toBe(true);
  });

  it('translates character personas, greetings, lines, UI labels, and pair-chat turns into English when lang is en', () => {
    expect(Object.keys(CROSSPET_EN_LINES).length).toBeGreaterThan(4000);

    for (const id of VALID_CROSSPET_IDS) {
      const enPersona = getCrossPetPersona(id, 'en');
      expect(enPersona.title.length, `missing EN title for ${id}`).toBeGreaterThan(0);
      expect(enPersona.greeting.length, `missing EN greeting for ${id}`).toBeGreaterThan(0);
      const enOutfit = getCrossPetOutfitLabels(id, '', '', 'en');
      expect(enOutfit.shortLabel.length).toBeGreaterThan(0);
      expect(enOutfit.fullLabel.length).toBeGreaterThan(0);
    }

    expect(translateCrossPetLine('我在这儿～', 'en')).toBe("I'm right here.");
    expect(getWorkStateLabel('coding', 'en')).toBe('Coding');
    expect(getDepartmentLabel('hq', 'en')).toBe('Command HQ');

    const hySigEn = pickSignatureAction('hunyuan', () => 0, 'en');
    expect(hySigEn?.label).toBe('Penguin Scarf');

    const enChat = startPairChat(
      { key: 'roster:emp-dev-1', name: 'Claude', crosspetId: 'claude' },
      { key: 'roster:emp-gm', name: 'Gemini', crosspetId: 'gemini' },
      5000,
      () => 0,
      'en',
    );
    expect(enChat).not.toBeNull();
    expect(/[a-zA-Z]/.test(enChat!.turns[0].text)).toBe(true);
    expect(/[a-zA-Z]/.test(enChat!.turns[1].text)).toBe(true);
  });

  it('resolves full-body reference portraits on disk for all 27 characters/skins with exact skin art where available', () => {
    const portraitDir = path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'portraits');
    expect(CROSSPET_PORTRAIT_IDS.size).toBe(19);

    for (const id of CROSSPET_PORTRAIT_IDS) {
      const f = path.join(portraitDir, `${id}.webp`);
      expect(fs.existsSync(f), `missing portrait ${id}.webp`).toBe(true);
    }

    for (const id of VALID_CROSSPET_IDS) {
      const resolved = resolveCrossPetPortrait(id);
      const f = path.join(portraitDir, `${resolved.portraitId}.webp`);
      expect(fs.existsSync(f), `resolved portrait ${resolved.portraitId}.webp missing for ${id}`).toBe(true);
      expect(resolved.isExactSkin).toBe(CROSSPET_PORTRAIT_IDS.has(id));
    }

    expect(resolveCrossPetPortrait('gemini-magician')).toEqual({
      portraitId: 'gemini-magician',
      isExactSkin: true,
    });
    expect(resolveCrossPetPortrait('gemini-winter')).toEqual({
      portraitId: 'gemini',
      isExactSkin: false,
    });
    expect(resolveCrossPetPortrait('hunyuan')).toEqual({
      portraitId: 'hunyuan',
      isExactSkin: true,
    });
  });

  it('detects Gregorian/Lunar festivals accurately and safely resolves all 8 festival poses across 27 outfits', () => {
    expect(detectCalendarFestival(new Date(2026, 11, 31))).toBe('newyear');
    expect(detectCalendarFestival(new Date(2027, 0, 1))).toBe('newyear');
    expect(detectCalendarFestival(new Date(2027, 1, 6))).toBe('spring');
    expect(detectCalendarFestival(new Date(2027, 1, 20))).toBe('lantern');
    expect(detectCalendarFestival(new Date(2027, 5, 9))).toBe('dragonboat');
    expect(detectCalendarFestival(new Date(2027, 8, 15))).toBe('midautumn');
    expect(detectCalendarFestival(new Date(2027, 9, 1))).toBe('national');
    expect(detectCalendarFestival(new Date(2027, 9, 31))).toBe('halloween');
    expect(detectCalendarFestival(new Date(2027, 11, 25))).toBe('christmas');
    expect(detectCalendarFestival(new Date(2027, 6, 15))).toBeNull();

    expect(resolveActiveFestival('off', new Date(2027, 0, 1))).toBeNull();
    expect(resolveActiveFestival('spring', new Date(2027, 6, 15))?.id).toBe('spring');

    const root = path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'crosspet');
    const pkgScript = fs.readFileSync(
      path.resolve(process.cwd(), 'scripts', 'package-plugin.mjs'),
      'utf8',
    );

    for (const fid of FESTIVAL_ORDER) {
      const pose = FESTIVAL_CATALOG[fid].pose;
      expect(pkgScript, `package-plugin.mjs missing ${pose}`).toContain(`'${pose}'`);
      for (const id of VALID_CROSSPET_IDS) {
        const safe = resolveSafePoseForCharacter(id, pose);
        const f = path.join(root, id, `${safe}.webp`);
        expect(fs.existsSync(f), `missing festival pose ${id}/${safe}.webp (from ${pose})`).toBe(true);
      }
    }

    // Idle unbound staff shows festival pose, while active working staff NEVER overrides real work state
    expect(resolveCrossPetPose('idle', false, false, 0, true, 'hunyuan', 0, 'fest_newyear')).toBe(
      'fest_newyear',
    );
    expect(resolveCrossPetPose('coding', false, true, 0, true, 'hunyuan', 0, 'fest_newyear')).toBe(
      'writing',
    );
  });
});
