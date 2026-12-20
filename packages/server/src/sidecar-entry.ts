import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootStudioServer, HostLivenessGuard } from './index.js';
import { resolveDefaultWebDistDir } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveSidecarPort(): number {
  const raw =
    process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ||
    process.env.ANTIGRAVITY_SIDECAR_PORT ||
    process.env.PORT ||
    '4318';
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 4318;
}

async function main(): Promise<void> {
  const port = resolveSidecarPort();
  const bundledCandidate = path.resolve(__dirname, '..', '..', 'web');
  const webDistDir =
    process.env.STUDIO_WEB_DIST_DIR ||
    (fs.existsSync(path.join(bundledCandidate, 'index.html'))
      ? bundledCandidate
      : resolveDefaultWebDistDir());

  let booted: Awaited<ReturnType<typeof bootStudioServer>>;
  try {
    booted = await bootStudioServer({
      host: '127.0.0.1',
      port,
      extraPorts: port !== 4318 ? [4318] : [],
      hostBound: true,
      preferSingleFileHtml: true,
      sidecarToken: process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '',
      webDistDir,
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
      try {
        const resp = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (resp.ok) {
          console.log(`[antigravity-studio/sidecar] reusing healthy server on http://127.0.0.1:${port}`);
          process.exit(0);
        }
      } catch {
        // fall through to fatal error
      }
    }
    throw err;
  }

  console.log(
    `[antigravity-studio/sidecar] listening on http://${booted.serverHandle.host}:${booted.serverHandle.port}`,
  );

  let shuttingDown = false;
  let guard: HostLivenessGuard | null = null;

  const shutdownOnce = async (reason: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    guard?.stop();
    console.log(`[antigravity-studio/sidecar] shutting down (${reason})`);
    const forceTimer = setTimeout(() => process.exit(0), 1800);
    forceTimer.unref?.();
    try {
      await booted.shutdown();
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  };

  guard = new HostLivenessGuard({
    lsAddress: process.env.ANTIGRAVITY_LS_ADDRESS,
    onExit: (reason) => {
      void shutdownOnce(reason);
    },
  });
  guard.start();

  process.once('SIGINT', () => {
    void shutdownOnce('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdownOnce('SIGTERM');
  });
}

main().catch((err) => {
  console.error('[antigravity-studio/sidecar] fatal error:', err);
  process.exit(1);
});
