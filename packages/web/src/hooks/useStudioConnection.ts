import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from '@modelcontextprotocol/ext-apps';
import type { StudioSnapshot } from '@studio/shared';

export interface McpBridgeState {
  isMcpApp: boolean;
  canSendMessage: boolean;
  launchConversation: (prompt: string) => Promise<{ ok: boolean; error?: string }>;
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
  const mcpAppRef = useRef<App | null>(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const resp = await fetch('/api/state');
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

  // Optional MCP App handshake when hosted inside Antigravity Aux Pane / Global Sidebar
  useEffect(() => {
    const isIframe = typeof window !== 'undefined' && window.parent !== window;
    if (!isIframe) return;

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
        // Fetch fresh state via app-only tool if HTTP /api/state isn't reachable (e.g. strict CSP)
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
        // Running in normal browser iframe or standalone mode
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // WebSocket real-time updates + auto reconnect (browser mode)
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    void fetchSnapshot();

    const connectWs = () => {
      if (disposed || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;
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
            reconnectTimer = window.setTimeout(connectWs, 2000);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        // Fallback polling for strict MCP CSP iframes without localhost ws
        pollTimer = window.setInterval(() => {
          if (mcpAppRef.current) {
            mcpAppRef.current
              .callServerTool({ name: 'studio_get_state', arguments: {} })
              .then((res) => {
                const sc = res?.structuredContent as { snapshot?: StudioSnapshot } | undefined;
                if (sc?.snapshot && !disposed) setSnapshot(sc.snapshot);
              })
              .catch(() => {});
          }
        }, 2500);
      }
    };

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      wsRef.current?.close();
    };
  }, [fetchSnapshot]);

  const apiCall = useCallback(async (url: string, init?: RequestInit) => {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error((data as { error?: string }).error || `HTTP ${resp.status}`);
    }
    return data;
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
