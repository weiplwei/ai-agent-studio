import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from '@modelcontextprotocol/ext-apps';
import type { StudioSnapshot } from '@studio/shared';
import {
  getBootGlobals,
  getHostSidecar,
  resolveApiBase,
  sidecarAwareFetch,
} from '../studio/api-base.js';
import { registerMcpPortraitLoader, registerMcpSpriteLoader } from '../studio/crosspet-sprites.js';
import { registerMcpStickerLoader } from '../studio/lounge-antics.js';
import { registerMcpPetLoader } from '../studio/pet-sprites.js';
import { registerMcpBackdropLoader } from '../studio/studio-backdrop.js';

export { resolveApiBase, sidecarAwareFetch };

export interface McpBridgeState {
  isMcpApp: boolean;
  canSendMessage: boolean;
  launchConversation: (prompt: string) => Promise<{ ok: boolean; error?: string }>;
}

class HttpResponseError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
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
    if (mcpAppRef.current) {
      try {
        const res = await mcpAppRef.current.callServerTool({ name: 'studio_get_state', arguments: {} });
        const sc = res?.structuredContent as { snapshot?: StudioSnapshot } | undefined;
        if (sc?.snapshot) {
          setSnapshot(sc.snapshot);
          setConnected(true);
          setError(null);
          return;
        }
      } catch {
        // fall through to HTTP fetch
      }
    }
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
    const app = new App({ name: 'AI Agent Studio', version: '1.1.2' }, {});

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
        mcpAppRef.current = app;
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
        registerMcpPortraitLoader(async (portraitId) => {
          const res = await app.callServerTool({
            name: 'studio_get_portrait',
            arguments: { portraitId },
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
        if (!cancelled) {
          mcpAppRef.current = null;
        }
      });

    return () => {
      cancelled = true;
      mcpAppRef.current = null;
      registerMcpSpriteLoader(null);
      registerMcpPortraitLoader(null);
      registerMcpStickerLoader(null);
      registerMcpBackdropLoader(null);
      registerMcpPetLoader(null);
      try {
        void (app as unknown as { close?: () => Promise<void> }).close?.();
      } catch {
        // ignore close failure
      }
    };
  }, []);

  // Real-time transport: WebSocket on loopback http/https with mutually exclusive SSE + polling fallback
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer);
        pollTimer = undefined;
      }
    };

    const closeSse = () => {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
    };

    void fetchSnapshot();

    const startPolling = () => {
      if (pollTimer !== undefined || disposed) return;
      pollTimer = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        void fetchSnapshot();
      }, 2500);
    };

    const handleVisibilityRefresh = () => {
      if (typeof document === 'undefined' || document.hidden || disposed) return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        void fetchSnapshot();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityRefresh);
    }

    const connectSse = () => {
      if (disposed || esRef.current || typeof EventSource === 'undefined') {
        if (!esRef.current) startPolling();
        return;
      }
      try {
        const apiBase = resolveApiBase();
        const bootToken = getBootGlobals().token?.trim() || '';
        const sseUrl = bootToken
          ? `${apiBase}/api/events?token=${encodeURIComponent(bootToken)}`
          : `${apiBase}/api/events`;
        const es = new EventSource(sseUrl);
        esRef.current = es;
        es.onopen = () => {
          if (!disposed) {
            stopPolling();
            setConnected(true);
            setError(null);
          }
        };
        es.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data) as { type?: string; snapshot?: StudioSnapshot };
            if (msg.type === 'snapshot' && msg.snapshot && !disposed) {
              stopPolling();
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
      const host = window.location.hostname;
      const isLoopbackHttp =
        (proto === 'http:' || proto === 'https:') && (host === '127.0.0.1' || host === 'localhost');
      if (!isLoopbackHttp) {
        // Sidecar plugin:// or SafeContentFrame blob: cannot upgrade to ws://host/ws; use SSE + polling
        connectSse();
        return;
      }

      const wsProto = proto === 'https:' ? 'wss:' : 'ws:';
      const bootToken = getBootGlobals().token?.trim() || '';
      const wsUrl = bootToken
        ? `${wsProto}//${window.location.host}/ws?token=${encodeURIComponent(bootToken)}`
        : `${wsProto}//${window.location.host}/ws`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!disposed) {
            closeSse();
            stopPolling();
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
          wsRef.current = null;
          if (!disposed) {
            setConnected(false);
            connectSse();
            if (reconnectTimer === undefined) {
              reconnectTimer = window.setTimeout(() => {
                reconnectTimer = undefined;
                connectWs();
              }, 3500);
            }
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
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      }
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      stopPolling();
      wsRef.current?.close();
      wsRef.current = null;
      closeSse();
    };
  }, [fetchSnapshot]);

  const apiCall = useCallback(async (path: string, init?: RequestInit) => {
    try {
      const resp = await sidecarAwareFetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...init,
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        snapshot?: StudioSnapshot;
        task?: { id?: string };
      };
      if (!resp.ok) {
        throw new HttpResponseError(resp.status, data.error || `HTTP ${resp.status}`);
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    } catch (fetchErr) {
      if (fetchErr instanceof HttpResponseError) {
        throw fetchErr;
      }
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
        const sc = toolRes?.structuredContent as {
          ok?: boolean;
          error?: string;
          snapshot?: StudioSnapshot;
          task?: { id?: string };
        } | undefined;
        if (sc?.ok) {
          if (sc.snapshot) setSnapshot(sc.snapshot);
          return sc;
        }
        throw new Error(sc?.error || 'MCP 代理修改失败');
      }
      throw fetchErr;
    }
  }, []);

  const queryApi = useCallback(async <T,>(path: string): Promise<T> => {
    try {
      const resp = await sidecarAwareFetch(path);
      if (!resp.ok) {
        throw new HttpResponseError(resp.status, `HTTP ${resp.status}`);
      }
      return (await resp.json()) as T;
    } catch (fetchErr) {
      if (fetchErr instanceof HttpResponseError) {
        throw fetchErr;
      }
      if (mcpAppRef.current) {
        const toolRes = await mcpAppRef.current.callServerTool({
          name: 'studio_query',
          arguments: { path },
        });
        const sc = toolRes?.structuredContent as { ok?: boolean; error?: string; data?: T } | undefined;
        if (sc?.ok && sc.data !== undefined) {
          return sc.data;
        }
        throw new Error(sc?.error || 'MCP 代理查询失败');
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
    queryApi,
  };
}
