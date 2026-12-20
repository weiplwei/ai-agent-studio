import type { OfficeTheme } from '@studio/shared';
import { resolveApiBase, resolveLoopbackFallbackOrigin } from './api-base.js';

export const BACKDROP_BOUNDS = {
  x: -772,
  y: -76,
  width: 1636,
  height: 920,
} as const;

const backdropCache = new Map<string, HTMLImageElement>();
const backdropStatus = new Map<string, 'loading' | 'ok' | 'missing'>();
const retriedLoopback = new Set<string>();
const retriedMcp = new Set<string>();

export type AnyBackdropKey =
  | OfficeTheme
  | 'dollhouse_day'
  | 'dollhouse_night'
  | 'dollhouse_club_day'
  | 'dollhouse_club_night'
  | 'dollhouse_roof_day'
  | 'dollhouse_roof_night'
  | 'dollhouse_dorm_day'
  | 'dollhouse_dorm_night';

export type McpBackdropLoader = (theme: AnyBackdropKey) => Promise<string | null>;
let mcpBackdropLoader: McpBackdropLoader | null = null;

export function clearMissingBackdropCache(): void {
  for (const [key, status] of backdropStatus.entries()) {
    if (status === 'missing') {
      backdropStatus.delete(key);
      backdropCache.delete(key);
      retriedMcp.delete(key);
    }
  }
}

export function registerMcpBackdropLoader(loader: McpBackdropLoader | null): void {
  mcpBackdropLoader = loader;
  if (loader) {
    clearMissingBackdropCache();
  }
}

export function getStudioBackdropUrl(theme: AnyBackdropKey): string {
  const base = resolveApiBase();
  return `${base}/studio-bg/${theme}.webp`;
}

export function getStudioBackdropImage(theme: AnyBackdropKey): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const status = backdropStatus.get(theme);
  if (status === 'missing') {
    return null;
  }

  let img = backdropCache.get(theme);
  if (!img) {
    img = new Image();
    backdropStatus.set(theme, 'loading');
    const primaryUrl = getStudioBackdropUrl(theme);
    const loopbackOrigin = resolveLoopbackFallbackOrigin();
    img.onload = () => {
      backdropStatus.set(theme, 'ok');
    };
    img.onerror = () => {
      if (!retriedLoopback.has(theme) && !primaryUrl.startsWith(loopbackOrigin)) {
        retriedLoopback.add(theme);
        backdropStatus.set(theme, 'loading');
        img!.src = `${loopbackOrigin}/studio-bg/${theme}.webp`;
        return;
      }
      if (mcpBackdropLoader && !retriedMcp.has(theme)) {
        retriedMcp.add(theme);
        backdropStatus.set(theme, 'loading');
        mcpBackdropLoader(theme)
          .then((dataUrl) => {
            if (dataUrl) {
              img!.src = dataUrl;
            } else {
              backdropStatus.set(theme, 'missing');
            }
          })
          .catch(() => {
            backdropStatus.set(theme, 'missing');
          });
        return;
      }
      backdropStatus.set(theme, 'missing');
    };
    img.src = primaryUrl;
    backdropCache.set(theme, img);
  }

  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function getDollhouseBackdropImage(isNight: boolean): HTMLImageElement | null {
  return getStudioBackdropImage(isNight ? 'dollhouse_night' : 'dollhouse_day');
}

export function getClubBackdropImage(isNight: boolean): HTMLImageElement | null {
  return getStudioBackdropImage(isNight ? 'dollhouse_club_night' : 'dollhouse_club_day');
}

export function getRoofBackdropImage(isNight: boolean): HTMLImageElement | null {
  return getStudioBackdropImage(isNight ? 'dollhouse_roof_night' : 'dollhouse_roof_day');
}

export function getDormBackdropImage(isNight: boolean): HTMLImageElement | null {
  return getStudioBackdropImage(isNight ? 'dollhouse_dorm_night' : 'dollhouse_dorm_day');
}
