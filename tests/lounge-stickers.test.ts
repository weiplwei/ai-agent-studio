import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bootStudioServer,
  listLoungeStickers,
  matchLoungeSticker,
  resolveSafeLoungeStickerPath,
} from '../packages/server/src/index.js';

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const fn of cleanups.splice(0)) {
    await fn();
  }
});

const SAMPLE_FILENAMES = [
  '6cabd19ef7d4a6f76449cb429e7f41743546316.png',
  'ce56ecb8665d31d5a89a35a435f0b40c3546316.png',
  'claude跳舞.gif',
  'gpt鞭策大肥鱼.gif',
  '大肥鱼.png',
  '大肥鱼喇叭.png',
  '大肥鱼气鼓鼓.png',
  '大肥鱼睡觉.png',
  '大肥鱼跳舞.gif',
  '大肥鱼鞭策gpt.gif',
  '敲打claude.gif',
  '敲打Gemini.gif',
  '敲打GLM.gif',
  '敲打GPT.gif',
  '敲打大肥鱼.webp',
];

function createTempStickerDir(): { tmpRoot: string; stickerDir: string; outsideFile: string } {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-stickers-'));
  const stickerDir = path.join(tmpRoot, 'AI Agent');
  fs.mkdirSync(stickerDir, { recursive: true });
  for (const name of SAMPLE_FILENAMES) {
    fs.writeFileSync(path.join(stickerDir, name), Buffer.from(`fake-bytes:${name}`));
  }
  const outsideFile = path.join(tmpRoot, 'secret.txt');
  fs.writeFileSync(outsideFile, 'secret');
  return { tmpRoot, stickerDir, outsideFile };
}

