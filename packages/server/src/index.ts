import type { StudioCapabilities, StudioSettings } from '@studio/shared';
import { loadConfig } from './config.js';
import { JsonStore } from './storage/json-store.js';
import { StudioEventBus } from './core/event-bus.js';
import { StudioEngine } from './core/studio-engine.js';
import { HostLivenessGuard, parseLoopbackAddress } from './core/host-liveness.js';
import { TranscriptAdapter } from './adapters/transcript-adapter.js';
import { ConversationApiAdapter } from './adapters/conversation-api-adapter.js';
import { DemoAdapter } from './adapters/demo-adapter.js';
import { startStudioHttpWsServer } from './api/http-ws-server.js';

export { HostLivenessGuard, parseLoopbackAddress };

export async function bootStudioServer(
  overrides: Parameters<typeof loadConfig>[0] & {
    processEnv?: NodeJS.ProcessEnv;
    hostBound?: boolean;
    extraPorts?: number[];
  } = {},
) {
  const { processEnv, hostBound, extraPorts = [], ...configOverrides } = overrides;
  const config = loadConfig(configOverrides);
  const store = new JsonStore(config.dataDir);
  const bus = new StudioEventBus();

  const defaultSettings: StudioSettings = {
    maxConcurrency: config.maxConcurrency,
    maxVisibleAgents: config.maxVisibleAgents,
    ...config.uiDefaults,
  };

  const conversationApi = new ConversationApiAdapter(processEnv ?? process.env);
  const transcriptAdapter = new TranscriptAdapter({
    brainDir: config.antigravityBrainDir,
    bus,
    recentLimit: config.recentConversationsLimit,
    pollIntervalMs: config.pollIntervalMs,
    staleWindowMs: config.staleActiveWindowMs,
  });

  const txStatus = transcriptAdapter.isAvailable();
  const convStatus = conversationApi.getStatus();

  const capabilities: StudioCapabilities = {
    transcriptWatcher: txStatus,
    hookIngest: {
      available: true,
      reason: '本地 Hook 事件接收接口 (/api/hooks/event) 已就绪，安装插件后可实时接收会话/工具生命周期事件',
    },
    conversationApi: convStatus,
    taskDispatch: convStatus.available
      ? { available: true, reason: '可通过 Antigravity ConversationService 真实创建并派发任务会话' }
      : {
          available: false,
          reason: `${convStatus.reason} 可通过 Antigravity 插件的 MCP App 侧栏入口直接派发，或复制任务提示词到 Antigravity 对话框。`,
        },
    taskCancel: {
      available: false,
      reason: 'Antigravity ConversationService 未暴露外部终止运行中会话的官方 RPC，请在 Antigravity 客户端内直接取消（本地排期队列任务仍可取消）。',
    },
    approvalAction: {
      available: false,
      reason: '遵循安全规范，工作室只展示授权提醒，绝不绕过 Antigravity 原生审批弹窗，请在 Antigravity 界面确认权限。',
    },
    gitInspection: {
      available: true,
      reason: '支持对关联了本地工作区路径的项目进行只读 Git 状态与 Diff 检查',
    },
    mcpApp: {
      available: true,
      reason: '已提供 plugin/antigravity-studio，可安装为 Antigravity 原生侧栏/全屏 MCP App 插件',
    },
  };

  const engine = new StudioEngine({
    store,
    defaultSettings,
    defaultRouting: config.modelRouting,
    capabilities,
    historyLimit: config.historyLimit,
  });

  bus.on('studio_event', (event) => {
    engine.applyEvent(event);
  });

  transcriptAdapter.start();
  const demoAdapter = new DemoAdapter(engine);

  // Periodic stale sweep + optional ConversationService liveness sync
  const syncTimer = setInterval(async () => {
    engine.sweepStaleAgents(config.staleActiveWindowMs);
    if (conversationApi.getStatus().available) {
      try {
        const list = await conversationApi.listConversations(25);
        for (const c of list) {
          engine.syncAgentLiveness(c.id, {
            isRunning: c.state?.runState === 'RUN_STATE_RUNNING',
            title: c.annotations?.title,
            summary: c.state?.summary,
            updatedAt: c.state?.updateTime,
          });
        }
      } catch {
        // Transient LS failure shouldn't crash studio
      }
    }
  }, 4000);

  const serverHandle = await startStudioHttpWsServer({
    host: config.host,
    port: config.port,
    webDistDir: config.webDistDir,
    hostBound,
    engine,
    bus,
    conversationApi,
    demoAdapter,
  });

  const extraHandles: Array<Awaited<ReturnType<typeof startStudioHttpWsServer>>> = [];
  for (const ep of extraPorts) {
    if (!Number.isInteger(ep) || ep <= 0 || ep === serverHandle.port) continue;
    try {
      const h = await startStudioHttpWsServer({
        host: config.host,
        port: ep,
        webDistDir: config.webDistDir,
        hostBound,
        engine,
        bus,
        conversationApi,
        demoAdapter,
      });
      extraHandles.push(h);
    } catch {
      // Non-fatal if secondary bridge port (e.g. 4318) is already held
    }
  }

  const shutdown = async () => {
    clearInterval(syncTimer);
    demoAdapter.stop();
    transcriptAdapter.stop();
    await Promise.all([serverHandle.close(), ...extraHandles.map((h) => h.close())]);
  };

  return {
    config,
    engine,
    bus,
    transcriptAdapter,
    conversationApi,
    demoAdapter,
    serverHandle,
    shutdown,
  };
}

// Run directly when invoked as main entry point
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() ?? '');
if (isMain) {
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
          const port = process.env.STUDIO_PORT || '4318';
          const resp = await fetch(`http://127.0.0.1:${port}/api/health`);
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
}
