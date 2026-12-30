import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface LoungeStickerFile {
  name: string;
  ext: string;
  size: number;
  isAnimated: boolean;
}

export interface LoungeStickerMatch {
  name: string;
  ext: string;
  mimeType: string;
  size: number;
  isAnimated: boolean;
  fullPath: string;
}

const ALLOWED_STICKER_MIME: Record<string, string> = {
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const MAX_STICKER_BYTES = 10 * 1024 * 1024;

const CHARACTER_ALIASES: Record<string, string[]> = {
  claude: ['claude', '克劳德'],
  deepseek: ['deepseek', '大肥鱼', '肥鱼', '鲸鱼'],
  gpt: ['gpt', 'chatgpt'],
  gemini: ['gemini', '双子'],
  glm: ['glm', '智谱'],
  grok: ['grok'],
  qwen: ['qwen', '千问', '通义'],
  kimi: ['kimi'],
  doubao: ['doubao', '豆包'],
  minimax: ['minimax'],
  hunyuan: ['hunyuan', '混元', '腾讯'],
};

function getAliasesForCharacter(charId?: string): string[] {
  if (!charId) return [];
  const lower = charId.toLowerCase().trim();
  const base = lower.split('-')[0] || lower;
  const aliases = new Set<string>([lower, base]);
  for (const [key, list] of Object.entries(CHARACTER_ALIASES)) {
    if (base === key || lower.startsWith(`${key}-`)) {
      for (const a of list) aliases.add(a);
    }
  }
  return Array.from(aliases);
}

function matchesAnyAlias(haystackLower: string, aliases: string[]): boolean {
  return aliases.some((a) => haystackLower.includes(a));
}

export function resolveLoungeStickerDir(
  configuredDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const custom = configuredDir?.trim() || env.STUDIO_STICKER_DIR?.trim();
  if (custom) {
    return path.resolve(custom);
  }
  return path.join(os.homedir(), 'Pictures', 'AI Agent');
}

export function listLoungeStickers(
  configuredDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): { dir: string; exists: boolean; files: LoungeStickerFile[] } {
  const dir = resolveLoungeStickerDir(configuredDir, env);
  if (!fs.existsSync(dir)) {
    return { dir, exists: false, files: [] };
  }
  let stat: fs.Stats;
  try {
    stat = fs.statSync(dir);
  } catch {
    return { dir, exists: false, files: [] };
  }
  if (!stat.isDirectory()) {
    return { dir, exists: false, files: [] };
  }

  const files: LoungeStickerFile[] = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_STICKER_MIME[ext]) continue;
      const fullPath = path.join(dir, entry.name);
      try {
        const fStat = fs.statSync(fullPath);
        if (!fStat.isFile() || fStat.size <= 0 || fStat.size > MAX_STICKER_BYTES) continue;
        files.push({
          name: entry.name,
          ext,
          size: fStat.size,
          isAnimated: ext === '.gif' || ext === '.webp',
        });
      } catch {
        // Skip unreadable entry
      }
    }
  } catch {
    return { dir, exists: false, files: [] };
  }

  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return { dir, exists: true, files };
}

export function resolveSafeLoungeStickerPath(
  fileName: string,
  configuredDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): { fullPath: string; mimeType: string; name: string; size: number } | null {
  const trimmed = String(fileName ?? '').trim();
  if (
    !trimmed ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('\0')
  ) {
    return null;
  }

  const ext = path.extname(trimmed).toLowerCase();
  const mimeType = ALLOWED_STICKER_MIME[ext];
  if (!mimeType) return null;

  const dir = resolveLoungeStickerDir(configuredDir, env);
  if (!fs.existsSync(dir)) return null;

  const candidate = path.join(dir, trimmed);
  if (!fs.existsSync(candidate)) return null;

  try {
    const rootReal = fs.realpathSync(dir);
    const fileReal = fs.realpathSync(candidate);
    if (!fileReal.startsWith(rootReal.endsWith(path.sep) ? rootReal : `${rootReal}${path.sep}`)) {
      return null;
    }
    const stat = fs.statSync(fileReal);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_STICKER_BYTES) {
      return null;
    }
    return { fullPath: fileReal, mimeType, name: trimmed, size: stat.size };
  } catch {
    return null;
  }
}

