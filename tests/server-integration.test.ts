import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { bootStudioServer } from '../packages/server/src/index.js';

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const fn of cleanups.splice(0)) {
    await fn();
  }
});

describe('HTTP + WebSocket Server Integration', () => {
  it('serves health/state, ingests hooks over HTTP, pushes updates via WebSocket, and redacts exports', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-int-'));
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

    const baseUrl = `http://127.0.0.1:${booted.serverHandle.port}`;
    const authHeaders = { 'X-Sidecar-Token': booted.apiToken };
    expect(booted.apiToken.length).toBeGreaterThanOrEqual(32);

    // Unauthenticated health check returns minimal payload without leaking pid/webDistDir/capabilities
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    expect(health.ok).toBe(true);
    expect(health.pid).toBeUndefined();
    expect(health.webDistDir).toBeUndefined();
    expect(health.capabilities).toBeUndefined();

    // Authenticated health check returns full details
    const authedHealth = (await (
      await fetch(`${baseUrl}/api/health`, { headers: authHeaders })
    ).json()) as Record<string, unknown>;
    expect(authedHealth.ok).toBe(true);
    expect(typeof authedHealth.pid).toBe('number');
    expect(typeof authedHealth.dataDir).toBe('string');

    // Missing token on /api/state or /api/hooks/event must be rejected with 403 even without Origin
    expect((await fetch(`${baseUrl}/api/state`)).status).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/hooks/event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversationId: 'unauth', hookEventName: 'SessionStart' }),
        })
      ).status,
    ).toBe(403);

    // Connect WebSocket with token and receive initial snapshot
    const ws = new WebSocket(
      `ws://127.0.0.1:${booted.serverHandle.port}/ws?token=${encodeURIComponent(booted.apiToken)}`,
    );
    const messages: unknown[] = [];
    await new Promise<void>((resolve, reject) => {
      ws.on('message', (buf) => {
        messages.push(JSON.parse(buf.toString()));
        if (messages.length === 1) resolve();
      });
      ws.on('error', reject);
    });
    expect(messages.length).toBeGreaterThanOrEqual(1);

    // Post hook event with a fake secret inside command args -> verify redaction
    const hookResp = await fetch(`${baseUrl}/api/hooks/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        conversationId: 'int-conv-1',
        hookEventName: 'PreToolUse',
        stepIdx: 1,
        modelName: 'gemini-4-carbon-high',
        toolCall: {
          id: 'tc-1',
          name: 'edit_file',
          args: { Path: 'src/app.ts', note: 'Bearer super-secret-jwt-value-12345' },
        },
      }),
    });
    expect(hookResp.status).toBe(200);

    // Wait briefly for debounced WS broadcast
    await new Promise((r) => setTimeout(r, 150));

    const exportRes = await fetch(`${baseUrl}/api/export`, { headers: authHeaders });
    expect(exportRes.status).toBe(200);
    const exportText = await exportRes.text();
    expect(exportText).not.toContain('super-secret-jwt-value-12345');

    // Standalone mode must refuse direct task dispatch honestly with HTTP 501
    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ title: 'Test dispatch', prompt: 'Run check' }),
    });
    const taskJson = (await taskRes.json()) as { task: { id: string } };
    const dispatchRes = await fetch(`${baseUrl}/api/tasks/${taskJson.task.id}/dispatch`, {
      method: 'POST',
      headers: authHeaders,
    });
    expect(dispatchRes.status).toBe(501);

    ws.close();
  });

  it('ignores occupied extraPorts (EADDRINUSE) without crashing on WebSocketServer error events', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-eaddr-'));
    const dataDir = path.join(tmpRoot, 'data');
    const brainDir = path.join(tmpRoot, 'brain');
    fs.mkdirSync(brainDir, { recursive: true });

    const occupier = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end('occupied');
    });
    await new Promise<void>((resolve) => occupier.listen(0, '127.0.0.1', () => resolve()));
    const occupiedPort = (occupier.address() as { port: number }).port;

    const booted = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      extraPorts: [occupiedPort],
      dataDir,
      antigravityBrainDir: brainDir,
      processEnv: {},
    });

    cleanups.push(async () => {
      await booted.shutdown();
      await new Promise<void>((resolve) => occupier.close(() => resolve()));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const healthRes = await fetch(`http://127.0.0.1:${booted.serverHandle.port}/api/health`);
    expect(healthRes.status).toBe(200);
    const body = (await healthRes.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it('serves /preload.js, /healthz, CORS headers, and injected single-file HTML for sidecar mode', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-sidecar-'));
    const dataDir = path.join(tmpRoot, 'data');
    const brainDir = path.join(tmpRoot, 'brain');
    const webDir = path.join(tmpRoot, 'web');
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(path.join(webDir, 'dist-single'), { recursive: true });
    fs.writeFileSync(
      path.join(webDir, 'dist-single', 'index.html'),
      '<!doctype html><html><head><script type="module" crossorigin>console.log(1)</script></head><body><div id="root"></div></body></html>',
      'utf8',
    );

    const booted = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir,
      antigravityBrainDir: brainDir,
      webDistDir: webDir,
      preferSingleFileHtml: true,
      sidecarToken: 'tok-abc',
      processEnv: {},
    });

    cleanups.push(async () => {
      await booted.shutdown();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const baseUrl = `http://127.0.0.1:${booted.serverHandle.port}`;
    const healthz = await fetch(`${baseUrl}/healthz`, {
      headers: { Origin: 'plugin://antigravity-studio' },
    });
    expect(healthz.status).toBe(200);
    expect(healthz.headers.get('access-control-allow-origin')).toBe('plugin://antigravity-studio');

    const preload = await fetch(`${baseUrl}/preload.js`);
    expect(preload.status).toBe(200);
    expect(preload.headers.get('content-type')).toContain('javascript');

    const htmlRes = await fetch(`${baseUrl}/`);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('window.__STUDIO_BOOT__=');
    expect(html).toContain('src="/preload.js"');
    expect(html).not.toContain('crossorigin');
    expect(html).not.toContain('/assets/');

    // Verify PNA preflight for exact plugin origin succeeds while googleusercontent.com is rejected
    const preflight = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'plugin://antigravity-studio',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Private-Network': 'true',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-private-network')).toBe('true');

    const gucPreflight = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://antigravity-sandbox.googleusercontent.com',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(gucPreflight.status).toBe(403);

    const sidecarHeaders = { 'Content-Type': 'application/json', 'X-Sidecar-Token': 'tok-abc' };

    // Verify POST outfit mutation updates both Live and Demo rosters immediately
    const patchRes = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'POST',
      headers: sidecarHeaders,
      body: JSON.stringify({ appearance: { crosspetId: 'gemini-magician' } }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { ok: boolean; snapshot: { roster: Array<{ id: string; appearance: { crosspetId?: string } }> } };
    expect(patchJson.ok).toBe(true);
    expect(patchJson.snapshot.roster.find((r) => r.id === 'emp-gm')?.appearance.crosspetId).toBe('gemini-magician');

    await fetch(`${baseUrl}/api/mode`, {
      method: 'POST',
      headers: sidecarHeaders,
      body: JSON.stringify({ mode: 'demo' }),
    });
    const demoState = (await (
      await fetch(`${baseUrl}/api/state?mode=demo`, { headers: { 'X-Sidecar-Token': 'tok-abc' } })
    ).json()) as {
      roster: Array<{ id: string; appearance: { crosspetId?: string } }>;
    };
    expect(demoState.roster.find((r) => r.id === 'emp-gm')?.appearance.crosspetId).toBe('gemini-magician');
    booted.demoAdapter.stop();
  });

  it('enforces Origin/Host/Sidecar-token security, blocks path traversal, and returns 400/413 on bad JSON bodies', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-sec-'));
    const dataDir = path.join(tmpRoot, 'data');
    const brainDir = path.join(tmpRoot, 'brain');
    const webDir = path.join(tmpRoot, 'web');
    const siblingDir = path.join(tmpRoot, 'web-secret');
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(webDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });
    fs.writeFileSync(path.join(webDir, 'index.html'), '<html>ok</html>', 'utf8');
    fs.writeFileSync(path.join(siblingDir, 'leak.txt'), 'SECRET_SIBLING', 'utf8');

    const booted = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir,
      antigravityBrainDir: brainDir,
      webDistDir: webDir,
      sidecarToken: 'sec-tok-123',
      processEnv: {},
    });

    cleanups.push(async () => {
      await booted.shutdown();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const baseUrl = `http://127.0.0.1:${booted.serverHandle.port}`;

    // Origin: null must be rejected with 403 and never emit Access-Control-Allow-Origin: *
    const nullOrigin = await fetch(`${baseUrl}/api/state`, { headers: { Origin: 'null' } });
    expect(nullOrigin.status).toBe(403);
    expect(nullOrigin.headers.get('access-control-allow-origin')).toBeNull();

    // Evil external origin must be rejected
    const evilOrigin = await fetch(`${baseUrl}/api/settings`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ muted: false }),
    });
    expect(evilOrigin.status).toBe(403);

    // Non-loopback Host header must be rejected (DNS rebinding protection)
    const badHostStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: booted.serverHandle.port,
          path: '/api/health',
          headers: { Host: 'rebind.evil.com' },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(badHostStatus).toBe(403);

    const authHeaders = { 'X-Sidecar-Token': 'sec-tok-123' };
    const authJsonHeaders = { 'Content-Type': 'application/json', 'X-Sidecar-Token': 'sec-tok-123' };

    // Exact plugin://antigravity-studio origin requires valid X-Sidecar-Token; arbitrary plugin:// is rejected
    const missingTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'plugin://antigravity-studio' },
    });
    expect(missingTok.status).toBe(403);
    const validTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'plugin://antigravity-studio', ...authHeaders },
    });
    expect(validTok.status).toBe(200);
    const otherPlugin = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'plugin://evil-plugin', ...authHeaders },
    });
    expect(otherPlugin.status).toBe(403);

    // Arbitrary googleusercontent.com and foreign localhost ports must ALWAYS be rejected with 403 (even with token)
    const gucNoTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'https://attacker-demo.googleusercontent.com' },
    });
    expect(gucNoTok.status).toBe(403);
    expect(gucNoTok.headers.get('access-control-allow-origin')).toBeNull();
    const gucWithTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'https://attacker-demo.googleusercontent.com', ...authHeaders },
    });
    expect(gucWithTok.status).toBe(403);

    const otherPortNoTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'http://localhost:1' },
    });
    expect(otherPortNoTok.status).toBe(403);
    const otherPortWithTok = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: 'http://localhost:9999', ...authHeaders },
    });
    expect(otherPortWithTok.status).toBe(403);

    // Same-server origin is allowed when carrying valid token
    const sameOriginOk = await fetch(`${baseUrl}/api/state`, {
      headers: { Origin: baseUrl, ...authHeaders },
    });
    expect(sameOriginOk.status).toBe(200);

    // Missing token even without Origin must return 403
    expect((await fetch(`${baseUrl}/api/state`)).status).toBe(403);

    // HTML entry must NOT emit Access-Control-Allow-Origin (never leak boot token cross-origin)
    const rootCross = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'https://attacker-demo.googleusercontent.com' },
    });
    expect(rootCross.headers.get('access-control-allow-origin')).toBeNull();

    // SSE /api/events rejects missing token, accepts valid ?token= from allowed origin, and caps at 16 connections
    const sseDenied = await fetch(`${baseUrl}/api/events`, {
      headers: { Origin: 'plugin://antigravity-studio' },
    });
    expect(sseDenied.status).toBe(403);
    const sseControllers: AbortController[] = [];
    for (let i = 0; i < 16; i += 1) {
      const ctrl = new AbortController();
      sseControllers.push(ctrl);
      const res = await fetch(`${baseUrl}/api/events?token=sec-tok-123`, {
        headers: { Origin: 'plugin://antigravity-studio' },
        signal: ctrl.signal,
      });
      expect(res.status).toBe(200);
    }
    const sseOverflow = await fetch(`${baseUrl}/api/events?token=sec-tok-123`, {
      headers: { Origin: 'plugin://antigravity-studio' },
    });
    expect(sseOverflow.status).toBe(503);
    for (const ctrl of sseControllers) ctrl.abort();

    // Sensitive directory guards on /api/projects and /api/settings
    const badProjectDir = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        name: 'Bad Root',
        workspacePath: process.platform === 'win32' ? 'C:\\Windows' : '/etc',
      }),
    });
    expect(badProjectDir.status).toBe(400);

    const badStickerDir = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: authJsonHeaders,
      body: JSON.stringify({
        loungeStickerDir: path.join(os.homedir(), '.ssh'),
      }),
    });
    expect(badStickerDir.status).toBe(400);

    // Route enum validation -> 400 on invalid assignedDepartment or roster department
    const badDeptTask = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ title: 'Bad Dept', prompt: 'test', assignedDepartment: 'nonexistent_dept' }),
    });
    expect(badDeptTask.status).toBe(400);

    const badDeptRoster = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ department: 'nonexistent_dept' }),
    });
    expect(badDeptRoster.status).toBe(400);

    // /api/fun-stats validation, persistence, monotonic merge & Demo isolation
    const badSouv = await fetch(`${baseUrl}/api/fun-stats`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ earnSouvenir: 'not_a_badge' }),
    });
    expect(badSouv.status).toBe(400);

    const badAction = await fetch(`${baseUrl}/api/fun-stats`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ recordLounge: 'invalid_action' }),
    });
    expect(badAction.status).toBe(400);

    const earnRes = await fetch(`${baseUrl}/api/fun-stats`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        earnSouvenir: 'dance',
        recordLounge: 'coax',
        merge: { souvenirs: ['pet'], lounge: { caughtCount: 2 } },
      }),
    });
    expect(earnRes.status).toBe(200);
    const earnJson = (await earnRes.json()) as {
      ok: boolean;
      funStats: { souvenirs: string[]; lounge: { caughtCount: number; coaxCount: number } };
    };
    expect(earnJson.ok).toBe(true);
    expect(earnJson.funStats.souvenirs).toEqual(['pet', 'dance']);
    expect(earnJson.funStats.lounge.caughtCount).toBe(2);
    expect(earnJson.funStats.lounge.coaxCount).toBe(1);

    // Demo mode must stay isolated from live fun-stats
    await fetch(`${baseUrl}/api/mode`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ mode: 'demo' }),
    });
    await fetch(`${baseUrl}/api/fun-stats`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ earnSouvenir: 'cheer', recordLounge: 'bonk' }),
    });
    const liveAfterDemo = (await (
      await fetch(`${baseUrl}/api/state?mode=live`, { headers: authHeaders })
    ).json()) as {
      funStats: { souvenirs: string[]; lounge: { bonkCount: number } };
    };
    expect(liveAfterDemo.funStats.souvenirs).not.toContain('cheer');
    expect(liveAfterDemo.funStats.lounge.bonkCount).toBe(0);
    booted.demoAdapter.stop();

    // Missing WS token and evil WS origin must both be rejected during upgrade
    const wsMissingTokRejected = await new Promise<boolean>((resolve) => {
      const badWs = new WebSocket(`ws://127.0.0.1:${booted.serverHandle.port}/ws`);
      badWs.on('unexpected-response', (_req, res) => resolve(res.statusCode === 403));
      badWs.on('error', () => resolve(true));
      badWs.on('open', () => {
        badWs.close();
        resolve(false);
      });
    });
    expect(wsMissingTokRejected).toBe(true);

    const wsRejected = await new Promise<boolean>((resolve) => {
      const badWs = new WebSocket(
        `ws://127.0.0.1:${booted.serverHandle.port}/ws?token=sec-tok-123`,
        { headers: { Origin: 'https://evil.example.com' } },
      );
      badWs.on('unexpected-response', (_req, res) => {
        resolve(res.statusCode === 403);
      });
      badWs.on('error', () => {
        resolve(true);
      });
      badWs.on('open', () => {
        badWs.close();
        resolve(false);
      });
    });
    expect(wsRejected).toBe(true);

    // Static path traversal (sibling prefix / ..) must not leak secret file
    const trav = await fetch(`${baseUrl}/../web-secret/leak.txt`);
    expect(await trav.text()).not.toContain('SECRET_SIBLING');

    // Invalid JSON -> 400; Oversized JSON -> 413
    const badJson = await fetch(`${baseUrl}/api/settings`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: '{not-valid-json',
    });
    expect(badJson.status).toBe(400);

    const huge = await fetch(`${baseUrl}/api/settings`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({ pad: 'a'.repeat(300 * 1024) }),
    });
    expect(huge.status).toBe(413);
  });
});
