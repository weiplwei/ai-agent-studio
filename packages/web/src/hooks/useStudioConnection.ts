import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from '@modelcontextprotocol/ext-apps';
import type { StudioSnapshot } from '@studio/shared';
import { registerMcpSpriteLoader } from '../studio/crosspet-sprites.js';
import { registerMcpStickerLoader } from '../studio/lounge-antics.js';
import { registerMcpPetLoader } from '../studio/pet-sprites.js';
import { registerMcpBackdropLoader } from '../studio/studio-backdrop.js';

export interface McpBridgeState {
  isMcpApp: boolean;
  canSendMessage: boolean;
  launchConversation: (prompt: string) => Promise<{ ok: boolean; error?: string }>;
}

interface StudioBootGlobals {
  isSidecar?: boolean;
  port?: number;
  origin?: string;
  token?: string;
}

function getBootGlobals(): StudioBootGlobals {
  if (typeof window === 'undefined') return {};
  return ((window as unknown as { __STUDIO_BOOT__?: StudioBootGlobals }).__STUDIO_BOOT__ ?? {});
}

function getHostSidecar(): { fetch?: (url: string, init?: RequestInit) => Promise<Response> } | null {
  if (typeof window === 'undefined') return null;
  return ((window as unknown as { sidecar?: { fetch?: (url: string, init?: RequestInit) => Promise<Response> } }).sidecar ?? null);
}

export function resolveApiBase(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol;
  const host = window.location.hostname;
  const boot = getBootGlobals();
  if (boot.isSidecar) {
    if (proto === 'http:' || proto === 'https:' || proto === 'plugin:') {
      return '';
    }
    return boot.origin || 'http://127.0.0.1:4318';
  }
  if ((proto === 'http:' || proto === 'https:') && (host === '127.0.0.1' || host === 'localhost')) {
    return '';
  }
  return boot.origin || 'http://127.0.0.1:4318';
}

async function sidecarAwareFetch(path: string, init?: RequestInit): Promise<Response> {
  const apiBase = resolveApiBase();
  const url = `${apiBase}${path}`;
  const bootToken = getBootGlobals().token;
  const hostSidecar = getHostSidecar();

  const headers = new Headers(init?.headers || {});
  if (bootToken && !headers.has('X-Sidecar-Token')) {
    headers.set('X-Sidecar-Token', bootToken);
  }
  const mergedInit: RequestInit = { ...init, headers };

  if (apiBase === '' && hostSidecar && typeof hostSidecar.fetch === 'function') {
    return hostSidecar.fetch(path, mergedInit);
  }
  return window.fetch(url, mergedInit);
}