export function matchLoungeSticker(
  query: { action: string; target?: string; supervisor?: string; slackingKind?: string },
  configuredDir?: string,
  env: NodeJS.ProcessEnv = process.env,
  preloadedListing?: { dir: string; exists: boolean; files: LoungeStickerFile[] },
): LoungeStickerMatch | null {
  const listing = preloadedListing ?? listLoungeStickers(configuredDir, env);
  if (!listing.exists || listing.files.length === 0) return null;

  const action = String(query.action || '').toLowerCase().trim();
  const targetAliases = getAliasesForCharacter(query.target);
  const supervisorAliases = getAliasesForCharacter(query.supervisor);
  const slackingKind = String(query.slackingKind || '').toLowerCase().trim();

  if (action === 'coax') {
    let bestCoax: { file: LoungeStickerFile; score: number } | null = null;
    for (const file of listing.files) {
      const lower = file.name.toLowerCase();
      if (!lower.includes('摸头') && !lower.includes('coax') && !lower.includes('哄')) continue;
      if (targetAliases.length > 0 && !matchesAnyAlias(lower, targetAliases)) continue;
      const score = 100 + (file.isAnimated ? 10 : 0);
      if (!bestCoax || score > bestCoax.score) bestCoax = { file, score };
    }
    if (!bestCoax) return null;
    const resolved = resolveSafeLoungeStickerPath(bestCoax.file.name, configuredDir, env);
    if (!resolved) return null;
    return {
      name: resolved.name,
      ext: bestCoax.file.ext,
      mimeType: resolved.mimeType,
      size: resolved.size,
      isAnimated: bestCoax.file.isAnimated,
      fullPath: resolved.fullPath,
    };
  }

  let best: { file: LoungeStickerFile; score: number } | null = null;

  for (const file of listing.files) {
    const lower = file.name.toLowerCase();
    let score = 0;

    if (action === 'bonk') {
      if (!lower.includes('敲打') && !lower.includes('敲') && !lower.includes('bonk')) continue;
      if (targetAliases.length > 0 && !matchesAnyAlias(lower, targetAliases)) continue;
      score = 100 + (file.isAnimated ? 10 : 0);
    } else if (action === 'whip') {
      const whipTokens = ['鞭策', '鞭', 'whip'];
      if (!whipTokens.some((t) => lower.includes(t))) continue;
      if (lower.includes('鞭策')) {
        const [left = '', right = ''] = lower.split('鞭策');
        const leftSup = supervisorAliases.length === 0 || matchesAnyAlias(left, supervisorAliases);
        const rightTarget = targetAliases.length === 0 || matchesAnyAlias(right, targetAliases);
        if (!leftSup || !rightTarget) continue;
        score = 140 + (file.isAnimated ? 10 : 0);
      } else {
        const supOk = supervisorAliases.length === 0 || matchesAnyAlias(lower, supervisorAliases);
        const targetOk = targetAliases.length === 0 || matchesAnyAlias(lower, targetAliases);
        if (!supOk || !targetOk) continue;
        score = 100 + (file.isAnimated ? 10 : 0);
      }
    } else if (action === 'noodle_dance') {
      const isDance =
        lower.includes('跳舞') ||
        lower.includes('泡面') ||
        lower.includes('dance') ||
        lower.includes('6cabd19e') ||
        lower.includes('ce56ecb8');
      if (!isDance) continue;
      const matchedTarget =
        targetAliases.length === 0 ||
        (targetAliases.includes('claude') && lower.includes('6cabd19e')) ||
        (targetAliases.includes('deepseek') && lower.includes('ce56ecb8')) ||
        matchesAnyAlias(lower, targetAliases);
      if (!matchedTarget) continue;
      score = 100 + (file.isAnimated ? 30 : 0);
    } else if (action === 'rally') {
      if (
        !lower.includes('喇叭') &&
        !lower.includes('点名') &&
        !lower.includes('megaphone') &&
        !lower.includes('rally')
      ) {
        continue;
      }
      score = 50 + (file.isAnimated ? 10 : 0);
      if (targetAliases.length > 0 && matchesAnyAlias(lower, targetAliases)) score += 20;
    } else if (action === 'catch') {
      if (targetAliases.length > 0 && !matchesAnyAlias(lower, targetAliases)) continue;
      if (slackingKind === 'nap') {
        if (lower.includes('睡觉') || lower.includes('sleep')) score = 180;
        else if (lower.includes('气鼓鼓') || lower.includes('生气')) score = 120;
      } else if (slackingKind === 'noodle_dance') {
        if (
          lower.includes('跳舞') ||
          lower.includes('泡面') ||
          lower.includes('6cabd19e') ||
          lower.includes('ce56ecb8')
        ) {
          score = 160 + (file.isAnimated ? 20 : 0);
        } else if (lower.includes('气鼓鼓')) {
          score = 120;
        }
      } else {
        if (lower.includes('气鼓鼓') || lower.includes('生气')) score = 170;
        else if (lower.includes('睡觉') || lower.includes('sleep')) score = 140;
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { file, score };
    }
  }

  if (!best) return null;
  const resolved = resolveSafeLoungeStickerPath(best.file.name, configuredDir, env);
  if (!resolved) return null;
  return {
    name: resolved.name,
    ext: best.file.ext,
    mimeType: resolved.mimeType,
    size: resolved.size,
    isAnimated: best.file.isAnimated,
    fullPath: resolved.fullPath,
  };
}
