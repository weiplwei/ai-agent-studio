import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ModelRoutingPolicy, StudioSettings } from '@studio/shared';
import { DEFAULT_MODEL_ROUTING_POLICY } from '@studio/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface ServerConfig {
  host: string;
  port: number;
  dataDir: string;
  antigravityBrainDir: string;
  maxVisibleAgents: number;
  maxConcurrency: number;
  recentConversationsLimit: number;
  pollIntervalMs: number;
  staleActiveWindowMs: number;
  historyLimit: number;
  uiDefaults: Omit<StudioSettings, 'maxConcurrency' | 'maxVisibleAgents'>;
  modelRouting: ModelRoutingPolicy;
  webDistDir: string;
}

export function resolveRootDir(): string {
  // Works from repo src/dist, as well as self-contained plugin dist/ or sidecars/studio/
  const candidates = [
    process.cwd(),
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '..', '..'),
    path.resolve(__dirname, '..', '..', '..'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'config', 'studio.default.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

function isBuiltWebDir(dir: string): boolean {
  const indexPath = path.join(dir, 'index.html');
  if (!fs.existsSync(indexPath)) return false;
  if (fs.existsSync(path.join(dir, 'dist', 'index.html'))) return false;
  try {
    const html = fs.readFileSync(indexPath, 'utf8');
    return !html.includes('/src/main.tsx');
  } catch {
    return false;
  }
}

export function resolveDefaultWebDistDir(rootDir = resolveRootDir()): string {
  const envDir = process.env.STUDIO_WEB_DIST_DIR?.trim();
  if (envDir && fs.existsSync(path.join(envDir, 'index.html'))) {
    return envDir;
  }

  const candidates = [
    path.join(rootDir, 'packages', 'web', 'dist'),
    path.resolve(__dirname, '..', 'web'),
    path.resolve(__dirname, '..', '..', 'web'),
  ];

  for (const dir of candidates) {
    if (isBuiltWebDir(dir)) {
      return dir;
    }
  }
  return path.join(rootDir, 'packages', 'web', 'dist');
}

function readJsonSafe<T>(filePath: string): Partial<T> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<T>;
  } catch {
    return null;
  }
}

function isLoopbackBindHost(host: string): boolean {
  const lower = host.trim().toLowerCase();
  return lower === '127.0.0.1' || lower === 'localhost' || lower === '::1' || lower === '[::1]';
}

export function isSourceRepoRoot(rootDir: string): boolean {
  return fs.existsSync(path.join(rootDir, 'packages', 'server', 'package.json'));
}

export function resolveDefaultDataDir(
  rootDir = resolveRootDir(),
  homeDir = os.homedir(),
): string {
  if (isSourceRepoRoot(rootDir)) {
    return path.join(rootDir, 'data');
  }
  return path.join(homeDir, '.gemini', 'antigravity', 'studio-data');
}

const MIGRATABLE_DATA_FILES = [
  'projects.json',
  'roster.json',
  'tasks.json',
  'settings.json',
  'model-routing.json',
  'fun-stats.json',
  'history.jsonl',
];

/**
 * One-time non-destructive migration when upgrading from plugin-local `<pluginRoot>/data`
 * to user-level `~/.gemini/antigravity/studio-data`. Existing files in targetDir are never overwritten.
 */
