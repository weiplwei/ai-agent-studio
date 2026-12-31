import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUDIO_HOOK_URL = process.env.STUDIO_HOOK_URL || 'http://127.0.0.1:4318/api/hooks/event';
const HOOK_PORT = (() => {
  try {
    return new URL(STUDIO_HOOK_URL).port || '4318';
  } catch {
    return '4318';
  }
})();
const USER_TAG = (() => {
  try {
    return (os.userInfo().username || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  } catch {
    return 'default';
  }
})();
const LOCK_PATH = path.join(os.tmpdir(), `ai-agent-studio-autostart-${USER_TAG}-${HOOK_PORT}.lock`);
const RUNTIME_META_PATH = path.join(os.tmpdir(), `ai-agent-studio-runtime-${USER_TAG}-${HOOK_PORT}.json`);
const AUTOSTART_EVENTS = new Set(['SessionStart', 'PreInvocation', 'PreToolUse']);

function readLocalApiToken() {
  const envTok = (process.env.STUDIO_API_TOKEN || process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '').trim();
  if (envTok) return envTok;
  try {
    if (!fs.existsSync(RUNTIME_META_PATH)) return '';
    const parsed = JSON.parse(fs.readFileSync(RUNTIME_META_PATH, 'utf8'));
    return typeof parsed?.apiToken === 'string' ? parsed.apiToken.trim() : '';
  } catch {
    return '';
  }
}

function resolveServerEntry() {
  const candidates = [];
  if (process.env.STUDIO_SERVER_ENTRY) {
    candidates.push(process.env.STUDIO_SERVER_ENTRY);
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Self-contained plugin bundle layout: <plugin>/hooks/forward-event.mjs -> <plugin>/dist/server.mjs
  candidates.push(path.resolve(here, '..', 'dist', 'server.mjs'));

  const pathsFile = path.join(here, 'studio-paths.json');
  try {
    if (fs.existsSync(pathsFile)) {
      const parsed = JSON.parse(fs.readFileSync(pathsFile, 'utf8'));
      if (typeof parsed.serverEntry === 'string' && parsed.serverEntry) {
        candidates.push(parsed.serverEntry);
      }
    }
  } catch {
    // ignore invalid studio-paths.json
  }
  candidates.push(path.resolve(here, '..', '..', '..', 'packages', 'server', 'dist', 'cli.js'));

  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

function acquireStartLock() {
  try {
    const fd = fs.openSync(LOCK_PATH, 'wx');
    fs.writeFileSync(fd, String(Date.now()), 'utf8');
    fs.closeSync(fd);
    return true;
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      try {
        const stat = fs.statSync(LOCK_PATH);
        if (Date.now() - stat.mtimeMs >= 6000) {
          fs.unlinkSync(LOCK_PATH);
          const fd = fs.openSync(LOCK_PATH, 'wx');
          fs.writeFileSync(fd, String(Date.now()), 'utf8');
          fs.closeSync(fd);
          return true;
        }
      } catch {
        // another process won the race
      }
      return false;
    }
    return true;
  }
}

function tryAutoStartStudio(hookEventName) {
  if (!AUTOSTART_EVENTS.has(hookEventName)) return;
  const serverEntry = resolveServerEntry();
  if (!serverEntry) return;
  if (!acquireStartLock()) return;

  const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const bundledWebDir = path.join(pluginRoot, 'web');

  try {
    const child = spawn(process.execPath, [serverEntry, '--host-bound'], {
      cwd: pluginRoot,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: {
        ...process.env,
        STUDIO_HOST_BOUND: '1',
        STUDIO_PORT: HOOK_PORT,
        STUDIO_WATCH_LS_ADDRESS: process.env.ANTIGRAVITY_LS_ADDRESS || '',
        STUDIO_WATCH_PPID: process.ppid > 1 ? String(process.ppid) : '',
        ...(fs.existsSync(path.join(bundledWebDir, 'index.html'))
          ? { STUDIO_WEB_DIST_DIR: bundledWebDir }
          : {}),
      },
    });
    child.unref();
  } catch {
    // Strictly fail-open
  }
}

async function main() {
  const chunks = [];
  for await (const c of process.stdin) {
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return;

  let hookEventName = '';
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.hookEventName === 'string') {
      hookEventName = parsed.hookEventName;
    }
  } catch {
    // ignore parse errors
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300);
  try {
    const apiToken = readLocalApiToken();
    const resp = await fetch(STUDIO_HOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiToken ? { 'X-Sidecar-Token': apiToken } : {}),
      },
      body: raw,
      signal: controller.signal,
    });
    if (!resp.ok && resp.status >= 500) {
      tryAutoStartStudio(hookEventName);
    }
  } catch {
    tryAutoStartStudio(hookEventName);
  } finally {
    clearTimeout(timer);
  }
}

main()
  .catch(() => {})
  .finally(() => {
    process.stdout.write('{}');
  });
