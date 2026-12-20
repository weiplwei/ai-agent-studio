import type { Readable } from 'node:stream';

export interface LoopbackTarget {
  host: string;
  port: number;
}

/**
 * Accepts only loopback addresses (`127.0.0.1:PORT`, `localhost:PORT`, `[::1]:PORT`,
 * with optional `http://`). Rejects non-loopback hosts, credentials, or invalid ports.
 */
export function parseLoopbackAddress(raw: string | undefined | null): LoopbackTarget | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\s\x00-\x1f@]/.test(trimmed)) return null;

  let host = '';
  let portStr = '';

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) return null;
      host = parsed.hostname;
      portStr = parsed.port;
    } catch {
      return null;
    }
  } else {
    const v6 = /^\[([^\]]+)\]:(\d+)$/.exec(trimmed);
    if (v6) {
      host = `[${v6[1]}]`;
      portStr = v6[2];
    } else {
      const idx = trimmed.lastIndexOf(':');
      if (idx <= 0 || trimmed.indexOf(':') !== idx) return null;
      host = trimmed.slice(0, idx);
      portStr = trimmed.slice(idx + 1);
    }
  }

  if (!/^\d{1,5}$/.test(portStr)) return null;
  const port = Number.parseInt(portStr, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  const lower = host.toLowerCase();
  if (lower === '127.0.0.1' || lower === 'localhost') {
    return { host: '127.0.0.1', port };
  }
  if (lower === '[::1]' || lower === '::1') {
    return { host: '[::1]', port };
  }
  return null;
}

export interface HostLivenessGuardOptions {
  lsAddress?: string | null;
  parentPid?: number | null;
  watchStdin?: boolean;
  stdinStream?: Readable;
  intervalMs?: number;
  timeoutMs?: number;
  maxFailures?: number;
  onExit: (reason: string) => void | Promise<void>;
}

/**
 * Watches Antigravity host liveness via `/healthz`, optional parent PID, and optional stdio EOF.
 * Fires `onExit` at most once when the host shuts down or restarts with a new `instanceId`.
 */
export class HostLivenessGuard {
  private readonly lsTarget: LoopbackTarget | null;
  private readonly parentPid: number | null;
  private readonly watchStdin: boolean;
  private readonly stdinStream: Readable;
  private readonly intervalMs: number;
  private readonly timeoutMs: number;
  private readonly maxFailures: number;
  private readonly onExit: (reason: string) => void | Promise<void>;

  private timer: NodeJS.Timeout | null = null;
  private failures = 0;
  private initialInstanceId: string | null = null;
  private triggered = false;
  private stopped = false;
  private probing = false;

  private readonly handleStdinEnd = () => {
    this.trigger('stdin_closed');
  };

  constructor(opts: HostLivenessGuardOptions) {
    this.lsTarget = parseLoopbackAddress(opts.lsAddress);
    this.parentPid =
      typeof opts.parentPid === 'number' && Number.isInteger(opts.parentPid) && opts.parentPid > 1
        ? opts.parentPid
        : null;
    this.watchStdin = Boolean(opts.watchStdin);
    this.stdinStream = opts.stdinStream ?? process.stdin;
    this.intervalMs = Math.max(100, opts.intervalMs ?? 5000);
    this.timeoutMs = Math.max(100, opts.timeoutMs ?? 2000);
    this.maxFailures = Math.max(1, opts.maxFailures ?? 3);
    this.onExit = opts.onExit;
  }

  start(): void {
    if (this.stopped || this.triggered) return;

    if (this.watchStdin) {
      if (this.stdinStream.readableEnded || this.stdinStream.destroyed) {
        this.trigger('stdin_closed');
        return;
      }
      this.stdinStream.once('end', this.handleStdinEnd);
      this.stdinStream.once('close', this.handleStdinEnd);
    }

    if (this.lsTarget || this.parentPid) {
      void this.probeOnce();
      this.timer = setInterval(() => {
        void this.probeOnce();
      }, this.intervalMs);
      this.timer.unref?.();
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.watchStdin) {
      this.stdinStream.off('end', this.handleStdinEnd);
      this.stdinStream.off('close', this.handleStdinEnd);
    }
  }

  private trigger(reason: string): void {
    if (this.triggered || this.stopped) return;
    this.triggered = true;
    this.stop();
    try {
      void this.onExit(reason);
    } catch {
      // ignore exit handler errors
    }
  }

  async probeOnce(): Promise<void> {
    if (this.stopped || this.triggered || this.probing) return;
    this.probing = true;
    try {
      if (this.parentPid) {
        try {
          process.kill(this.parentPid, 0);
        } catch (err) {
          const code = (err as NodeJS.ErrnoException)?.code;
          if (code === 'ESRCH') {
            this.trigger('parent_exited');
            return;
          }
        }
      }

      if (!this.lsTarget) return;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const resp = await fetch(`http://${this.lsTarget.host}:${this.lsTarget.port}/healthz`, {
          signal: controller.signal,
        });
        if (!resp.ok) {
          this.recordFailure('ls_unhealthy');
          return;
        }
        const text = await resp.text();
        try {
          const parsed = JSON.parse(text) as { instanceId?: unknown };
          if (typeof parsed.instanceId === 'string' && parsed.instanceId.trim()) {
            if (this.initialInstanceId === null) {
              this.initialInstanceId = parsed.instanceId;
            } else if (this.initialInstanceId !== parsed.instanceId) {
              this.trigger('ls_restarted');
              return;
            }
          }
        } catch {
          // non-JSON 200 OK is still alive
        }
        this.failures = 0;
      } catch {
        this.recordFailure('ls_unreachable');
      } finally {
        clearTimeout(timer);
      }
    } finally {
      this.probing = false;
    }
  }

  private recordFailure(reason: string): void {
    this.failures += 1;
    if (this.failures >= this.maxFailures) {
      this.trigger(reason);
    }
  }
}
