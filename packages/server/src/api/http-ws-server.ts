import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, WebSocket } from 'ws';
import type { StudioSnapshot } from '@studio/shared';
import type { StudioEventBus } from '../core/event-bus.js';
import type { StudioEngine } from '../core/studio-engine.js';
import type { ConversationApiAdapter } from '../adapters/conversation-api-adapter.js';
import type { DemoAdapter } from '../adapters/demo-adapter.js';
import { normalizeHookPayload } from '../adapters/hook-adapter.js';
import { inspectGitWorkspace } from '../adapters/git-adapter.js';
import {
  listLoungeStickers,
  matchLoungeSticker,
  resolveSafeLoungeStickerPath,
} from '../adapters/lounge-stickers.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

export interface StudioServerHandle {
  server: http.Server;
  wss: WebSocketServer;
  port: number;
  host: string;
  close: () => Promise<void>;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage, maxBytes = 256 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const FALLBACK_PRELOAD_JS = `(function(){
  if (window.sidecar) return;
  var boot = window.__STUDIO_BOOT__ || {};
  window.sidecar = {
    conversationId: '',
    fetch: function(url, options) {
      var init = Object.assign({}, options || {});
      var headers = new Headers(init.headers || {});
      if (boot.token && !headers.has('X-Sidecar-Token')) headers.set('X-Sidecar-Token', boot.token);
      init.headers = headers;
      return window.fetch(url, init);
    },
    getWorkspaceUris: function() { return Promise.resolve([]); },
    onWorkspaceChange: function() { return function() {}; }
  };
})();`;

function loadSidecarPreloadJs(): string {
  const candidates = [
    process.env.ANTIGRAVITY_APP_DATA_DIR &&
      path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    path.join(os.homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return fs.readFileSync(p, 'utf8');
      }
    } catch {
      // fallback below
    }
  }
  return FALLBACK_PRELOAD_JS;
}

const ALLOWED_CORS_ORIGIN_RE = /^(?:plugin:\/\/[a-z0-9._-]+|vscode-webview:\/\/[a-z0-9._-]+|vscode-file:\/\/[a-z0-9._-]*|https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?|https:\/\/[a-z0-9.-]+\.googleusercontent\.com)$/i;

function applyCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse): void {
  if (req.headers['access-control-request-private-network'] === 'true' || (req.method ?? '').toUpperCase() === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string' || !originHeader.trim()) return;
  const trimmed = originHeader.trim();
  if (trimmed === 'null') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (ALLOWED_CORS_ORIGIN_RE.test(trimmed)) {
    res.setHeader('Access-Control-Allow-Origin', trimmed);
    res.setHeader('Vary', 'Origin');
  } else {
    return;
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sidecar-Token');
}

function renderHtmlEntry(
  htmlPath: string,
  opts: { isSidecar: boolean; port: number; token: string },
): string {
  const rawHtml = fs.readFileSync(htmlPath, 'utf8').replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'))?/gi, '');
  const bootPayload = JSON.stringify({
    isSidecar: opts.isSidecar,
    port: opts.port,
    origin: `http://127.0.0.1:${opts.port}`,
    token: opts.token,
  }).replace(/</g, '\\u003c');
  const tags = [
    `<script>window.__STUDIO_BOOT__=${bootPayload};</script>`,
    opts.isSidecar ? `<script src="/preload.js"></script>` : '',
  ]
    .filter(Boolean)
    .join('\n  ');

  if (rawHtml.includes('</head>')) {
    return rawHtml.replace('</head>', `  ${tags}\n  </head>`);
  }
  return `${tags}\n${rawHtml}`;
}

export async function startStudioHttpWsServer(opts: {
  host: string;
  port: number;
  webDistDir: string;
  hostBound?: boolean;
  preferSingleFileHtml?: boolean;
  sidecarToken?: string;
  engine: StudioEngine;
  bus: StudioEventBus;
  conversationApi: ConversationApiAdapter;
  demoAdapter: DemoAdapter;
}): Promise<StudioServerHandle> {
  const { engine, bus, conversationApi, demoAdapter, webDistDir } = opts;
  const sseClients = new Set<http.ServerResponse>();
  const preloadJs = loadSidecarPreloadJs();

  const server = http.createServer(async (req, res) => {
    try {
      applyCorsHeaders(req, res);
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
      const pathname = url.pathname;
      const method = (req.method ?? 'GET').toUpperCase();

      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if ((pathname === '/api/health' || pathname === '/healthz') && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          mode: engine.getMode(),
          hostBound: Boolean(opts.hostBound),
          uptimeSec: Math.round(process.uptime()),
          capabilities: engine.getCapabilities(),
        });
        return;
      }

      if (pathname === '/preload.js' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(preloadJs);
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        const modeParam = url.searchParams.get('mode');
        const mode = modeParam === 'demo' ? 'demo' : modeParam === 'live' ? 'live' : undefined;
        sendJson(res, 200, engine.getSnapshot(mode));
        return;
      }

      if (pathname === '/api/capabilities' && method === 'GET') {
        sendJson(res, 200, engine.getCapabilities());
        return;
      }

      if (pathname === '/api/hooks/event' && method === 'POST') {
        const body = await readJsonBody(req);
        const event = normalizeHookPayload(body);
        if (!event) {
          sendJson(res, 400, { ok: false, error: 'Unsupported or invalid hook payload' });
          return;
        }
        const accepted = bus.publish(event);
        sendJson(res, 200, { ok: true, accepted, eventType: event.type });
        return;
      }

      if (pathname === '/api/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify({ type: 'snapshot', snapshot: engine.getSnapshot() })}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      if (pathname === '/api/mode' && method === 'POST') {
        const body = (await readJsonBody(req)) as { mode?: 'live' | 'demo' };
        const nextMode = body.mode === 'demo' ? 'demo' : 'live';
        if (nextMode === 'demo') {
          demoAdapter.start();
        } else {
          demoAdapter.stop();
        }
        const snap = engine.setMode(nextMode);
        sendJson(res, 200, { ok: true, mode: nextMode, snapshot: snap });
        return;
      }

      if (pathname === '/api/demo/trigger' && method === 'POST') {
        const body = (await readJsonBody(req)) as { kind?: 'approval' | 'error' | 'celebration' };
        if (engine.getMode() !== 'demo') {
          sendJson(res, 409, { ok: false, error: '请先切换到演示模式 (Demo Mode) 后再触发演示事件' });
          return;
        }
        demoAdapter.triggerScenario(body.kind ?? 'celebration');
        sendJson(res, 200, { ok: true });
        return;
      }

      // Projects CRUD
      if (pathname === '/api/projects' && method === 'GET') {
        sendJson(res, 200, { projects: engine.getSnapshot('live').projects });
        return;
      }

      if (pathname === '/api/projects' && method === 'POST') {
        const body = (await readJsonBody(req)) as { name?: string; workspacePath?: string; description?: string };
        if (!body.name?.trim()) {
          sendJson(res, 400, { ok: false, error: '项目名称不能为空' });
          return;
        }
        const project = engine.createProject({
          name: body.name.trim(),
          workspacePath: body.workspacePath ?? null,
          description: body.description ?? '',
        });
        sendJson(res, 201, { ok: true, project });
        return;
      }

      if (pathname === '/api/projects/switch' && method === 'POST') {
        const body = (await readJsonBody(req)) as { projectId?: string | null };
        engine.switchProject(body.projectId ?? null);
        sendJson(res, 200, { ok: true, snapshot: engine.getSnapshot() });
        return;
      }

      const archiveMatch = pathname.match(/^\/api\/projects\/([^/]+)\/archive$/);
      if (archiveMatch && method === 'POST') {
        const body = (await readJsonBody(req)) as { archived?: boolean };
        const proj = engine.archiveProject(archiveMatch[1], body.archived ?? true);
        if (!proj) {
          sendJson(res, 404, { ok: false, error: '项目不存在' });
          return;
        }
        sendJson(res, 200, { ok: true, project: proj });
        return;
      }

      // Tasks CRUD & Real Dispatch
      if (pathname === '/api/tasks' && method === 'POST') {
        const body = (await readJsonBody(req)) as {
          projectId?: string;
          title?: string;
          prompt?: string;
          priority?: 'low' | 'normal' | 'high' | 'urgent';
          complexity?: 'simple' | 'medium' | 'complex';
          highRisk?: boolean;
          dependencies?: string[];
          assignedDepartment?: Parameters<StudioEngine['createTask']>[0]['assignedDepartment'];
        };
        if (!body.title?.trim() || !body.prompt?.trim()) {
          sendJson(res, 400, { ok: false, error: '任务标题和描述不能为空' });
          return;
        }
        const task = engine.createTask({
          projectId: body.projectId,
          title: body.title.trim(),
          prompt: body.prompt.trim(),
          priority: body.priority,
          complexity: body.complexity,
          highRisk: body.highRisk,
          dependencies: body.dependencies,
          assignedDepartment: body.assignedDepartment,
        });
        sendJson(res, 201, { ok: true, task });
        return;
      }

      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (taskMatch && method === 'PATCH') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const updated = engine.updateTask(taskMatch[1], body);
        if (!updated) {
          sendJson(res, 404, { ok: false, error: '任务不存在' });
          return;
        }
        sendJson(res, 200, { ok: true, task: updated });
        return;
      }

      if (taskMatch && method === 'DELETE') {
        const ok = engine.deleteTask(taskMatch[1]);
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }

      const dispatchMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/dispatch$/);
      if (dispatchMatch && method === 'POST') {
        const taskId = dispatchMatch[1];
        const snap = engine.getSnapshot('live');
        const task = snap.tasks.find((t) => t.id === taskId);
        if (!task) {
          sendJson(res, 404, { ok: false, error: '任务不存在' });
          return;
        }
        if (task.status === 'blocked') {
          sendJson(res, 409, { ok: false, error: '该任务存在未完成的前置依赖任务，无法立即派发' });
          return;
        }
        const runningCount = snap.agents.filter((a) => a.isLive).length;
        if (runningCount >= snap.settings.maxConcurrency) {
          sendJson(res, 429, {
            ok: false,
            error: `当前活跃智能体 (${runningCount}) 已达到并发上限 (${snap.settings.maxConcurrency})`,
          });
          return;
        }
        const apiStatus = conversationApi.getStatus();
        if (!apiStatus.available) {
          sendJson(res, 501, {
            ok: false,
            error: apiStatus.reason,
            hint: '请通过 Antigravity MCP App 侧栏入口打开工作室，或在注入 ConversationService 环境变量的 Antigravity 会话中启动服务。',
          });
          return;
        }
        const conv = await conversationApi.createConversation({
          title: task.title,
          modelAlias: task.recommendedModelAlias,
          prompt: task.prompt,
          tags: ['ai-agent-studio', task.assignedDepartment],
        });
        const updated = engine.updateTask(task.id, {
          status: 'running',
          conversationId: conv.id,
        });
        sendJson(res, 200, { ok: true, task: updated, conversation: conv });
        return;
      }

      // Roster customization (accept both POST and PATCH for proxy/sandbox compatibility)
      const rosterMatch = pathname.match(/^\/api\/roster\/([^/]+)$/);
      if (rosterMatch && (method === 'PATCH' || method === 'POST')) {
        const body = (await readJsonBody(req)) as Parameters<StudioEngine['customizeRosterEmployee']>[1];
        const emp = engine.customizeRosterEmployee(rosterMatch[1], body);
        if (!emp) {
          sendJson(res, 404, { ok: false, error: '员工不存在' });
          return;
        }
        sendJson(res, 200, { ok: true, employee: emp, snapshot: engine.getSnapshot() });
        return;
      }

      // Settings & Model Routing
      if (pathname === '/api/settings' && (method === 'PATCH' || method === 'POST')) {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const settings = engine.updateSettings(body);
        sendJson(res, 200, { ok: true, settings, snapshot: engine.getSnapshot() });
        return;
      }

      if (pathname === '/api/model-routing' && (method === 'PUT' || method === 'POST')) {
        const body = (await readJsonBody(req)) as Parameters<StudioEngine['updateModelRouting']>[0];
        const policy = engine.updateModelRouting(body);
        sendJson(res, 200, { ok: true, modelRouting: policy });
        return;
      }

      // Git read-only inspection
      const gitMatch = pathname.match(/^\/api\/git\/([^/]+)$/);
      if (gitMatch && method === 'GET') {
        const proj = engine.getProjectById(gitMatch[1], engine.getMode());
        const gitInfo = await inspectGitWorkspace(proj?.workspacePath ?? null);
        sendJson(res, 200, gitInfo);
        return;
      }

      // Local optional meme/sticker theater (read-only from user Pictures folder)
      if (pathname === '/api/lounge-stickers' && method === 'GET') {
        const result = listLoungeStickers(engine.getSettings().loungeStickerDir);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (pathname === '/api/lounge-stickers/match' && method === 'GET') {
        const stickerDir = engine.getSettings().loungeStickerDir;
        const listing = listLoungeStickers(stickerDir);
        const match = matchLoungeSticker(
          {
            action: url.searchParams.get('action') || '',
            target: url.searchParams.get('target') || undefined,
            supervisor: url.searchParams.get('supervisor') || undefined,
            slackingKind: url.searchParams.get('slackingKind') || undefined,
          },
          stickerDir,
        );
        sendJson(res, 200, {
          ok: true,
          dirExists: listing.exists,
          totalFiles: listing.files.length,
          matched: match
            ? {
                name: match.name,
                isAnimated: match.isAnimated,
                url: `/api/lounge-stickers/file?name=${encodeURIComponent(match.name)}`,
              }
            : null,
        });
        return;
      }

      if (pathname === '/api/lounge-stickers/file' && method === 'GET') {
        const fileName = url.searchParams.get('name') || '';
        const resolved = resolveSafeLoungeStickerPath(fileName, engine.getSettings().loungeStickerDir);
        if (!resolved) {
          sendJson(res, 404, { ok: false, error: 'Sticker not found' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': resolved.mimeType,
          'Content-Length': String(resolved.size),
          'Cache-Control': 'public, max-age=300',
        });
        const stream = fs.createReadStream(resolved.fullPath);
        stream.on('error', () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        stream.pipe(res);
        return;
      }

      // Export sanitized data
      if (pathname === '/api/export' && method === 'GET') {
        const data = engine.exportSanitizedData();
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ai-agent-studio-export.json"',
        });
        res.end(JSON.stringify(data, null, 2));
        return;
      }

      // Static frontend files
      if (method === 'GET' && !pathname.startsWith('/api/')) {
        const isHtmlEntry = pathname === '/' || pathname === '/index.html';
        if (!isHtmlEntry) {
          const safePath = pathname.replace(/^\/+/, '');
          const resolved = path.resolve(webDistDir, safePath);
          if (resolved.startsWith(path.resolve(webDistDir)) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
            const ext = path.extname(resolved).toLowerCase();
            const headers: Record<string, string> = {
              'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
            };
            if (safePath.startsWith('sprites/') || safePath.startsWith('studio-bg/')) {
              headers['Cache-Control'] = 'public, max-age=86400';
            }
            res.writeHead(200, headers);
            fs.createReadStream(resolved).pipe(res);
            return;
          }
        }
        const singleHtml = path.join(webDistDir, 'dist-single', 'index.html');
        const indexHtml =
          opts.preferSingleFileHtml && fs.existsSync(singleHtml)
            ? singleHtml
            : path.join(webDistDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          const actualPort = (server.address() as AddressInfo | null)?.port ?? opts.port;
          const html = renderHtmlEntry(indexHtml, {
            isSidecar: Boolean(opts.preferSingleFileHtml),
            port: actualPort,
            token: opts.sidecarToken ?? '',
          });
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(html);
          return;
        }
        sendJson(res, 404, {
          ok: false,
          error: '前端静态资源尚未构建，请运行 npm run build -w @studio/web',
        });
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Not Found' });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Internal Server Error',
      });
    }
  });

  // Listen FIRST before attaching WebSocketServer so EADDRINUSE never triggers unhandled ws error events
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port, opts.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const addr = server.address() as AddressInfo;
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('error', () => {
    // Guard against transient socket errors crashing the host-bound process
  });

  const broadcastSnapshot = (snapshot: StudioSnapshot) => {
    const msg = JSON.stringify({ type: 'snapshot', snapshot });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
    for (const sse of sseClients) {
      try {
        sse.write(`data: ${msg}\n\n`);
      } catch {
        sseClients.delete(sse);
      }
    }
  };

  const unsubscribe = engine.subscribe(broadcastSnapshot);

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'snapshot', snapshot: engine.getSnapshot() }));
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // ignore invalid client frames
      }
    });
  });

  return {
    server,
    wss,
    port: addr.port,
    host: opts.host,
    close: async () => {
      unsubscribe();
      for (const sse of sseClients) sse.end();
      sseClients.clear();
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
