import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VALID_CROSSPET_IDS, type CrossPetCharacterId } from '@studio/shared';
import {
  CROSSPET_CATALOG,
  resolveSafePoseForCharacter,
  type CrossPetPose,
} from '../packages/web/src/studio/crosspet-sprites.js';
import {
  clearAnticOnLiveBind,
  computeLoungeAchievements,
  createIdleAntic,
  pickRandomSlacking,
  resolveAnticRenderState,
  selectWhipSupervisor,
  startBonkAntic,
  startCaughtAntic,
  startCoaxAntic,
  startNoodleDanceAntic,
  startRallyAntic,
  type LoungeAnticState,
} from '../packages/web/src/studio/lounge-antics.js';

describe('Lounge slacking, catching & whip supervision antics', () => {
  it('picks varied slacking presets with character-matched noodle theme', () => {
    const claudeSlack = pickRandomSlacking(1000, 'claude', () => 0);
    expect(claudeSlack.phase).toBe('slacking');
    expect(claudeSlack.slackingKind).toBe('noodle_dance');
    expect(claudeSlack.noodleVariant).toBe('tomato');
    expect(claudeSlack.expiresAt).toBeGreaterThan(1000);

    const dsSlack = pickRandomSlacking(1000, 'deepseek', () => 0.3);
    expect(dsSlack.phase).toBe('slacking');
    expect(dsSlack.slackingKind).toBe('nap');
    expect(dsSlack.noodleVariant).toBe('seafood');

    const hySlack = pickRandomSlacking(1000, 'hunyuan', () => 0);
    expect(hySlack.noodleVariant).toBe('tomato');
  });

  it('pairs ideal whip supervisors including reverse DeepSeek-whips-GPT Easter egg', () => {
    const candidates = [
      { key: 'roster:emp-gm', name: 'Gemini', crosspetId: 'gemini' as CrossPetCharacterId },
      { key: 'roster:emp-arch', name: 'GPT', crosspetId: 'gpt' as CrossPetCharacterId },
      { key: 'roster:emp-eng', name: 'Claude', crosspetId: 'claude' as CrossPetCharacterId },
      { key: 'roster:emp-ds', name: 'DeepSeek', crosspetId: 'deepseek' as CrossPetCharacterId },
    ];

    const forClaude = selectWhipSupervisor('roster:emp-eng', 'claude', candidates);
    expect(forClaude?.name).toBe('GPT');
    expect(forClaude?.heartTip).toBe(false);

    const forDeepSeek = selectWhipSupervisor('roster:emp-ds', 'deepseek', candidates);
    expect(forDeepSeek?.name).toBe('GPT');
    expect(forDeepSeek?.heartTip).toBe(false);

    const forGpt = selectWhipSupervisor('roster:emp-arch', 'gpt', candidates);
    expect(forGpt?.name).toBe('DeepSeek');
    expect(forGpt?.heartTip).toBe(true);

    const forOther = selectWhipSupervisor('roster:emp-qa', 'qwen', candidates);
    expect(forOther?.name).toBe('Gemini');
    expect(forOther?.heartTip).toBe(false);

    const alone = selectWhipSupervisor('roster:emp-eng', 'claude', [candidates[2]]);
    expect(alone).toBeNull();
  });

  it('resolves hover peek, multi-stage bonk, coax, rally, and whip poses safely', () => {
    const slack = startNoodleDanceAntic(1000, 'claude');
    const peeked = resolveAnticRenderState(slack, 1500, 'claude', true);
    expect(peeked?.poseOverride).toBe('edge_left_peek');
    expect(peeked?.isHoverPeek).toBe(true);

    const caught = startCaughtAntic(1000, 'Claude', true);
    expect(resolveAnticRenderState(caught, 1200, 'claude', false)?.poseOverride).toBe('surprised');
    expect(resolveAnticRenderState(caught, 2100, 'claude', false)?.poseOverride).toBe('oops');

    const bonk = startBonkAntic(1000, 'Claude');
    expect(resolveAnticRenderState(bonk, 1500, 'claude', false)?.poseOverride).toBe('dizzy');
    expect(resolveAnticRenderState(bonk, 3000, 'claude', false)?.poseOverride).toBe('sorry');
    expect(resolveAnticRenderState(bonk, 3000, 'gpt', false)?.poseOverride).toBe('puffed');
    expect(resolveAnticRenderState(bonk, 4800, 'gpt', false)?.poseOverride).toBe('roll_call');

    const coax = startCoaxAntic(1000, 'Claude');
    expect(resolveAnticRenderState(coax, 1200, 'claude', false)?.poseOverride).toBe('pat-2');
    expect(resolveAnticRenderState(coax, 1200, 'claude-saint', false)?.poseOverride).toBe('pat');
    expect(resolveAnticRenderState(coax, 3000, 'claude', false)?.poseOverride).toBe('coaxed');
    expect(resolveAnticRenderState(coax, 4000, 'claude', false)?.poseOverride).toBe('forgiven');

    const rally = startRallyAntic(1000, true);
    expect(resolveAnticRenderState(rally, 1200, 'gemini', false)?.poseOverride).toBe('surprised');
    expect(resolveAnticRenderState(rally, 2500, 'gemini', false)?.poseOverride).toBe('roll_call');

    const whipped: LoungeAnticState = {
      phase: 'whipped',
      startedAt: 1000,
      expiresAt: 9000,
      bubbleText: 'test',
      partnerKey: 'roster:emp-arch',
    };
    expect(resolveAnticRenderState(whipped, 1200, 'claude', false, null)?.poseOverride).toBe('oops');
    expect(
      resolveAnticRenderState(whipped, 1100, 'claude', false, { x: 10, y: 10 })?.poseOverride,
    ).toBe('swamped_left');
    expect(
      resolveAnticRenderState(whipped, 1400, 'claude', false, { x: 10, y: 10 })?.poseOverride,
    ).toBe('swamped_right');
  });

  it('clears paired whip supervision cleanly when either actor becomes live-bound', () => {
    const map = new Map<string, { antic: LoungeAnticState }>([
      [
        'roster:emp-eng',
        {
          antic: {
            phase: 'whipped',
            startedAt: 1000,
            expiresAt: 9000,
            bubbleText: 'whipped',
            partnerKey: 'roster:emp-arch',
          },
        },
      ],
      [
        'roster:emp-arch',
        {
          antic: {
            phase: 'supervising',
            startedAt: 1000,
            expiresAt: 9000,
            bubbleText: 'supervising',
            partnerKey: 'roster:emp-eng',
          },
        },
      ],
    ]);

    clearAnticOnLiveBind(map, 'roster:emp-eng');
    expect(map.get('roster:emp-eng')?.antic.phase).toBe('none');
    expect(map.get('roster:emp-arch')?.antic.phase).toBe('none');
    expect(createIdleAntic().phase).toBe('none');
  });

  it('maps every required lounge & work pose to an existing CrossPet sprite file on disk across all 27 playable outfits and plugin packaging', () => {
    const root = path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'crosspet');
    const allChars = Array.from(VALID_CROSSPET_IDS);
    expect(allChars.length).toBe(27);
    expect(new Set(CROSSPET_CATALOG.map((c) => c.id))).toEqual(new Set(allChars));

    const pkgScript = fs.readFileSync(
      path.resolve(process.cwd(), 'scripts', 'package-plugin.mjs'),
      'utf8',
    );
    for (const ch of allChars) {
      expect(pkgScript, `scripts/package-plugin.mjs missing ${ch}`).toContain(`'${ch}'`);
    }

    const poses: CrossPetPose[] = [
      'idle',
      'writing',
      'reading',
      'searching',
      'thinking',
      'asking',
      'happy',
      'bye',
      'sleeping',
      'yawn',
      'drink',
      'stretch',
      'hum',
      'edge_left_peek',
      'surprised',
      'oops',
      'dizzy',
      'sorry',
      'puffed',
      'roll_call',
      'swamped_left',
      'swamped_right',
      'delegating',
      'proud',
      'running',
      'pat',
      'coaxed',
      'forgiven',
      'float',
    ];

    for (const ch of allChars) {
      for (const pose of poses) {
        const safe = resolveSafePoseForCharacter(ch, pose);
        const filePath = path.join(root, ch, `${safe}.webp`);
        expect(fs.existsSync(filePath), `missing sprite ${ch}/${safe}.webp`).toBe(true);
      }
    }
  });

  it('allows underscore CrossPet poses in MCP sprite loader and blocks path traversal', () => {
    const mcpSource = fs.readFileSync(
      path.resolve(process.cwd(), 'packages', 'mcp-app', 'src', 'mcp-server.ts'),
      'utf8',
    );
    expect(mcpSource).toContain('/^[a-z0-9_-]+$/i.test(pose)');

    const poseRegex = /^[a-z0-9_-]+$/i;
    expect(poseRegex.test('edge_left_peek')).toBe(true);
    expect(poseRegex.test('roll_call')).toBe(true);
    expect(poseRegex.test('swamped_left')).toBe(true);
    expect(poseRegex.test('../secret')).toBe(false);
  });

  it('computes lounge entertainment achievements accurately', () => {
    const achs = computeLoungeAchievements({
      caughtCount: 3,
      rallyCount: 2,
      bonkCount: 2,
      whipCount: 3,
      coaxCount: 1,
    });
    expect(achs.find((a) => a.id === 'ach-lounge-patrol')?.unlocked).toBe(true);
    expect(achs.find((a) => a.id === 'ach-lounge-director')?.unlocked).toBe(true);
    expect(achs.find((a) => a.id === 'ach-lounge-cozy-boss')?.unlocked).toBe(false);
  });
});
