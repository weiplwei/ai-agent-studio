import {
  bootStudioServer,
  handoffStaleHostBoundServer,
  HostLivenessGuard,
  STUDIO_VERSION,
} from './index.js';
import { loadConfig } from './config.js';

const hostBound = process.argv.includes('--host-bound') || process.env.STUDIO_HOST_BOUND === '1';

async function main(): Promise<void> {
  let shuttingDown = false;
  let guard: HostLivenessGuard | null = null;
  let bootedRef: Awaited<ReturnType<typeof bootStudioServer>> | null = null;

  const shutdownOnce = async (reason: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    guard?.stop();
    console.log(`👋 Shutting down AI Agent Studio (${reason})...`);
    const forceTimer = setTimeout(() => process.exit(0), 2000);
    forceTimer.unref?.();
    try {
      if (bootedRef) {
        await bootedRef.shutdown();
      }
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  };

  const tryBoot = () =>
    bootStudioServer({
      hostBound,
      onShutdownRequest: hostBound
        ? (reason) => {
            void shutdownOnce(reason);
          }
        : undefined,
    });

  let booted: Awaited<ReturnType<typeof bootStudioServer>>;
  try {
    booted = await tryBoot();
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
      const cfg = loadConfig();
      const handoff = await handoffStaleHostBoundServer({
        host: cfg.host,
        port: cfg.port,
        expectedVersion: STUDIO_VERSION,
        expectedWebDistDir: cfg.webDistDir,
      });
      if (handoff === 'handed_off') {
        booted = await tryBoot();
      } else if (handoff === 'reusable') {
        process.exit(0);
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }
  bootedRef = booted;

  const { serverHandle, config } = booted;
  console.log(
    `🏡 AI Agent Studio v${STUDIO_VERSION} listening on http://${serverHandle.host}:${serverHandle.port}${hostBound ? ' [host-bound]' : ''}`,
  );
  console.log(`📂 Watching Antigravity brain dir: ${config.antigravityBrainDir}`);

  if (hostBound) {
    const lsAddr = process.env.STUDIO_WATCH_LS_ADDRESS || process.env.ANTIGRAVITY_LS_ADDRESS;
    const ppidRaw = process.env.STUDIO_WATCH_PPID;
    const parsedPpid = ppidRaw ? Number.parseInt(ppidRaw, 10) : NaN;
    const parentPid =
      Number.isInteger(parsedPpid) && parsedPpid > 1
        ? parsedPpid
        : process.ppid > 1
          ? process.ppid
          : undefined;
    guard = new HostLivenessGuard({
      lsAddress: lsAddr,
      parentPid,
      onExit: (reason) => {
        void shutdownOnce(reason);
      },
    });
    guard.start();
  }

  process.on('SIGINT', () => {
    void shutdownOnce('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdownOnce('SIGTERM');
  });
}

main().catch((err) => {
  console.error('Failed to start AI Agent Studio server:', err);
  process.exit(1);
});
