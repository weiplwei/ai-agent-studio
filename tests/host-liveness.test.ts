import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { HostLivenessGuard, parseLoopbackAddress } from '../packages/server/src/core/host-liveness.js';

const servers: http.Server[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) {
    await new Promise<void>((resolve) => s.close(() => resolve()));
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
});
