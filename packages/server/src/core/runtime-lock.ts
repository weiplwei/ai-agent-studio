import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const STUDIO_VERSION = '1.2.0';

export interface StudioRuntimeRecord {
  pid: number;
  port: number;
  version: string;
  hostBound: boolean;
  webDistDir: string;
  apiToken: string;
  shutdownSecret: string;
  startedAt: string;
}

function safeUserTag(): string {
  try {
    return (os.userInfo().username || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  } catch {
    return 'default';
  }
}

export function getRuntimeMetaPath(port: number): string {
  return path.join(os.tmpdir(), `ai-agent-studio-runtime-${safeUserTag()}-${port}.json`);
}

export function createShutdownSecret(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function createApiToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function writeRuntimeRecord(record: StudioRuntimeRecord): void {
  const filePath = getRuntimeMetaPath(record.port);
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

export function readRuntimeRecord(port: number): StudioRuntimeRecord | null {
  const filePath = getRuntimeMetaPath(port);
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<StudioRuntimeRecord>;
    if (
      typeof parsed.pid === 'number' &&
      typeof parsed.port === 'number' &&
      typeof parsed.version === 'string' &&
      ((typeof parsed.shutdownSecret === 'string' && parsed.shutdownSecret.length >= 16) ||
        (typeof parsed.apiToken === 'string' && parsed.apiToken.length >= 16))
    ) {
      return {
        pid: parsed.pid,
        port: parsed.port,
        version: parsed.version,
        hostBound: Boolean(parsed.hostBound),
        webDistDir: typeof parsed.webDistDir === 'string' ? parsed.webDistDir : '',
        apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : '',
        shutdownSecret: typeof parsed.shutdownSecret === 'string' ? parsed.shutdownSecret : '',
        startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : '',
      };
    }
  } catch {
    // ignore corrupt/stale file
  }
  return null;
}

export function removeRuntimeRecordIfOwned(port: number, ownerToken: string): void {
  const current = readRuntimeRecord(port);
  if (!current) return;
  if (current.shutdownSecret !== ownerToken && current.apiToken !== ownerToken) return;
  try {
    fs.rmSync(getRuntimeMetaPath(port), { force: true });
  } catch {
    // ignore
  }
}

function normalizeDir(p: string | undefined | null): string {
  if (!p) return '';
  return path.resolve(p).replace(/\\/g, '/').toLowerCase();
}

export interface HealthProbeInfo {
  ok: boolean;
  version?: string;
  hostBound?: boolean;
  webDistDir?: string;
  pid?: number;
}

export async function probeStudioHealth(
  host: string,
  port: number,
  timeoutMs = 800,
  authHeaders?: Record<string, string>,
): Promise<HealthProbeInfo | null> {
  const probeHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`http://${probeHost}:${port}/api/health`, {
      headers: authHeaders,
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as HealthProbeInfo;
    return json && json.ok ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * If an older or mismatched host-bound Studio instance is holding `port`,
 * requests a graceful authenticated handoff so the newly launched version can take over.
 * Standalone (`hostBound: false`) servers are never forcibly replaced.
 */
export async function handoffStaleHostBoundServer(opts: {
  host: string;
  port: number;
  expectedVersion: string;
  expectedWebDistDir: string;
  waitMs?: number;
}): Promise<'reusable' | 'handed_off' | 'unreachable'> {
  const probeHost = opts.host === '0.0.0.0' || opts.host === '::' ? '127.0.0.1' : opts.host;
  const record = readRuntimeRecord(opts.port);
  const authHeaders: Record<string, string> | undefined = record?.apiToken
    ? { 'X-Sidecar-Token': record.apiToken }
    : record?.shutdownSecret
      ? { 'X-Studio-Shutdown-Secret': record.shutdownSecret }
      : undefined;
  const health = await probeStudioHealth(probeHost, opts.port, 800, authHeaders);
  if (!health) return 'unreachable';

  const runningWebDir = health.webDistDir || record?.webDistDir || '';
  const sameVersion = health.version === opts.expectedVersion;
  const sameWebDir =
    !runningWebDir ||
    !opts.expectedWebDistDir ||
    normalizeDir(runningWebDir) === normalizeDir(opts.expectedWebDistDir);

  // If the running server is already up-to-date (or is a user-started standalone instance), reuse it
  if (!health.hostBound || (sameVersion && sameWebDir)) {
    return 'reusable';
  }

  // Ask the stale host-bound instance to shut down gracefully using its local 0600 runtime secret
  if (record?.hostBound && record.shutdownSecret) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      await fetch(`http://${probeHost}:${opts.port}/api/lifecycle/shutdown`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Studio-Shutdown-Secret': record.shutdownSecret,
        },
        body: JSON.stringify({ reason: `upgrade_handoff:${opts.expectedVersion}` }),
        signal: controller.signal,
      });
    } catch {
      // ignore — old process may already be closing
    } finally {
      clearTimeout(timer);
    }
  } else if (typeof health.pid === 'number' && health.pid > 1 && health.pid !== process.pid) {
    // Older pre-1.1.0 host-bound servers lacked /api/lifecycle/shutdown; no action if secret absent
    return 'reusable';
  }

  const deadline = Date.now() + (opts.waitMs ?? 2800);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 140));
    const stillAlive = await probeStudioHealth(probeHost, opts.port, 350);
    if (!stillAlive) {
      return 'handed_off';
    }
  }
  return 'reusable';
}
