import type { StudioCapabilities, StudioSettings } from '@studio/shared';
import { loadConfig } from './config.js';
import { JsonStore } from './storage/json-store.js';
import { StudioEventBus } from './core/event-bus.js';
import { StudioEngine } from './core/studio-engine.js';
import { HostLivenessGuard, parseLoopbackAddress } from './core/host-liveness.js';
import {
  STUDIO_VERSION,
  createApiToken,
  createShutdownSecret,
  handoffStaleHostBoundServer,
  probeStudioHealth,
  readRuntimeRecord,
  removeRuntimeRecordIfOwned,
  writeRuntimeRecord,
} from './core/runtime-lock.js';
import { TranscriptAdapter } from './adapters/transcript-adapter.js';
import { ConversationApiAdapter } from './adapters/conversation-api-adapter.js';
import { DemoAdapter } from './adapters/demo-adapter.js';
import { startStudioHttpWsServer } from './api/http-ws-server.js';

export {
  isSourceRepoRoot,
  migrateLegacyDataDirIfNeeded,
  resolveDefaultDataDir,
} from './config.js';
export { resolveGitExecutable } from './adapters/git-adapter.js';
export {
  HostLivenessGuard,
  STUDIO_VERSION,
  handoffStaleHostBoundServer,
  parseLoopbackAddress,
  probeStudioHealth,
  readRuntimeRecord,
};
export {
  listLoungeStickers,
  matchLoungeSticker,
  resolveLoungeStickerDir,
  resolveSafeLoungeStickerPath,
} from './adapters/lounge-stickers.js';

export async function bootStudioServer(
  overrides: Parameters<typeof loadConfig>[0] & {
    processEnv?: NodeJS.ProcessEnv;
    hostBound?: boolean;
    extraPorts?: number[];
    preferSingleFileHtml?: boolean;
    sidecarToken?: string;
    version?: string;
    onShutdownRequest?: (reason: string) => void;
  } = {},
) {
  const {
    processEnv,
    hostBound,
    extraPorts = [],
    preferSingleFileHtml,
    sidecarToken,
    version = STUDIO_VERSION,
    onShutdownRequest,
    ...configOverrides
  } = overrides;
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

  // Periodic ConversationService liveness sync (first) + stale sweep (with overlap guard)
  let syncingLiveness = false;
  const syncTimer = setInterval(async () => {
    if (syncingLiveness) return;
    syncingLiveness = true;
    try {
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
      engine.sweepStaleAgents(config.staleActiveWindowMs);
    } finally {
      syncingLiveness = false;
    }
  }, 4000);
  syncTimer.unref?.();

  const shutdownSecret = hostBound ? createShutdownSecret() : undefined;
  const apiToken = (sidecarToken && sidecarToken.trim()) || createApiToken();
  const recordOwnerToken = shutdownSecret || apiToken;

  const serverHandle = await startStudioHttpWsServer({
    host: config.host,
    port: config.port,
    webDistDir: config.webDistDir,
    dataDir: config.dataDir,
    hostBound,
    version,
    shutdownSecret,
    onShutdownRequest,
    preferSingleFileHtml,
    sidecarToken: apiToken,
    engine,
    bus,
    conversationApi,
    demoAdapter,
  });

  writeRuntimeRecord({
    pid: process.pid,
    port: serverHandle.port,
    version,
    hostBound: Boolean(hostBound),
    webDistDir: config.webDistDir,
    apiToken,
    shutdownSecret: shutdownSecret ?? '',
    startedAt: new Date().toISOString(),
  });

  const extraHandles: Array<Awaited<ReturnType<typeof startStudioHttpWsServer>>> = [];
  for (const ep of extraPorts) {
    if (!Number.isInteger(ep) || ep <= 0 || ep === serverHandle.port) continue;
    try {
      const h = await startStudioHttpWsServer({
        host: config.host,
        port: ep,
        webDistDir: config.webDistDir,
        dataDir: config.dataDir,
        hostBound,
        version,
        shutdownSecret,
        onShutdownRequest,
        preferSingleFileHtml,
        sidecarToken: apiToken,
        engine,
        bus,
        conversationApi,
        demoAdapter,
      });
      extraHandles.push(h);
      writeRuntimeRecord({
        pid: process.pid,
        port: h.port,
        version,
        hostBound: Boolean(hostBound),
        webDistDir: config.webDistDir,
        apiToken,
        shutdownSecret: shutdownSecret ?? '',
        startedAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal if secondary bridge port (e.g. 4318) is already held
    }
  }

  const shutdown = async () => {
    clearInterval(syncTimer);
    demoAdapter.stop();
    transcriptAdapter.stop();
    engine.dispose();
    removeRuntimeRecordIfOwned(serverHandle.port, recordOwnerToken);
    for (const h of extraHandles) {
      removeRuntimeRecordIfOwned(h.port, recordOwnerToken);
    }
    await Promise.all([serverHandle.close(), ...extraHandles.map((h) => h.close())]);
  };

  return {
    config,
    apiToken,
    engine,
    bus,
    transcriptAdapter,
    conversationApi,
    demoAdapter,
    serverHandle,
    shutdown,
  };
}