export function useStudioConnection() {
  const [snapshot, setSnapshot] = useState<StudioSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mcpState, setMcpState] = useState<McpBridgeState>({
    isMcpApp: false,
    canSendMessage: false,
    launchConversation: async () => ({ ok: false, error: '当前不在 Antigravity MCP App 容器内' }),
  });

  const wsRef = useRef<WebSocket | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const mcpAppRef = useRef<App | null>(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const resp = await sidecarAwareFetch('/api/state');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as StudioSnapshot;
      setSnapshot(data);
      setConnected(true);
      setError(null);
    } catch (err) {
      setConnected(false);
      setError(err instanceof Error ? err.message : '无法连接本地 Studio 服务');
    }
  }, []);

  // Optional MCP App handshake ONLY when inside an MCP App iframe (skipped for native Sidecar)
  useEffect(() => {
    const isIframe = typeof window !== 'undefined' && window.parent !== window;
    const isNativeSidecar = Boolean(getBootGlobals().isSidecar || getHostSidecar());
    if (!isIframe || isNativeSidecar) return;

    let cancelled = false;
    const app = new App({ name: 'AI Agent Studio', version: '1.0.0' }, {});
    mcpAppRef.current = app;

    app.ontoolresult = (result) => {
      const sc = result?.structuredContent as { snapshot?: StudioSnapshot } | undefined;
      if (sc?.snapshot && !cancelled) {
        setSnapshot(sc.snapshot);
        setConnected(true);
      }
    };

    app
      .connect()
      .then(() => {
        if (cancelled) return;
        registerMcpSpriteLoader(async (characterId, pose) => {
          const res = await app.callServerTool({
            name: 'studio_get_sprite',
            arguments: { characterId, pose },
          });
          return (res?.structuredContent as { dataUrl?: string | null } | undefined)?.dataUrl ?? null;
        });
        registerMcpStickerLoader(async (query) => {
          const res = await app.callServerTool({
            name: 'studio_get_lounge_sticker',
            arguments: {
              action: query.action,
              target: query.target,
              supervisor: query.supervisor,
              slackingKind: query.slackingKind,
            },
          });
          return (
            (res?.structuredContent as { name?: string | null; isAnimated?: boolean; dataUrl?: string | null } | undefined)
              ? {
                  name: (res.structuredContent as { name?: string | null }).name ?? null,
                  isAnimated: (res.structuredContent as { isAnimated?: boolean }).isAnimated,
                  dataUrl: (res.structuredContent as { dataUrl?: string | null }).dataUrl ?? null,
                }
              : null
          );
        });
        registerMcpBackdropLoader(async (theme) => {
          const res = await app.callServerTool({
            name: 'studio_get_backdrop',
            arguments: { theme },
          });
          return (res?.structuredContent as { dataUrl?: string | null } | undefined)?.dataUrl ?? null;
        });
        registerMcpPetLoader(async (petId) => {
          const res = await app.callServerTool({
            name: 'studio_get_pet_sprite',
            arguments: { petId },
          });
          return (res?.structuredContent as { dataUrl?: string | null } | undefined)?.dataUrl ?? null;
        });
        const caps = app.getHostCapabilities();
        const canMsg = Boolean(caps?.message);
        setMcpState({
          isMcpApp: true,
          canSendMessage: canMsg,
          launchConversation: async (prompt: string) => {
            if (!canMsg) {
              return { ok: false, error: '当前页面表面不支持直接发送新会话消息（例如全屏全局视图），请使用对话侧栏或本地服务。' };
            }
            try {
              await app.sendMessage({
                role: 'user',
                content: [{ type: 'text', text: prompt }],
                _meta: { 'com.google.antigravity/message': { target: 'new' } },
              } as Parameters<App['sendMessage']>[0]);
              return { ok: true };
            } catch (err) {
              return { ok: false, error: err instanceof Error ? err.message : '发送消息失败' };
            }
          },
        });
        app
          .callServerTool({ name: 'studio_get_state', arguments: {} })
          .then((res) => {
            const sc = res?.structuredContent as { snapshot?: StudioSnapshot } | undefined;
            if (sc?.snapshot && !cancelled) {
              setSnapshot(sc.snapshot);
              setConnected(true);
            }
          })
          .catch(() => {});
      })
      .catch(() => {
        // Standalone or non-MCP iframe
      });

    return () => {
      cancelled = true;
      registerMcpSpriteLoader(null);
      registerMcpStickerLoader(null);
      registerMcpBackdropLoader(null);
      registerMcpPetLoader(null);
    };
  }, []);

  // Real-time transport: WebSocket on http/https with automatic SSE + polling fallback (and SSE directly on plugin:// or blob:)
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    void fetchSnapshot();

    const startPolling = () => {
      if (pollTimer || disposed) return;
      pollTimer = window.setInterval(() => {
        if (mcpAppRef.current) {
          mcpAppRef.current
            .callServerTool({ name: 'studio_get_state', arguments: {} })
            .then((res) => {
              const sc = res?.structuredContent as { snapshot?: StudioSnapshot } | undefined;
              if (sc?.snapshot && !disposed) {
                setSnapshot(sc.snapshot);
                setConnected(true);
              }
            })
            .catch(() => {
              void fetchSnapshot();
            });
        } else {
          void fetchSnapshot();
        }
      }, 2500);
    };

    const connectSse = () => {
      if (disposed || typeof EventSource === 'undefined') {
        startPolling();
        return;
      }
      try {
        const apiBase = resolveApiBase();
        const es = new EventSource(`${apiBase}/api/events`);
        esRef.current = es;
        es.onopen = () => {
          if (!disposed) {
            setConnected(true);
            setError(null);
          }
        };
        es.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data) as { type?: string; snapshot?: StudioSnapshot };
            if (msg.type === 'snapshot' && msg.snapshot && !disposed) {
              setSnapshot(msg.snapshot);
              setConnected(true);
              setError(null);
            }
          } catch {
            // ignore
          }
        };
        es.onerror = () => {
          if (!disposed) {
            startPolling();
          }
        };
      } catch {
        startPolling();
      }
    };

    const connectWs = () => {
      if (disposed || typeof window === 'undefined') return;
      const proto = window.location.protocol;
      if (proto !== 'http:' && proto !== 'https:') {
        // Sidecar plugin:// or SafeContentFrame blob: cannot upgrade to ws://host/ws; use SSE + polling
        connectSse();
        return;
      }

      const wsProto = proto === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${window.location.host}/ws`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!disposed) {
            setConnected(true);
            setError(null);
          }
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data) as { type?: string; snapshot?: StudioSnapshot };
            if (msg.type === 'snapshot' && msg.snapshot && !disposed) {
              setSnapshot(msg.snapshot);
            }
          } catch {
            // ignore
          }
        };

        ws.onclose = () => {
          if (!disposed) {
            setConnected(false);
            if (!esRef.current) {
              connectSse();
            }
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        connectSse();
      }
    };

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      wsRef.current?.close();
      esRef.current?.close();
    };
  }, [fetchSnapshot]);

  const apiCall = useCallback(async (path: string, init?: RequestInit) => {
    try {
      const resp = await sidecarAwareFetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...init,
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string; snapshot?: StudioSnapshot };
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    } catch (fetchErr) {
      if (mcpAppRef.current) {
        let parsedBody: unknown = undefined;
        if (typeof init?.body === 'string' && init.body.trim()) {
          try {
            parsedBody = JSON.parse(init.body);
          } catch {
            parsedBody = undefined;
          }
        }
        const toolRes = await mcpAppRef.current.callServerTool({
          name: 'studio_mutate',
          arguments: {
            path,
            method: init?.method || 'POST',
            body: parsedBody as Record<string, unknown> | undefined,
          },
        });
        const sc = toolRes?.structuredContent as { ok?: boolean; error?: string; snapshot?: StudioSnapshot } | undefined;
        if (sc?.ok) {
          if (sc.snapshot) setSnapshot(sc.snapshot);
          return sc;
        }
        throw new Error(sc?.error || 'MCP 代理修改失败');
      }
      throw fetchErr;
    }
  }, []);

  return {
    snapshot,
    connected,
    error,
    mcpState,
    refresh: fetchSnapshot,
    apiCall,
  };
}
