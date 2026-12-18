import fs from 'node:fs';
import path from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import type { StudioSnapshot } from '@studio/shared';
import { bootStudioServer, HostLivenessGuard, matchLoungeSticker } from '@studio/server';

const APP_URI = 'ui://antigravity-studio/app.html';
const STUDIO_HTTP_URL = process.env.STUDIO_HTTP_URL || 'http://127.0.0.1:4318';

const RESOURCE_UI_META = {
  ui: {
    prefersBorder: false,
    csp: {
      connectDomains: ['http://127.0.0.1:4318', 'ws://127.0.0.1:4318'],
      resourceDomains: ['http://127.0.0.1:4318'],
    },
  },
};

function resolveCrossPetSpriteFile(characterId: string, pose: string): string | null {
  if (!/^[a-z0-9-]+$/i.test(characterId) || !/^[a-z0-9_-]+$/i.test(pose)) {
    return null;
  }
  const roots = [
    path.resolve(import.meta.dirname, '..', 'web', 'sprites', 'crosspet'),
    path.resolve(import.meta.dirname, '..', '..', 'web', 'public', 'sprites', 'crosspet'),
    path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'crosspet'),
  ];
  for (const root of roots) {
    const exact = path.join(root, characterId, `${pose}.webp`);
    if (fs.existsSync(exact)) return exact;
    if (pose !== 'idle') {
      const fallback = path.join(root, characterId, 'idle.webp');
      if (fs.existsSync(fallback)) return fallback;
    }
  }
  return null;
}

const VALID_PET_IDS = new Set([
  'shiba',
  'husky',
  'golden',
  'ragdoll',
  'calico',
  'british_blue',
  'orange_tabby',
  'penguin',
]);

