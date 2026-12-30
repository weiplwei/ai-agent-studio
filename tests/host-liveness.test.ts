import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { HostLivenessGuard, parseLoopbackAddress } from '../packages/server/src/core/host-liveness.js';
import {
  bootStudioServer,
  handoffStaleHostBoundServer,
  probeStudioHealth,
  readRuntimeRecord,
} from '../packages/server/src/index.js';

const servers: http.Server[] = [];
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const s of servers.splice(0)) {
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
  for (const fn of cleanups.splice(0)) {
    await fn();
  }
});

describe('HostLivenessGuard', () => {
  it('validates loopback-only addresses and rejects external hosts', () => {
    expect(parseLoopbackAddress('127.0.0.1:5387')).toEqual({ host: '127.0.0.1', port: 5387 });
    expect(parseLoopbackAddress('http://localhost:5387')).toEqual({ host: '127.0.0.1', port: 5387 });
    expect(parseLoopbackAddress('[::1]:5387')).toEqual({ host: '[::1]', port: 5387 });
    expect(parseLoopbackAddress('192.168.1.10:5387')).toBeNull();
    expect(parseLoopbackAddress('example.com:80')).toBeNull();
    expect(parseLoopbackAddress('user@127.0.0.1:5387')).toBeNull();
  });

  it('triggers onExit when mock LS /healthz closes', async () => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ instanceId: 'ls-1', status: 'ok' }));
        return;
      }
      res.writeHead(404).end();
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as AddressInfo).port;

    let exitReason: string | null = null;
    const guard = new HostLivenessGuard({
      lsAddress: `127.0.0.1:${port}`,
      intervalMs: 120,
      timeoutMs: 250,
      maxFailures: 2,
      onExit: (reason) => {
        exitReason = reason;
      },
    });
    guard.start();

    // Wait briefly while healthy
    await new Promise((r) => setTimeout(r, 200));
    expect(exitReason).toBeNull();

    // Close mock LS -> guard should detect and trigger exit
    await new Promise<void>((resolve) => srv.close(() => resolve()));
    await new Promise((r) => setTimeout(r, 500));
    expect(exitReason).toBe('ls_unreachable');
    guard.stop();
  });

  it('triggers onExit when LS instanceId changes (host restarted)', async () => {
    let instanceId = 'ls-old';
    const srv = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ instanceId, status: 'ok' }));
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as AddressInfo).port;

    let exitReason: string | null = null;
    const guard = new HostLivenessGuard({
      lsAddress: `127.0.0.1:${port}`,
      intervalMs: 120,
      maxFailures: 2,
      onExit: (reason) => {
        exitReason = reason;
      },
    });
    guard.start();
    await new Promise((r) => setTimeout(r, 150));
    expect(exitReason).toBeNull();

    instanceId = 'ls-new';
    await new Promise((r) => setTimeout(r, 260));
    expect(exitReason).toBe('ls_restarted');
    guard.stop();
  });

  it('triggers onExit immediately on stdin EOF when watchStdin is enabled', async () => {
    const fakeStdin = new PassThrough();
    let exitReason: string | null = null;
    const guard = new HostLivenessGuard({
      watchStdin: true,
      stdinStream: fakeStdin,
      onExit: (reason) => {
        exitReason = reason;
      },
    });
    guard.start();
    fakeStdin.resume();
    fakeStdin.end();
    await new Promise((r) => setTimeout(r, 30));
    expect(exitReason).toBe('stdin_closed');
    guard.stop();
  });

  it('hands off stale host-bound server cleanly on version upgrade while rejecting invalid secrets & protecting standalone servers', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-handoff-'));
    const dataDir = path.join(tmpRoot, 'data');
    const brainDir = path.join(tmpRoot, 'brain');
    fs.mkdirSync(brainDir, { recursive: true });

    let shutdownReason: string | null = null;
    let oldServer: Awaited<ReturnType<typeof bootStudioServer>> | null = null;
    oldServer = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir,
      antigravityBrainDir: brainDir,
      hostBound: true,
      version: '1.0.10',
      processEnv: {},
      onShutdownRequest: (reason) => {
        shutdownReason = reason;
        const srv = oldServer;
        oldServer = null;
        if (srv) void srv.shutdown();
      },
    });
    cleanups.push(async () => {
      if (oldServer) await oldServer.shutdown();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    const port = oldServer.serverHandle.port;
    const health = await probeStudioHealth('127.0.0.1', port);
    expect(health?.ok).toBe(true);
    expect(health?.version).toBe('1.0.10');
    expect(health?.hostBound).toBe(true);
    expect(readRuntimeRecord(port)?.version).toBe('1.0.10');

    // Wrong or cross-origin shutdown request must be rejected with 403
    const badSecretRes = await fetch(`http://127.0.0.1:${port}/api/lifecycle/shutdown`, {
      method: 'POST',
      headers: { 'X-Studio-Shutdown-Secret': 'wrong-secret' },
    });
    expect(badSecretRes.status).toBe(403);

    const crossOriginRes = await fetch(`http://127.0.0.1:${port}/api/lifecycle/shutdown`, {
      method: 'POST',
      headers: {
        Origin: 'http://127.0.0.1:9999',
        'X-Studio-Shutdown-Secret': readRuntimeRecord(port)!.shutdownSecret,
      },
    });
    expect(crossOriginRes.status).toBe(403);

    // Same version -> reusable without shutting down
    const sameRes = await handoffStaleHostBoundServer({
      host: '127.0.0.1',
      port,
      expectedVersion: '1.0.10',
      expectedWebDistDir: oldServer.config.webDistDir,
    });
    expect(sameRes).toBe('reusable');
    expect(shutdownReason).toBeNull();

    // Newer version -> triggers authenticated graceful handoff and frees the port
    const upgradeRes = await handoffStaleHostBoundServer({
      host: '127.0.0.1',
      port,
      expectedVersion: '1.1.0',
      expectedWebDistDir: oldServer.config.webDistDir,
    });
    expect(upgradeRes).toBe('handed_off');
    expect(shutdownReason).toContain('upgrade_handoff:1.1.0');
    expect(readRuntimeRecord(port)).toBeNull();

    // Standalone (hostBound: false) server must NEVER be shut down by handoff
    const standalone = await bootStudioServer({
      host: '127.0.0.1',
      port: 0,
      dataDir,
      antigravityBrainDir: brainDir,
      hostBound: false,
      version: '1.0.10',
      processEnv: {},
    });
    cleanups.push(async () => {
      await standalone.shutdown();
    });
    const standaloneRes = await handoffStaleHostBoundServer({
      host: '127.0.0.1',
      port: standalone.serverHandle.port,
      expectedVersion: '1.1.0',
      expectedWebDistDir: standalone.config.webDistDir,
    });
    expect(standaloneRes).toBe('reusable');
    expect((await probeStudioHealth('127.0.0.1', standalone.serverHandle.port))?.ok).toBe(true);
  });
});
