import { bootStudioServer, HostLivenessGuard } from './index.js';
import { loadConfig } from './config.js';

const hostBound = process.argv.includes('--host-bound') || process.env.STUDIO_HOST_BOUND === '1';

bootStudioServer({ hostBound })
  .then(({ serverHandle, config, shutdown }) => {
    console.log(
      `🏡 AI Agent Studio (Antigravity Edition) listening on http://${serverHandle.host}:${serverHandle.port}${hostBound ? ' [host-bound]' : ''}`,
    );
    console.log(`📂 Watching Antigravity brain dir: ${config.antigravityBrainDir}`);

    let shuttingDown = false;
    let guard: HostLivenessGuard | null = null;

    const shutdownOnce = async (reason: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      guard?.stop();
      console.log(`👋 Shutting down AI Agent Studio (${reason})...`);
      const forceTimer = setTimeout(() => process.exit(0), 2000);
      forceTimer.unref?.();
      try {
        await shutdown();
      } finally {
        clearTimeout(forceTimer);
        process.exit(0);
      }
    };

    if (hostBound) {
      const lsAddr = process.env.STUDIO_WATCH_LS_ADDRESS || process.env.ANTIGRAVITY_LS_ADDRESS;
      const ppidRaw = process.env.STUDIO_WATCH_PPID;
      const parentPid = ppidRaw ? Number.parseInt(ppidRaw, 10) : undefined;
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
  })
  .catch(async (err: NodeJS.ErrnoException) => {
    if (err?.code === 'EADDRINUSE') {
      // Another Studio instance already owns the port; check health and exit cleanly if healthy
      try {
        const cfg = loadConfig();
        const probeHost = cfg.host === '0.0.0.0' || cfg.host === '::' ? '127.0.0.1' : cfg.host;
        const resp = await fetch(`http://${probeHost}:${cfg.port}/api/health`);
        if (resp.ok) {
          process.exit(0);
        }
      } catch {
        // fall through to error log
      }
    }
    console.error('Failed to start AI Agent Studio server:', err);
    process.exit(1);
  });
