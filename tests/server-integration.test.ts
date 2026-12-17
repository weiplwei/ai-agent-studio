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

    // Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean };
    expect(health.ok).toBe(true);

    // Connect WebSocket and receive initial snapshot
    const ws = new WebSocket(`ws://127.0.0.1:${booted.serverHandle.port}/ws`);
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
      headers: { 'Content-Type': 'application/json' },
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

    const exportRes = await fetch(`${baseUrl}/api/export`);
    expect(exportRes.status).toBe(200);
    const exportText = await exportRes.text();
    expect(exportText).not.toContain('super-secret-jwt-value-12345');

    // Standalone mode must refuse direct task dispatch honestly with HTTP 501
    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test dispatch', prompt: 'Run check' }),
    });
    const taskJson = (await taskRes.json()) as { task: { id: string } };
    const dispatchRes = await fetch(`${baseUrl}/api/tasks/${taskJson.task.id}/dispatch`, { method: 'POST' });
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

    // Verify PNA preflight for https sandbox origin
    const preflight = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://antigravity-sandbox.googleusercontent.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Private-Network': 'true',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-private-network')).toBe('true');

    // Verify POST outfit mutation updates both Live and Demo rosters immediately
    const patchRes = await fetch(`${baseUrl}/api/roster/emp-gm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appearance: { crosspetId: 'gemini-magician' } }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { ok: boolean; snapshot: { roster: Array<{ id: string; appearance: { crosspetId?: string } }> } };
    expect(patchJson.ok).toBe(true);
    expect(patchJson.snapshot.roster.find((r) => r.id === 'emp-gm')?.appearance.crosspetId).toBe('gemini-magician');

    await fetch(`${baseUrl}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'demo' }),
    });
    const demoState = (await (await fetch(`${baseUrl}/api/state?mode=demo`)).json()) as {
      roster: Array<{ id: string; appearance: { crosspetId?: string } }>;
    };
    expect(demoState.roster.find((r) => r.id === 'emp-gm')?.appearance.crosspetId).toBe('gemini-magician');
    booted.demoAdapter.stop();
  });
});
