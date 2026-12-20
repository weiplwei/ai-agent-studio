import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConversationApiAdapter } from '../packages/server/src/adapters/conversation-api-adapter.js';
import { inspectGitWorkspace } from '../packages/server/src/adapters/git-adapter.js';
import { loadLoungeStats, recordLoungeStat } from '../packages/web/src/studio/lounge-antics.js';
import { earnSouvenir, loadSouvenirs } from '../packages/web/src/studio/souvenirs.js';

const tempDirs: string[] = [];
afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('Adapters, forward-event hook & opaque-origin sandbox guards', () => {
  it('ConversationApiAdapter enforces loopback-only ANTIGRAVITY_LS_ADDRESS and strips http:// safely', () => {
    const valid = new ConversationApiAdapter({
      ANTIGRAVITY_LS_ADDRESS: 'http://127.0.0.1:43210',
      ANTIGRAVITY_CSRF_TOKEN: 'tok',
    });
    expect(valid.getStatus().available).toBe(true);

    const external = new ConversationApiAdapter({
      ANTIGRAVITY_LS_ADDRESS: 'evil.example.com:443',
      ANTIGRAVITY_CSRF_TOKEN: 'tok',
    });
    expect(external.getStatus().available).toBe(false);
    expect(external.getStatus().reason).toContain('环回');
  });

  it('git-adapter rejects non-directory paths cleanly', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-git-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'plain.txt');
    fs.writeFileSync(filePath, 'hello', 'utf8');

    const fileRes = await inspectGitWorkspace(filePath);
    expect(fileRes.available).toBe(false);

    const nonGitRes = await inspectGitWorkspace(dir);
    expect(nonGitRes.available).toBe(false);
  });

  it('forward-event.mjs targets cli.js (not index.js) and stays fail-open on empty/invalid stdin', () => {
    const hookPath = path.resolve(process.cwd(), 'plugin', 'antigravity-studio', 'hooks', 'forward-event.mjs');
    const source = fs.readFileSync(hookPath, 'utf8');
    expect(source).toContain("'cli.js'");
    expect(source).not.toContain("'index.js'");

    const res = spawnSync(process.execPath, [hookPath], {
      input: '',
      encoding: 'utf8',
      timeout: 5000,
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('{}');
  });

  it('souvenirs & lounge-antics survive throwing localStorage getters and isolate Demo mode', () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        get localStorage() {
          throw new Error('SecurityError: opaque origin');
        },
      },
    });
    try {
      expect(loadSouvenirs(false)).toEqual([]);
      expect(earnSouvenir([], 'pet', false).added).toBe(true);
      expect(loadLoungeStats(false).bonkCount).toBe(0);
      expect(recordLoungeStat('bonk', undefined, false).bonkCount).toBe(1);
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
      }
    }

    // Demo mode must never touch live storage
    expect(loadLoungeStats(true).bonkCount).toBe(0);
    expect(recordLoungeStat('whip', undefined, true).whipCount).toBe(1);
  });
});
