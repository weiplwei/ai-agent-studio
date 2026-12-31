import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, WebSocket } from 'ws';
import {
  VALID_DEPARTMENT_IDS,
  VALID_LOUNGE_STAT_KINDS,
  VALID_SOUVENIR_IDS,
  redactText,
  type DepartmentId,
  type LoungeStatKind,
  type StudioSnapshot,
  type StudioSouvenirId,
  type StudioTaskStatus,
  type TaskPriority,
} from '@studio/shared';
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

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) return;
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (status === 413) {
    headers.Connection = 'close';
  }
  res.writeHead(status, headers);
  res.end(body);
}

function decodeRouteParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'Invalid URL encoding in path parameter');
  }
}

async function readJsonBody(req: http.IncomingMessage, maxBytes = 256 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        req.resume();
        reject(new HttpError(413, 'Request body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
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

const ALLOWED_PLUGIN_ORIGIN = 'plugin://antigravity-studio';
const LOOPBACK_DEV_ORIGIN_RE = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/i;
const LOOPBACK_HOST_HEADER_RE = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;
const MAX_SSE_CLIENTS = 16;

function isLoopbackHostHeader(hostHeader: string | undefined): boolean {
  if (!hostHeader || !hostHeader.trim()) return true;
  return LOOPBACK_HOST_HEADER_RE.test(hostHeader.trim());
}

function isSameServerOrigin(origin: string, port: number): boolean {
  const lower = origin.trim().toLowerCase();
  return (
    lower === `http://127.0.0.1:${port}` ||
    lower === `http://localhost:${port}` ||
    lower === `http://[::1]:${port}`
  );
}

function isCorsEnabledPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/') ||
    pathname === '/healthz' ||
    pathname.startsWith('/sprites/') ||
    pathname.startsWith('/studio-bg/')
  );
}

function isAllowedOrigin(originHeader: string | undefined, serverPort: number): boolean {
  if (!originHeader || !originHeader.trim()) return true;
  const lower = originHeader.trim().toLowerCase();
  if (isSameServerOrigin(lower, serverPort)) return true;
  if (lower === ALLOWED_PLUGIN_ORIGIN) return true;
  const explicitDevOrigin = process.env.STUDIO_DEV_CORS_ORIGIN?.trim().toLowerCase();
  if (explicitDevOrigin && LOOPBACK_DEV_ORIGIN_RE.test(explicitDevOrigin) && lower === explicitDevOrigin) {
    return true;
  }
  return false;
}

function isForbiddenSensitiveDir(rawPath: string): boolean {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('\0')) return true;
  const resolved = path.resolve(trimmed);
  const parsed = path.parse(resolved);
  // Reject filesystem roots like C:\ or /
  if (resolved === parsed.root) return true;
  const norm = resolved.replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');
  const homeNorm = os.homedir().replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');

  const forbiddenPrefixes = [
    'c:/windows',
    'c:/program files',
    'c:/program files (x86)',
    'c:/programdata',
    '/etc',
    '/proc',
    '/sys',
    '/dev',
    '/boot',
    '/root',
    `${homeNorm}/.ssh`,
    `${homeNorm}/.gnupg`,
    `${homeNorm}/.aws`,
    `${homeNorm}/.kube`,
    `${homeNorm}/.docker`,
  ];
  return forbiddenPrefixes.some((p) => norm === p || norm.startsWith(`${p}/`));
}

function safeTokenEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function applyCorsHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  serverPort: number,
): boolean {
  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string' || !originHeader.trim()) return true;
  const trimmed = originHeader.trim();
  if (!isAllowedOrigin(trimmed, serverPort)) {
    return false;
  }
  if (
    req.headers['access-control-request-private-network'] === 'true' ||
    (req.method ?? '').toUpperCase() === 'OPTIONS'
  ) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  res.setHeader('Access-Control-Allow-Origin', trimmed);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sidecar-Token');
  return true;
}

const VALID_TASK_PRIORITIES = new Set<TaskPriority>(['low', 'normal', 'high', 'urgent']);
const VALID_TASK_STATUSES = new Set<StudioTaskStatus>([
  'queued',
  'blocked',
  'running',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled',
]);

const htmlEntryCache = new Map<string, { mtimeMs: number; content: string }>();