export function migrateLegacyDataDirIfNeeded(legacyDir: string, targetDir: string): boolean {
  try {
    if (path.resolve(legacyDir).toLowerCase() === path.resolve(targetDir).toLowerCase()) {
      return false;
    }
    if (!fs.existsSync(legacyDir) || !fs.statSync(legacyDir).isDirectory()) {
      return false;
    }
    const legacyEntries = MIGRATABLE_DATA_FILES.filter((name) =>
      fs.existsSync(path.join(legacyDir, name)),
    );
    if (legacyEntries.length === 0) return false;

    const targetHasCoreData = ['roster.json', 'projects.json', 'settings.json', 'fun-stats.json'].some(
      (name) => fs.existsSync(path.join(targetDir, name)),
    );
    if (targetHasCoreData) return false;

    fs.mkdirSync(targetDir, { recursive: true });
    let copied = 0;
    for (const name of legacyEntries) {
      const src = path.join(legacyDir, name);
      const dest = path.join(targetDir, name);
      if (!fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
        copied += 1;
      }
    }
    return copied > 0;
  } catch {
    return false;
  }
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const rootDir = resolveRootDir();
  const studioJson = readJsonSafe<Record<string, unknown>>(path.join(rootDir, 'config', 'studio.default.json')) ?? {};
  const routingJson = readJsonSafe<ModelRoutingPolicy>(path.join(rootDir, 'config', 'model-routing.default.json'));

  const envPort = process.env.STUDIO_PORT ? Number(process.env.STUDIO_PORT) : undefined;
  const envHost = process.env.STUDIO_HOST;
  const envBrainDir = process.env.ANTIGRAVITY_BRAIN_DIR;
  const envDataDir = process.env.STUDIO_DATA_DIR;

  const defaultBrainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  const configuredBrainDir =
    typeof studioJson.antigravityBrainDir === 'string' && studioJson.antigravityBrainDir.trim()
      ? studioJson.antigravityBrainDir.trim()
      : defaultBrainDir;

  const uiDefaultsRaw = (studioJson.uiDefaults ?? {}) as Partial<ServerConfig['uiDefaults']>;

  const rawHost = overrides.host ?? envHost ?? (typeof studioJson.host === 'string' ? studioJson.host : '127.0.0.1');
  let host = rawHost;
  if (!isLoopbackBindHost(rawHost) && process.env.STUDIO_ALLOW_NON_LOOPBACK !== '1') {
    console.warn(
      `[ai-agent-studio] Refusing non-loopback host "${rawHost}"; binding to 127.0.0.1 instead (set STUDIO_ALLOW_NON_LOOPBACK=1 to override).`,
    );
    host = '127.0.0.1';
  }

  const resolvedDataDir = overrides.dataDir ?? envDataDir ?? resolveDefaultDataDir(rootDir);
  if (!overrides.dataDir && !envDataDir && !isSourceRepoRoot(rootDir)) {
    migrateLegacyDataDirIfNeeded(path.join(rootDir, 'data'), resolvedDataDir);
  }

  const cfg: ServerConfig = {
    host,
    port: overrides.port ?? (Number.isFinite(envPort) ? envPort! : typeof studioJson.port === 'number' ? studioJson.port : 4318),
    dataDir: resolvedDataDir,
    antigravityBrainDir: overrides.antigravityBrainDir ?? envBrainDir ?? configuredBrainDir,
    maxVisibleAgents: overrides.maxVisibleAgents ?? (typeof studioJson.maxVisibleAgents === 'number' ? studioJson.maxVisibleAgents : 18),
    maxConcurrency: overrides.maxConcurrency ?? (typeof studioJson.maxConcurrency === 'number' ? studioJson.maxConcurrency : 4),
    recentConversationsLimit: overrides.recentConversationsLimit ?? (typeof studioJson.recentConversationsLimit === 'number' ? studioJson.recentConversationsLimit : 40),
    pollIntervalMs: overrides.pollIntervalMs ?? (typeof studioJson.pollIntervalMs === 'number' ? studioJson.pollIntervalMs : 1500),
    staleActiveWindowMs: overrides.staleActiveWindowMs ?? (typeof studioJson.staleActiveWindowMs === 'number' ? studioJson.staleActiveWindowMs : 20000),
    historyLimit: overrides.historyLimit ?? (typeof studioJson.historyLimit === 'number' ? studioJson.historyLimit : 400),
    uiDefaults: {
      language: uiDefaultsRaw.language === 'en' ? 'en' : 'zh',
      avatarStyle: uiDefaultsRaw.avatarStyle ?? 'crosspet',
      backdropStyle: uiDefaultsRaw.backdropStyle,
      sceneMode: uiDefaultsRaw.sceneMode,
      officeTheme: uiDefaultsRaw.officeTheme ?? 'warm_oak',
      dayNightMode: uiDefaultsRaw.dayNightMode ?? 'auto',
      weather: uiDefaultsRaw.weather ?? 'clear',
      festivalMode: uiDefaultsRaw.festivalMode ?? 'auto',
      lowPerformanceMode: uiDefaultsRaw.lowPerformanceMode ?? false,
      reducedMotion: uiDefaultsRaw.reducedMotion ?? false,
      muted: uiDefaultsRaw.muted ?? true,
      showDecorProps: uiDefaultsRaw.showDecorProps ?? true,
      showPet: uiDefaultsRaw.showPet ?? true,
      loungeStickerDir: uiDefaultsRaw.loungeStickerDir,
    },
    modelRouting: {
      ...DEFAULT_MODEL_ROUTING_POLICY,
      ...(routingJson ?? {}),
      tiers: {
        ...DEFAULT_MODEL_ROUTING_POLICY.tiers,
        ...(routingJson?.tiers ?? {}),
      },
      escalationPolicy: {
        ...DEFAULT_MODEL_ROUTING_POLICY.escalationPolicy,
        ...(routingJson?.escalationPolicy ?? {}),
      },
    },
    webDistDir: overrides.webDistDir ?? resolveDefaultWebDistDir(rootDir),
  };

  return cfg;
}