describe('Local lounge sticker matcher & HTTP endpoints', () => {
  it('matches bonk, whip, noodle dance, rally, and catch clips while returning null for coax', () => {
    const { tmpRoot, stickerDir } = createTempStickerDir();
    cleanups.push(async () => {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const listing = listLoungeStickers(stickerDir);
    expect(listing.exists).toBe(true);
    expect(listing.files.length).toBe(15);

    expect(matchLoungeSticker({ action: 'bonk', target: 'claude' }, stickerDir)?.name).toBe('敲打claude.gif');
    expect(matchLoungeSticker({ action: 'bonk', target: 'gemini' }, stickerDir)?.name).toBe('敲打Gemini.gif');
    expect(matchLoungeSticker({ action: 'bonk', target: 'glm' }, stickerDir)?.name).toBe('敲打GLM.gif');
    expect(matchLoungeSticker({ action: 'bonk', target: 'gpt' }, stickerDir)?.name).toBe('敲打GPT.gif');
    expect(matchLoungeSticker({ action: 'bonk', target: 'deepseek' }, stickerDir)?.name).toBe('敲打大肥鱼.webp');

    fs.writeFileSync(path.join(stickerDir, '敲打混元.gif'), Buffer.from('GIF89a'));
    expect(matchLoungeSticker({ action: 'bonk', target: 'hunyuan' }, stickerDir)?.name).toBe('敲打混元.gif');

    expect(
      matchLoungeSticker({ action: 'whip', supervisor: 'gpt', target: 'deepseek' }, stickerDir)?.name,
    ).toBe('gpt鞭策大肥鱼.gif');
    expect(
      matchLoungeSticker({ action: 'whip', supervisor: 'deepseek', target: 'gpt' }, stickerDir)?.name,
    ).toBe('大肥鱼鞭策gpt.gif');
    expect(
      matchLoungeSticker({ action: 'whip', supervisor: 'gpt', target: 'claude' }, stickerDir),
    ).toBeNull();

    // Automatically picks exact supervisor->target clip if added later
    fs.writeFileSync(path.join(stickerDir, 'gpt鞭策claude.gif'), Buffer.from('GIF89a'));
    expect(
      matchLoungeSticker({ action: 'whip', supervisor: 'gpt', target: 'claude' }, stickerDir)?.name,
    ).toBe('gpt鞭策claude.gif');

    expect(matchLoungeSticker({ action: 'noodle_dance', target: 'claude' }, stickerDir)?.name).toBe('claude跳舞.gif');
    expect(matchLoungeSticker({ action: 'noodle_dance', target: 'deepseek' }, stickerDir)?.name).toBe('大肥鱼跳舞.gif');
    expect(matchLoungeSticker({ action: 'noodle_dance', target: 'gemini' }, stickerDir)).toBeNull();
    expect(matchLoungeSticker({ action: 'bonk', target: 'kimi' }, stickerDir)).toBeNull();
    expect(matchLoungeSticker({ action: 'rally' }, stickerDir)?.name).toBe('大肥鱼喇叭.png');
    expect(
      matchLoungeSticker({ action: 'catch', target: 'deepseek', slackingKind: 'nap' }, stickerDir)?.name,
    ).toBe('大肥鱼睡觉.png');
    expect(
      matchLoungeSticker({ action: 'catch', target: 'gemini', slackingKind: 'nap' }, stickerDir),
    ).toBeNull();
    expect(
      matchLoungeSticker({ action: 'catch', target: 'deepseek', slackingKind: 'boba' }, stickerDir)?.name,
    ).toBe('大肥鱼气鼓鼓.png');
    expect(matchLoungeSticker({ action: 'coax', target: 'claude' }, stickerDir)).toBeNull();
  });

  it('rejects path traversal and non-image extensions in resolveSafeLoungeStickerPath', () => {
    const { tmpRoot, stickerDir } = createTempStickerDir();
    fs.mkdirSync(path.join(stickerDir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(stickerDir, 'sub', 'nested.gif'), Buffer.from('GIF89a'));
    fs.writeFileSync(path.join(stickerDir, 'notes.txt'), 'not an image');
    cleanups.push(async () => {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    expect(resolveSafeLoungeStickerPath('../secret.txt', stickerDir)).toBeNull();
    expect(resolveSafeLoungeStickerPath('..\\secret.txt', stickerDir)).toBeNull();
    expect(resolveSafeLoungeStickerPath('sub/nested.gif', stickerDir)).toBeNull();
    expect(resolveSafeLoungeStickerPath('notes.txt', stickerDir)).toBeNull();
    expect(resolveSafeLoungeStickerPath('敲打claude.gif\0.png', stickerDir)).toBeNull();
    expect(resolveSafeLoungeStickerPath('敲打claude.gif', stickerDir)?.mimeType).toBe('image/gif');
  });

  it('serves /api/lounge-stickers, /match, and /file over loopback HTTP and blocks traversal', async () => {
    const { tmpRoot, stickerDir } = createTempStickerDir();
    const dataDir = path.join(tmpRoot, 'data');
    const brainDir = path.join(tmpRoot, 'brain');
    fs.mkdirSync(brainDir, { recursive: true });

    const booted = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir,
      antigravityBrainDir: brainDir,
      processEnv: {},
    });
    cleanups.push(async () => {
      await booted.shutdown();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    booted.engine.updateSettings({ loungeStickerDir: stickerDir });
    const baseUrl = `http://127.0.0.1:${booted.serverHandle.port}`;
    const authHeaders = { 'X-Sidecar-Token': booted.apiToken };

    expect((await fetch(`${baseUrl}/api/lounge-stickers`)).status).toBe(403);

    const listRes = await fetch(`${baseUrl}/api/lounge-stickers`, { headers: authHeaders });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { ok: boolean; exists: boolean; files: unknown[] };
    expect(listJson.ok).toBe(true);
    expect(listJson.exists).toBe(true);
    expect(listJson.files.length).toBe(15);

    const matchRes = await fetch(
      `${baseUrl}/api/lounge-stickers/match?action=whip&supervisor=deepseek&target=gpt`,
      { headers: authHeaders },
    );
    expect(matchRes.status).toBe(200);
    const matchJson = (await matchRes.json()) as {
      ok: boolean;
      matched: { name: string; url: string; isAnimated: boolean } | null;
    };
    expect(matchJson.matched?.name).toBe('大肥鱼鞭策gpt.gif');
    expect(matchJson.matched?.isAnimated).toBe(true);

    // Unauthenticated file fetch returns 403; query token succeeds
    expect((await fetch(`${baseUrl}${matchJson.matched!.url}`)).status).toBe(403);

    const fileRes = await fetch(
      `${baseUrl}${matchJson.matched!.url}&token=${encodeURIComponent(booted.apiToken)}`,
    );
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get('content-type')).toBe('image/gif');
    const text = await fileRes.text();
    expect(text).toBe('fake-bytes:大肥鱼鞭策gpt.gif');

    const badRes = await fetch(
      `${baseUrl}/api/lounge-stickers/file?name=${encodeURIComponent('../secret.txt')}&token=${encodeURIComponent(booted.apiToken)}`,
    );
    expect(badRes.status).toBe(404);
  });
});