function readCachedHtml(htmlPath: string): string {
  let mtimeMs = -1;
  try {
    mtimeMs = fs.statSync(htmlPath).mtimeMs;
  } catch {
    // ignore stat failure; readFileSync will surface error
  }
  const cached = htmlEntryCache.get(htmlPath);
  if (cached && cached.mtimeMs === mtimeMs && mtimeMs !== -1) {
    return cached.content;
  }
  const content = fs
    .readFileSync(htmlPath, 'utf8')
    .replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'))?/gi, '');
  if (mtimeMs !== -1) {
    if (htmlEntryCache.size >= 8) {
      const oldest = htmlEntryCache.keys().next().value;
      if (oldest) htmlEntryCache.delete(oldest);
    }
    htmlEntryCache.set(htmlPath, { mtimeMs, content });
  }
  return content;
}

function renderHtmlEntry(
  htmlPath: string,
  opts: { isSidecar: boolean; port: number; token: string },
): string {
  const rawHtml = readCachedHtml(htmlPath);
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
  dataDir?: string;
  hostBound?: boolean;
  version?: string;
  shutdownSecret?: string;
  onShutdownRequest?: (reason: string) => void;
  preferSingleFileHtml?: boolean;
  sidecarToken?: string;
  engine: StudioEngine;
  bus: StudioEventBus;
  conversationApi: ConversationApiAdapter;
  demoAdapter: DemoAdapter;
}): Promise<StudioServerHandle> {
  const { engine, bus, conversationApi, demoAdapter, webDistDir } = opts;
  const expectedToken = (opts.sidecarToken ?? '').trim() || crypto.randomBytes(32).toString('hex');
  const sseClients = new Set<http.ServerResponse>();
  const dispatchingTaskIds = new Set<string>();
  const preloadJs = loadSidecarPreloadJs();

  const server = http.createServer(async (req, res) => {
    try {
      if (!isLoopbackHostHeader(req.headers.host)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden Host header' });
        return;
      }

      let url: URL;
      try {
        url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
      } catch {
        sendJson(res, 400, { ok: false, error: 'Malformed request URL' });
        return;
      }
      const pathname = url.pathname;
      const method = (req.method ?? 'GET').toUpperCase();
      const actualPort = (server.address() as AddressInfo | null)?.port ?? opts.port;

      const corsPath = isCorsEnabledPath(pathname);
      const originAllowed = corsPath
        ? applyCorsHeaders(req, res, actualPort)
        : isAllowedOrigin(req.headers.origin, actualPort);

      if (!originAllowed && (pathname.startsWith('/api/') || (method !== 'GET' && method !== 'HEAD'))) {
        sendJson(res, 403, { ok: false, error: 'Forbidden Origin' });
        return;
      }

      if (method === 'OPTIONS') {
        if (!originAllowed) {
          res.writeHead(403);
          res.end();
          return;
        }
        res.writeHead(204);
        res.end();
        return;
      }

      if ((pathname === '/api/health' || pathname === '/healthz') && method === 'GET') {
        const providedHeader =
          typeof req.headers['x-sidecar-token'] === 'string' ? req.headers['x-sidecar-token'].trim() : '';
        const providedShutdown =
          typeof req.headers['x-studio-shutdown-secret'] === 'string'
            ? req.headers['x-studio-shutdown-secret'].trim()
            : '';
        const isAuthed =
          (providedHeader.length > 0 && safeTokenEquals(providedHeader, expectedToken)) ||
          (Boolean(opts.shutdownSecret) &&
            providedShutdown.length > 0 &&
            safeTokenEquals(providedShutdown, opts.shutdownSecret!));
        if (!isAuthed) {
          sendJson(res, 200, {
            ok: true,
            version: opts.version ?? '1.1.2',
            hostBound: Boolean(opts.hostBound),
          });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          version: opts.version ?? '1.1.2',
          pid: process.pid,
          mode: engine.getMode(),
          hostBound: Boolean(opts.hostBound),
          webDistDir,
          ...(opts.dataDir ? { dataDir: opts.dataDir } : {}),
          uptimeSec: Math.round(process.uptime()),
          capabilities: engine.getCapabilities(),
        });
        return;
      }

      if (pathname === '/api/lifecycle/shutdown' && method === 'POST') {
        const originStr = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
        if (originStr) {
          sendJson(res, 403, { ok: false, error: 'Cross-origin lifecycle shutdown forbidden' });
          return;
        }
        if (!opts.hostBound || !opts.shutdownSecret || !opts.onShutdownRequest) {
          sendJson(res, 403, { ok: false, error: 'Lifecycle handoff disabled for standalone server' });
          return;
        }
        const providedSecret =
          typeof req.headers['x-studio-shutdown-secret'] === 'string'
            ? req.headers['x-studio-shutdown-secret'].trim()
            : '';
        if (!providedSecret || !safeTokenEquals(providedSecret, opts.shutdownSecret)) {
          sendJson(res, 403, { ok: false, error: 'Invalid shutdown secret' });
          return;
        }
        let reason = 'handoff_requested';
        try {
          const body = (await readJsonBody(req)) as { reason?: unknown };
          if (typeof body?.reason === 'string' && body.reason.trim()) {
            reason = body.reason.trim().slice(0, 80);
          }
        } catch {
          // optional body
        }
        sendJson(res, 200, { ok: true, shuttingDown: true, reason });
        const cb = opts.onShutdownRequest;
        setTimeout(() => cb(reason), 25);
        return;
      }

      if (pathname.startsWith('/api/')) {
        const providedHeader = req.headers['x-sidecar-token'];
        const headerToken = typeof providedHeader === 'string' ? providedHeader.trim() : '';
        const allowQueryToken = pathname === '/api/events' || pathname === '/api/lounge-stickers/file';
        const provided =
          headerToken || (allowQueryToken ? (url.searchParams.get('token') ?? '').trim() : '');
        if (!provided || !safeTokenEquals(provided, expectedToken)) {
          sendJson(res, 403, { ok: false, error: 'Invalid or missing X-Sidecar-Token' });
          return;
        }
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
        if (sseClients.size >= MAX_SSE_CLIENTS) {
          sendJson(res, 503, { ok: false, error: 'Too many SSE connections' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify({ type: 'snapshot', snapshot: engine.getSnapshot() })}\n\n`);
        sseClients.add(res);
        const removeClient = () => {
          sseClients.delete(res);
        };
        req.on('close', removeClient);
        res.on('error', removeClient);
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
        const body = (await readJsonBody(req)) as { name?: unknown; workspacePath?: unknown; description?: unknown };
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) {
          sendJson(res, 400, { ok: false, error: '项目名称不能为空' });
          return;
        }
        let workspacePath: string | null = null;
        if (typeof body.workspacePath === 'string' && body.workspacePath.trim()) {
          if (isForbiddenSensitiveDir(body.workspacePath)) {
            sendJson(res, 400, { ok: false, error: '不允许关联文件系统根目录或系统敏感目录' });
            return;
          }
          workspacePath = body.workspacePath.trim();
        }
        const project = engine.createProject({
          name,
          workspacePath,
          description: typeof body.description === 'string' ? body.description : '',
        });
        sendJson(res, 201, { ok: true, project });
        return;
      }

      if (pathname === '/api/projects/switch' && method === 'POST') {
        const body = (await readJsonBody(req)) as { projectId?: unknown };
        const projectId = typeof body.projectId === 'string' ? body.projectId : null;
        engine.switchProject(projectId);
        sendJson(res, 200, { ok: true, snapshot: engine.getSnapshot() });
        return;
      }

      const archiveMatch = pathname.match(/^\/api\/projects\/([^/]+)\/archive$/);
      if (archiveMatch && method === 'POST') {
        const body = (await readJsonBody(req)) as { archived?: unknown };
        const projectId = decodeRouteParam(archiveMatch[1]);
        const proj = engine.archiveProject(projectId, typeof body.archived === 'boolean' ? body.archived : true);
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
          projectId?: unknown;
          title?: unknown;
          prompt?: unknown;
          priority?: unknown;
          complexity?: unknown;
          highRisk?: unknown;
          dependencies?: unknown;
          assignedDepartment?: Parameters<StudioEngine['createTask']>[0]['assignedDepartment'];
        };
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
        if (!title || !prompt) {
          sendJson(res, 400, { ok: false, error: '任务标题和描述不能为空' });
          return;
        }
        const deps = Array.isArray(body.dependencies)
          ? body.dependencies.filter((d): d is string => typeof d === 'string')
          : [];
        const priority =
          typeof body.priority === 'string' && VALID_TASK_PRIORITIES.has(body.priority as TaskPriority)
            ? (body.priority as TaskPriority)
            : undefined;
        const complexity =
          body.complexity === 'simple' || body.complexity === 'medium' || body.complexity === 'complex'
            ? body.complexity
            : undefined;
        if (
          body.assignedDepartment !== undefined &&
          (typeof body.assignedDepartment !== 'string' ||
            !VALID_DEPARTMENT_IDS.has(body.assignedDepartment as DepartmentId))
        ) {
          sendJson(res, 400, { ok: false, error: 'Invalid assignedDepartment' });
          return;
        }
        const task = engine.createTask({
          projectId: typeof body.projectId === 'string' ? body.projectId : undefined,
          title,
          prompt,
          priority,
          complexity,
          highRisk: typeof body.highRisk === 'boolean' ? body.highRisk : undefined,
          dependencies: deps,
          assignedDepartment:
            typeof body.assignedDepartment === 'string'
              ? (body.assignedDepartment as DepartmentId)
              : undefined,
        });
        sendJson(res, 201, { ok: true, task });
        return;
      }

      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (taskMatch && method === 'PATCH') {
        const taskId = decodeRouteParam(taskMatch[1]);
        const rawBody = (await readJsonBody(req)) as Record<string, unknown>;
        const patch: Parameters<StudioEngine['updateTask']>[1] = {};
        if (typeof rawBody.priority === 'string' && VALID_TASK_PRIORITIES.has(rawBody.priority as TaskPriority)) {
          patch.priority = rawBody.priority as TaskPriority;
        }
        if (typeof rawBody.status === 'string' && VALID_TASK_STATUSES.has(rawBody.status as StudioTaskStatus)) {
          patch.status = rawBody.status as StudioTaskStatus;
        }
        if (rawBody.conversationId === null || typeof rawBody.conversationId === 'string') {
          patch.conversationId = rawBody.conversationId;
        }
        if (rawBody.assignedAgentId === null || typeof rawBody.assignedAgentId === 'string') {
          patch.assignedAgentId = rawBody.assignedAgentId;
        }
        if (rawBody.resultSummary === null || typeof rawBody.resultSummary === 'string') {
          patch.resultSummary = rawBody.resultSummary;
        }
        if (rawBody.errorSummary === null || typeof rawBody.errorSummary === 'string') {
          patch.errorSummary = rawBody.errorSummary;
        }
        const updated = engine.updateTask(taskId, patch);
        if (!updated) {
          sendJson(res, 404, { ok: false, error: '任务不存在' });
          return;
        }
        sendJson(res, 200, { ok: true, task: updated });
        return;
      }

      if (taskMatch && method === 'DELETE') {
        const ok = engine.deleteTask(decodeRouteParam(taskMatch[1]));
        sendJson(res, ok ? 200 : 404, { ok });
        return;
      }

      const dispatchMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/dispatch$/);
      if (dispatchMatch && method === 'POST') {
        const taskId = decodeRouteParam(dispatchMatch[1]);
        if (dispatchingTaskIds.has(taskId)) {
          sendJson(res, 409, { ok: false, error: '该任务正在派发中，请勿重复提交' });
          return;
        }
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
        if (task.status === 'running' || task.status === 'completed' || task.status === 'cancelled') {
          sendJson(res, 409, { ok: false, error: `该任务当前状态为 ${task.status}，无法重复派发` });
          return;
        }
        const runningCount = snap.agents.filter((a) => a.isLive).length + dispatchingTaskIds.size;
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
        dispatchingTaskIds.add(taskId);
        try {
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
        } finally {
          dispatchingTaskIds.delete(taskId);
        }
        return;
      }

      // Roster customization (accept both POST and PATCH for proxy/sandbox compatibility)
      const rosterMatch = pathname.match(/^\/api\/roster\/([^/]+)$/);
      if (rosterMatch && (method === 'PATCH' || method === 'POST')) {
        const rosterId = decodeRouteParam(rosterMatch[1]);
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { ok: false, error: 'Invalid roster patch payload' });
          return;
        }
        if (
          body.department !== undefined &&
          (typeof body.department !== 'string' || !VALID_DEPARTMENT_IDS.has(body.department as DepartmentId))
        ) {
          sendJson(res, 400, { ok: false, error: 'Invalid department' });
          return;
        }
        if (
          body.appearance !== undefined &&
          (!body.appearance || typeof body.appearance !== 'object' || Array.isArray(body.appearance))
        ) {
          sendJson(res, 400, { ok: false, error: 'Invalid appearance payload' });
          return;
        }
        const emp = engine.customizeRosterEmployee(
          rosterId,
          body as Parameters<StudioEngine['customizeRosterEmployee']>[1],
        );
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
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { ok: false, error: 'Invalid settings payload' });
          return;
        }
        if (
          typeof body.loungeStickerDir === 'string' &&
          body.loungeStickerDir.trim() &&
          isForbiddenSensitiveDir(body.loungeStickerDir)
        ) {
          sendJson(res, 400, { ok: false, error: '不允许将系统敏感目录设为表情素材目录' });
          return;
        }
        const settings = engine.updateSettings(body);
        sendJson(res, 200, { ok: true, settings, snapshot: engine.getSnapshot() });
        return;
      }

      if (pathname === '/api/model-routing' && (method === 'PUT' || method === 'POST')) {
        const body = (await readJsonBody(req)) as Parameters<StudioEngine['updateModelRouting']>[0];
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { ok: false, error: 'Invalid model routing policy' });
          return;
        }
        const policy = engine.updateModelRouting(body);
        sendJson(res, 200, { ok: true, modelRouting: policy });
        return;
      }

      if (pathname === '/api/fun-stats' && (method === 'POST' || method === 'PATCH')) {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { ok: false, error: 'Invalid fun-stats payload' });
          return;
        }
        let earnSouvenir: StudioSouvenirId | undefined;
        if (body.earnSouvenir !== undefined) {
          if (typeof body.earnSouvenir !== 'string' || !VALID_SOUVENIR_IDS.has(body.earnSouvenir as StudioSouvenirId)) {
            sendJson(res, 400, { ok: false, error: 'Invalid souvenir id' });
            return;
          }
          earnSouvenir = body.earnSouvenir as StudioSouvenirId;
        }
        let recordLounge: LoungeStatKind | undefined;
        if (body.recordLounge !== undefined) {
          if (typeof body.recordLounge !== 'string' || !VALID_LOUNGE_STAT_KINDS.has(body.recordLounge as LoungeStatKind)) {
            sendJson(res, 400, { ok: false, error: 'Invalid lounge stat kind' });
            return;
          }
          recordLounge = body.recordLounge as LoungeStatKind;
        }
        if (
          body.merge !== undefined &&
          (!body.merge || typeof body.merge !== 'object' || Array.isArray(body.merge))
        ) {
          sendJson(res, 400, { ok: false, error: 'Invalid merge payload' });
          return;
        }
        const funStats = engine.updateFunStats({
          earnSouvenir,
          recordLounge,
          merge: body.merge,
        });
        sendJson(res, 200, { ok: true, funStats, snapshot: engine.getSnapshot() });
        return;
      }

      // Git read-only inspection
      const gitMatch = pathname.match(/^\/api\/git\/([^/]+)$/);
      if (gitMatch && method === 'GET') {
        const proj = engine.getProjectById(decodeRouteParam(gitMatch[1]), engine.getMode());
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
          process.env,
          listing,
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
          let decodedPath: string;
          try {
            decodedPath = decodeURIComponent(pathname);
          } catch {
            sendJson(res, 400, { ok: false, error: 'Invalid path encoding' });
            return;
          }
          if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
            sendJson(res, 400, { ok: false, error: 'Invalid static path' });
            return;
          }
          const safePath = decodedPath.replace(/^\/+/, '');
          if (safePath.startsWith('..') || /^[A-Za-z]:/.test(safePath) || safePath.split('/').includes('..')) {
            sendJson(res, 403, { ok: false, error: 'Forbidden path' });
            return;
          }
          const resolvedRoot = path.resolve(webDistDir);
          const candidate = path.resolve(resolvedRoot, safePath);
          let fileReal: string | null = null;
          try {
            if (fs.existsSync(resolvedRoot) && fs.existsSync(candidate)) {
              const rootReal = fs.realpathSync(resolvedRoot);
              const candidateReal = fs.realpathSync(candidate);
              const rel = path.relative(rootReal, candidateReal);
              if (rel && !rel.startsWith('..') && !path.isAbsolute(rel) && fs.statSync(candidateReal).isFile()) {
                fileReal = candidateReal;
              }
            }
          } catch {
            fileReal = null;
          }
          if (fileReal) {
            const ext = path.extname(fileReal).toLowerCase();
            const headers: Record<string, string> = {
              'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
            };
            if (safePath.startsWith('sprites/') || safePath.startsWith('studio-bg/')) {
              headers['Cache-Control'] = 'public, max-age=86400';
            } else if (ext === '.html') {
              headers['Cache-Control'] = 'no-store';
            }
            res.writeHead(200, headers);
            const stream = fs.createReadStream(fileReal);
            stream.on('error', () => {
              if (!res.headersSent) res.writeHead(500);
              res.end();
            });
            stream.pipe(res);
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
            token: expectedToken,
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
      if (res.headersSent) {
        res.end();
        return;
      }
      const status = err instanceof HttpError ? err.status : 500;
      const msg = err instanceof Error ? redactText(err.message, 240) : 'Internal Server Error';
      sendJson(res, status, { ok: false, error: msg });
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
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024,
    verifyClient: (info, done) => {
      if (!isLoopbackHostHeader(info.req.headers.host)) {
        done(false, 403, 'Forbidden Host');
        return;
      }
      if (!isAllowedOrigin(info.origin, addr.port)) {
        done(false, 403, 'Forbidden Origin');
        return;
      }
      const headerVal = info.req.headers['x-sidecar-token'];
      let provided = typeof headerVal === 'string' ? headerVal.trim() : '';
      if (!provided && info.req.url) {
        try {
          const wsUrl = new URL(info.req.url, `http://127.0.0.1:${addr.port}`);
          provided = (wsUrl.searchParams.get('token') ?? '').trim();
        } catch {
          // ignore malformed ws url
        }
      }
      if (!provided || !safeTokenEquals(provided, expectedToken)) {
        done(false, 403, 'Invalid or missing X-Sidecar-Token');
        return;
      }
      done(true);
    },
  });
  wss.on('error', () => {
    // Guard against transient socket errors crashing the host-bound process
  });
  const wsAlive = new WeakMap<WebSocket, boolean>();

  const broadcastSnapshot = (snapshot: StudioSnapshot) => {
    const msg = JSON.stringify({ type: 'snapshot', snapshot });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && client.bufferedAmount <= 4 * 1024 * 1024) {
        try {
          client.send(msg);
        } catch {
          // ignore failing socket
        }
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

  const sseHeartbeat = setInterval(() => {
    for (const sse of sseClients) {
      try {
        sse.write(': ping\n\n');
      } catch {
        sseClients.delete(sse);
      }
    }
  }, 25_000);
  sseHeartbeat.unref?.();

  const wsHeartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (wsAlive.get(client) === false) {
        try {
          client.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      wsAlive.set(client, false);
      try {
        client.ping();
      } catch {
        try {
          client.terminate();
        } catch {
          // ignore
        }
      }
    }
  }, 30_000);
  wsHeartbeat.unref?.();

  const unsubscribe = engine.subscribe(broadcastSnapshot);

  wss.on('connection', (ws) => {
    wsAlive.set(ws, true);
    ws.on('pong', () => {
      wsAlive.set(ws, true);
    });
    ws.on('error', () => {
      // Prevent unhandled socket error from crashing server
    });
    try {
      ws.send(JSON.stringify({ type: 'snapshot', snapshot: engine.getSnapshot() }));
    } catch {
      // ignore closed socket
    }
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
      clearInterval(sseHeartbeat);
      clearInterval(wsHeartbeat);
      unsubscribe();
      for (const sse of sseClients) {
        try {
          sse.end();
        } catch {
          // ignore
        }
      }
      sseClients.clear();
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      server.closeIdleConnections?.();
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