function resolvePetSpriteFile(petId: string): string | null {
  const safe = String(petId || '').trim();
  if (!VALID_PET_IDS.has(safe)) return null;
  const roots = [
    path.resolve(import.meta.dirname, '..', 'web', 'sprites', 'pets'),
    path.resolve(import.meta.dirname, '..', '..', 'web', 'public', 'sprites', 'pets'),
    path.resolve(process.cwd(), 'packages', 'web', 'public', 'sprites', 'pets'),
  ];
  for (const root of roots) {
    const candidate = path.join(root, `${safe}.webp`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const VALID_BACKDROP_THEMES = new Set([
  'warm_oak',
  'mint_studio',
  'sunset_loft',
  'dollhouse_day',
  'dollhouse_night',
  'dollhouse_club_day',
  'dollhouse_club_night',
]);

function resolveStudioBackdropFile(theme: string): string | null {
  const safeTheme = String(theme || '').trim();
  if (!VALID_BACKDROP_THEMES.has(safeTheme)) return null;
  const roots = [
    path.resolve(import.meta.dirname, '..', 'web', 'studio-bg'),
    path.resolve(import.meta.dirname, '..', '..', 'web', 'public', 'studio-bg'),
    path.resolve(process.cwd(), 'packages', 'web', 'public', 'studio-bg'),
  ];
  for (const root of roots) {
    const candidate = path.join(root, `${safeTheme}.webp`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

type BootedServer = Awaited<ReturnType<typeof bootStudioServer>>;
let embeddedServer: BootedServer | null = null;

function resolveSingleFileHtmlPath(): string | null {
  const candidates = [
    process.env.STUDIO_APP_HTML,
    path.resolve(import.meta.dirname, '..', 'web', 'dist-single', 'index.html'),
    path.resolve(import.meta.dirname, '..', '..', 'web', 'dist-single', 'index.html'),
    path.resolve(process.cwd(), 'packages', 'web', 'dist-single', 'index.html'),
  ].filter((x): x is string => Boolean(x));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function isStudioHealthy(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 350);
  try {
    const resp = await fetch(`${STUDIO_HTTP_URL}/api/health`, { signal: controller.signal });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureEmbeddedServerStarted(): Promise<void> {
  if (embeddedServer) return;
  if (await isStudioHealthy()) return;

  try {
    const url = new URL(STUDIO_HTTP_URL);
    const port = Number(url.port) || 4318;
    embeddedServer = await bootStudioServer({
      host: url.hostname || '127.0.0.1',
      port,
      hostBound: true,
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EADDRINUSE') {
      // Another instance won the race; proxy to it over HTTP
      return;
    }
    // Non-fatal: MCP server still stays operational and reports reason on tool calls
    console.error('Failed to auto-boot embedded Studio server:', err);
  }
}

async function fetchStudioState(): Promise<{ ok: boolean; snapshot?: StudioSnapshot; error?: string }> {
  if (embeddedServer) {
    return { ok: true, snapshot: embeddedServer.engine.getSnapshot() };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const resp = await fetch(`${STUDIO_HTTP_URL}/api/state`, { signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const snapshot = (await resp.json()) as StudioSnapshot;
    return { ok: true, snapshot };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `无法连接本地 Studio 服务 (${STUDIO_HTTP_URL})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main(): Promise<void> {
  // Automatically start the Studio server alongside Antigravity if not already running
  await ensureEmbeddedServerStarted();

  let shuttingDown = false;
  const shutdownAll = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => process.exit(0), 2000);
    forceTimer.unref?.();
    try {
      if (embeddedServer) {
        const srv = embeddedServer;
        embeddedServer = null;
        await srv.shutdown();
      }
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  };

  // Couple MCP + embedded Studio lifetime to Antigravity host (stdio EOF & LS /healthz)
  const guard = new HostLivenessGuard({
    watchStdin: true,
    lsAddress: process.env.ANTIGRAVITY_LS_ADDRESS,
    onExit: () => {
      void shutdownAll();
    },
  });
  guard.start();

  process.on('SIGINT', () => {
    guard.stop();
    void shutdownAll();
  });
  process.on('SIGTERM', () => {
    guard.stop();
    void shutdownAll();
  });

  const server = new Server(
    { name: 'ai-agent-studio', version: '1.0.0' },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    },
  );

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return {
      resources: [
        {
          uri: APP_URI,
          name: 'AI Agent Studio (反重力 Q版虚拟工作室)',
          description: 'Interactive 2.5D isometric Q-version multi-agent virtual studio UI',
          mimeType: 'text/html;profile=mcp-app',
          _meta: RESOURCE_UI_META,
        },
      ],
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    if (req.params.uri !== APP_URI) {
      throw new Error(`Unknown resource URI: ${req.params.uri}`);
    }
    const htmlPath = resolveSingleFileHtmlPath();
    if (!htmlPath) {
      return {
        contents: [
          {
            uri: APP_URI,
            mimeType: 'text/html;profile=mcp-app',
            _meta: RESOURCE_UI_META,
            text: `<!doctype html><html><body style="font-family:sans-serif;padding:24px;background:#fdf7ec;color:#3d2c21"><h2>AI Agent Studio 单文件前端未构建</h2><p>请在项目根目录执行 <code>npm run build</code> 后重新打开。</p></body></html>`,
          },
        ],
      };
    }
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          _meta: RESOURCE_UI_META,
          text: html,
        },
      ],
    };
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'open_studio',
          title: 'AI Agent Studio',
          description: '打开反重力 Q版多智能体虚拟工作室（支持侧栏 Aux Pane 与全屏视图）',
          inputSchema: {
            type: 'object',
            properties: {},
          },
          _meta: {
            ui: {
              resourceUri: APP_URI,
              visibility: ['model', 'app'],
            },
            'com.google.antigravity/ui': {
              entrypoints: [
                { type: 'aux_pane', title: 'AI Agent Studio', hideFloatingComposer: true },
                { type: 'global', title: 'AI Agent Studio' },
              ],
            },
          },
        },
        {
          name: 'studio_get_state',
          title: 'Read Studio Snapshot',
          description: 'App-only tool to fetch live/demo studio snapshot',
          inputSchema: { type: 'object', properties: {} },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
        {
          name: 'studio_mutate',
          title: 'Mutate Studio State',
          description: 'App-only proxy tool for roster outfit/settings/mode updates when sandbox fetch is restricted',
          inputSchema: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              method: { type: 'string' },
              body: { type: 'object' },
            },
            required: ['path'],
          },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
        {
          name: 'studio_get_sprite',
          title: 'Read CrossPet Sprite Data URL',
          description: 'App-only tool returning a CrossPet WebP sprite as a data URL when sandbox CSP blocks localhost images',
          inputSchema: {
            type: 'object',
            properties: {
              characterId: { type: 'string' },
              pose: { type: 'string' },
            },
            required: ['characterId'],
          },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
        {
          name: 'studio_get_lounge_sticker',
          title: 'Read Local Lounge Theater Sticker',
          description: 'App-only tool returning a matched local meme GIF/WebP/PNG as a data URL when sandbox CSP blocks localhost images',
          inputSchema: {
            type: 'object',
            properties: {
              action: { type: 'string' },
              target: { type: 'string' },
              supervisor: { type: 'string' },
              slackingKind: { type: 'string' },
            },
            required: ['action'],
          },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
        {
          name: 'studio_get_backdrop',
          title: 'Read Studio Backdrop Data URL',
          description: 'App-only tool returning the illustrated 2.5D studio backdrop WebP as a data URL when sandbox CSP blocks localhost images',
          inputSchema: {
            type: 'object',
            properties: {
              theme: { type: 'string' },
            },
            required: ['theme'],
          },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
        {
          name: 'studio_get_pet_sprite',
          title: 'Read Studio Pet Sprite Data URL',
          description: 'App-only tool returning a Studio pet WebP sprite as a data URL when sandbox CSP blocks localhost images',
          inputSchema: {
            type: 'object',
            properties: {
              petId: { type: 'string' },
            },
            required: ['petId'],
          },
          _meta: {
            ui: { visibility: ['app'] },
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const name = req.params.name;
    if (name === 'studio_get_pet_sprite') {
      const args = (req.params.arguments ?? {}) as { petId?: string };
      const filePath = resolvePetSpriteFile(String(args.petId ?? 'shiba'));
      if (!filePath) {
        return {
          content: [{ type: 'text', text: 'Pet sprite not found' }],
          structuredContent: { ok: false, dataUrl: null },
        };
      }
      const b64 = fs.readFileSync(filePath).toString('base64');
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: { ok: true, dataUrl: `data:image/webp;base64,${b64}` },
      };
    }
    if (name === 'studio_get_backdrop') {
      const args = (req.params.arguments ?? {}) as { theme?: string };
      const filePath = resolveStudioBackdropFile(String(args.theme ?? 'warm_oak'));
      if (!filePath) {
        return {
          content: [{ type: 'text', text: 'Backdrop not found' }],
          structuredContent: { ok: false, dataUrl: null },
        };
      }
      const b64 = fs.readFileSync(filePath).toString('base64');
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: { ok: true, dataUrl: `data:image/webp;base64,${b64}` },
      };
    }
    if (name === 'studio_get_lounge_sticker') {
      const args = (req.params.arguments ?? {}) as {
        action?: string;
        target?: string;
        supervisor?: string;
        slackingKind?: string;
      };
      const configuredDir = embeddedServer?.engine.getSettings().loungeStickerDir;
      const matched = matchLoungeSticker(
        {
          action: String(args.action ?? ''),
          target: args.target ? String(args.target) : undefined,
          supervisor: args.supervisor ? String(args.supervisor) : undefined,
          slackingKind: args.slackingKind ? String(args.slackingKind) : undefined,
        },
        configuredDir,
      );
      if (!matched || matched.size > 6 * 1024 * 1024) {
        return {
          content: [{ type: 'text', text: 'No local lounge sticker matched' }],
          structuredContent: { ok: false, name: null, isAnimated: false, dataUrl: null },
        };
      }
      const b64 = fs.readFileSync(matched.fullPath).toString('base64');
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: {
          ok: true,
          name: matched.name,
          isAnimated: matched.isAnimated,
          dataUrl: `data:${matched.mimeType};base64,${b64}`,
        },
      };
    }
    if (name === 'studio_get_sprite') {
      const args = (req.params.arguments ?? {}) as { characterId?: string; pose?: string };
      const characterId = String(args.characterId ?? '').trim();
      const pose = String(args.pose ?? 'idle').trim() || 'idle';
      const filePath = resolveCrossPetSpriteFile(characterId, pose);
      if (!filePath) {
        return {
          content: [{ type: 'text', text: `Sprite not found: ${characterId}/${pose}` }],
          structuredContent: { ok: false, dataUrl: null },
        };
      }
      const b64 = fs.readFileSync(filePath).toString('base64');
      return {
        content: [{ type: 'text', text: 'OK' }],
        structuredContent: { ok: true, dataUrl: `data:image/webp;base64,${b64}` },
      };
    }
    if (name === 'studio_mutate') {
      await ensureEmbeddedServerStarted();
      const args = (req.params.arguments ?? {}) as { path?: string; method?: string; body?: unknown };
      const reqPath = String(args.path ?? '').trim();
      const allowedPath =
        /^\/api\/roster\/[A-Za-z0-9_-]+$/.test(reqPath) ||
        reqPath === '/api/settings' ||
        reqPath === '/api/mode' ||
        reqPath === '/api/demo/trigger' ||
        reqPath === '/api/projects/switch' ||
        reqPath === '/api/model-routing';
      if (!allowedPath) {
        return {
          content: [{ type: 'text', text: `Forbidden mutation path: ${reqPath}` }],
          structuredContent: { ok: false, error: `Forbidden path: ${reqPath}` },
        };
      }
      const method = String(args.method || 'POST').toUpperCase();
      try {
        const resp = await fetch(`${STUDIO_HTTP_URL}${reqPath}`, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: args.body !== undefined ? JSON.stringify(args.body) : undefined,
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!resp.ok) {
          return {
            content: [{ type: 'text', text: String(data.error || `HTTP ${resp.status}`) }],
            structuredContent: { ok: false, error: String(data.error || `HTTP ${resp.status}`) },
          };
        }
        const snapRes = data.snapshot ? { snapshot: data.snapshot } : await fetchStudioState();
        return {
          content: [{ type: 'text', text: 'OK' }],
          structuredContent: { ok: true, ...data, ...(snapRes.snapshot ? { snapshot: snapRes.snapshot } : {}) },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Mutation failed';
        return {
          content: [{ type: 'text', text: msg }],
          structuredContent: { ok: false, error: msg },
        };
      }
    }
    if (name === 'open_studio' || name === 'studio_get_state') {
      await ensureEmbeddedServerStarted();
      const state = await fetchStudioState();
      if (!state.ok) {
        return {
          content: [
            {
              type: 'text',
              text: `AI Agent Studio 后端服务未在 ${STUDIO_HTTP_URL} 运行 (${state.error})。请检查构建是否完成，或访问 ${STUDIO_HTTP_URL}。`,
            },
          ],
          structuredContent: {
            error: state.error,
            studioUrl: STUDIO_HTTP_URL,
          },
        };
      }
      const snap = state.snapshot!;
      return {
        content: [
          {
            type: 'text',
            text: `AI Agent Studio 已连接 (${snap.mode === 'demo' ? '演示模式' : '真实运行模式'})：当前活跃员工 ${snap.metrics.activeAgentsCount}，项目数 ${snap.projects.length}。网页版入口：${STUDIO_HTTP_URL}`,
          },
        ],
        structuredContent: {
          snapshot: snap,
        },
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('MCP App Server error:', err);
  process.exit(1);
});
