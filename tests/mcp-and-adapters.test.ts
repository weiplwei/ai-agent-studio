import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConversationApiAdapter } from '../packages/server/src/adapters/conversation-api-adapter.js';
import { inspectGitWorkspace, resolveGitExecutable } from '../packages/server/src/adapters/git-adapter.js';
import { normalizeHookPayload } from '../packages/server/src/adapters/hook-adapter.js';
import {
  loadConfig,
  migrateLegacyDataDirIfNeeded,
  resolveDefaultDataDir,
  resolveDefaultWebDistDir,
} from '../packages/server/src/config.js';
import { bootStudioServer } from '../packages/server/src/index.js';
import { JsonStore } from '../packages/server/src/storage/json-store.js';
import { DEFAULT_MODEL_ROUTING_POLICY } from '@studio/shared';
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

  it('PreToolUse hook extracts stepProgress and modifiedFiles, git-adapter includes staged diffs, and loadConfig coerces non-loopback host', async () => {
    const stepEv = normalizeHookPayload({
      conversationId: 'hk-conv-1',
      hookEventName: 'PreToolUse',
      stepIdx: 2,
      toolCall: {
        id: 'tc-steps',
        name: 'update_steps',
        args: {
          steps: [
            { title: 'Step A', status: 'done' },
            { title: 'Step B', status: 'in_progress' },
          ],
        },
      },
    });
    expect(stepEv?.stepProgress).toEqual({ completed: 1, total: 2, currentTitle: 'Step B' });

    const editEv = normalizeHookPayload({
      conversationId: 'hk-conv-1',
      hookEventName: 'PreToolUse',
      stepIdx: 3,
      toolCall: {
        id: 'tc-edit',
        name: 'mcp_ink-q--agy-fast_fast_apply_edits',
        args: {
          edits: [
            { path: 'src/first.ts', hunks: [{ target: 'x'.repeat(2200), replacement: 'ok' }] },
            { path: 'src/second.ts', hunks: [{ target: 'a', replacement: 'b' }] },
          ],
        },
      },
    });
    expect(editEv?.modifiedFiles).toEqual(['src/first.ts', 'src/second.ts']);

    const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-git-staged-'));
    tempDirs.push(repoDir);
    spawnSync('git', ['init'], { cwd: repoDir, windowsHide: true });
    fs.writeFileSync(path.join(repoDir, 'demo.txt'), 'staged content\n', 'utf8');
    spawnSync('git', ['add', 'demo.txt'], { cwd: repoDir, windowsHide: true });
    const gitRes = await inspectGitWorkspace(repoDir);
    expect(gitRes.available).toBe(true);
    expect(gitRes.diffPreview).toContain('staged content');
    expect(gitRes.diffPreview).toContain('Staged');

    const prevHost = process.env.STUDIO_HOST;
    const prevAllow = process.env.STUDIO_ALLOW_NON_LOOPBACK;
    try {
      process.env.STUDIO_HOST = '0.0.0.0';
      delete process.env.STUDIO_ALLOW_NON_LOOPBACK;
      expect(loadConfig().host).toBe('127.0.0.1');
    } finally {
      if (prevHost === undefined) delete process.env.STUDIO_HOST;
      else process.env.STUDIO_HOST = prevHost;
      if (prevAllow === undefined) delete process.env.STUDIO_ALLOW_NON_LOOPBACK;
      else process.env.STUDIO_ALLOW_NON_LOOPBACK = prevAllow;
    }
  });

  it('resolveDefaultWebDistDir resolves built packages/web/dist instead of uncompiled packages/web', () => {
    const resolved = resolveDefaultWebDistDir();
    expect(resolved.replace(/\\/g, '/').endsWith('/packages/web/dist')).toBe(true);
    const html = fs.readFileSync(path.join(resolved, 'index.html'), 'utf8');
    expect(html).not.toContain('/src/main.tsx');
    expect(html).toContain('/assets/');
  });

  it('resolves plugin dataDir to user home, migrates legacy plugin data non-destructively, and recovers corrupt JSON via .bak/.corrupt', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-data-rel-'));
    tempDirs.push(tmpRoot);

    // 1) Plugin root (without packages/server/package.json) defaults to ~/.gemini/antigravity/studio-data
    const fakePluginRoot = path.join(tmpRoot, 'plugin-root');
    const fakeHome = path.join(tmpRoot, 'home');
    fs.mkdirSync(path.join(fakePluginRoot, 'data'), { recursive: true });
    fs.mkdirSync(fakeHome, { recursive: true });
    const pluginDataDir = resolveDefaultDataDir(fakePluginRoot, fakeHome);
    expect(pluginDataDir).toBe(path.join(fakeHome, '.gemini', 'antigravity', 'studio-data'));

    // Source repo root stays at <repo>/data
    expect(resolveDefaultDataDir(process.cwd(), fakeHome)).toBe(path.join(process.cwd(), 'data'));

    // 2) One-time non-destructive migration copies legacy files and never overwrites existing target data
    fs.writeFileSync(path.join(fakePluginRoot, 'data', 'settings.json'), '{"muted":false}', 'utf8');
    fs.writeFileSync(path.join(fakePluginRoot, 'data', 'fun-stats.json'), '{"souvenirs":["pet"]}', 'utf8');
    expect(migrateLegacyDataDirIfNeeded(path.join(fakePluginRoot, 'data'), pluginDataDir)).toBe(true);
    expect(fs.readFileSync(path.join(pluginDataDir, 'settings.json'), 'utf8')).toBe('{"muted":false}');
    expect(fs.existsSync(path.join(fakePluginRoot, 'data', 'settings.json'))).toBe(true);
    // Second run must be a no-op
    fs.writeFileSync(path.join(pluginDataDir, 'settings.json'), '{"muted":true}', 'utf8');
    expect(migrateLegacyDataDirIfNeeded(path.join(fakePluginRoot, 'data'), pluginDataDir)).toBe(false);
    expect(fs.readFileSync(path.join(pluginDataDir, 'settings.json'), 'utf8')).toBe('{"muted":true}');

    // 3) JsonStore keeps .bak before overwrite, quarantines corrupt JSON to .corrupt-*.json, and restores from .bak
    const storeDir = path.join(tmpRoot, 'store');
    const store = new JsonStore(storeDir);
    const baseSettings = loadConfig({ dataDir: storeDir }).uiDefaults;
    const fullSettings = { ...baseSettings, maxConcurrency: 4, maxVisibleAgents: 18 };
    store.saveSettings({ ...fullSettings, muted: false });
    store.saveSettings({ ...fullSettings, muted: true });
    expect(fs.existsSync(path.join(storeDir, 'settings.json.bak'))).toBe(true);

    // Corrupt settings.json (should recover previous .bak value muted=false and preserve .corrupt file)
    fs.writeFileSync(path.join(storeDir, 'settings.json'), '{CORRUPT_JSON', 'utf8');
    // Corrupt tasks.json with no .bak (should quarantine and emit warning)
    fs.writeFileSync(path.join(storeDir, 'tasks.json'), '[BROKEN', 'utf8');

    const loaded = store.loadAll(fullSettings, DEFAULT_MODEL_ROUTING_POLICY);
    expect(loaded.settings.muted).toBe(false);
    expect(loaded.recoveryWarnings.length).toBe(2);
    const dirFiles = fs.readdirSync(storeDir);
    expect(dirFiles.some((f) => f.startsWith('settings.corrupt-') && f.endsWith('.json'))).toBe(true);
    expect(dirFiles.some((f) => f.startsWith('tasks.corrupt-') && f.endsWith('.json'))).toBe(true);
  });

  it('resolves git via absolute system path and forward-event.mjs authenticates with 0600 runtime apiToken', async () => {
    const gitBin = await resolveGitExecutable();
    expect(gitBin).toBeTruthy();
    expect(path.isAbsolute(gitBin!)).toBe(true);

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-hook-auth-'));
    tempDirs.push(tmpRoot);
    const brainDir = path.join(tmpRoot, 'brain');
    fs.mkdirSync(brainDir, { recursive: true });

    const booted = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir: path.join(tmpRoot, 'data'),
      antigravityBrainDir: brainDir,
      processEnv: {},
    });
    try {
      const hookPath = path.resolve(process.cwd(), 'plugin', 'antigravity-studio', 'hooks', 'forward-event.mjs');
      const res = await new Promise<{ status: number | null; stdout: string }>((resolve, reject) => {
        const child = spawn(process.execPath, [hookPath], {
          env: {
            ...process.env,
            STUDIO_HOOK_URL: `http://127.0.0.1:${booted.serverHandle.port}/api/hooks/event`,
          },
          windowsHide: true,
        });
        let stdout = '';
        child.stdout.on('data', (d) => {
          stdout += d.toString();
        });
        child.on('error', reject);
        child.on('close', (code) => resolve({ status: code, stdout }));
        child.stdin.end(
          JSON.stringify({
            conversationId: 'hook-auth-conv',
            hookEventName: 'SessionStart',
            lastUserInput: 'Authenticated hook check',
          }),
        );
      });
      expect(res.status).toBe(0);
      expect(res.stdout).toBe('{}');
      const snap = booted.engine.getSnapshot('live');
      expect(snap.agents.some((a) => a.conversationId === 'hook-auth-conv')).toBe(true);
    } finally {
      await booted.shutdown();
    }
  });
});
