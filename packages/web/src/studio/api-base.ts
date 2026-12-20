export interface StudioBootGlobals {
  isSidecar?: boolean;
  port?: number;
  origin?: string;
  token?: string;
}

export function getBootGlobals(): StudioBootGlobals {
  if (typeof window === 'undefined') return {};
  return (window as unknown as { __STUDIO_BOOT__?: StudioBootGlobals }).__STUDIO_BOOT__ ?? {};
}

export function getHostSidecar(): { fetch?: (url: string, init?: RequestInit) => Promise<Response> } | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as unknown as { sidecar?: { fetch?: (url: string, init?: RequestInit) => Promise<Response> } })
      .sidecar ?? null
  );
}

export function resolveLoopbackFallbackOrigin(): string {
  const origin = getBootGlobals().origin?.trim();
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, '');
  }
  return 'http://127.0.0.1:4318';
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
    return resolveLoopbackFallbackOrigin();
  }
  if ((proto === 'http:' || proto === 'https:') && (host === '127.0.0.1' || host === 'localhost')) {
    return '';
  }
  return resolveLoopbackFallbackOrigin();
}

export async function sidecarAwareFetch(path: string, init?: RequestInit): Promise<Response> {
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
