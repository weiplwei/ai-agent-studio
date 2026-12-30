import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const spritesDir = path.join(rootDir, 'packages', 'web', 'public', 'sprites', 'crosspet');
const outputFile = path.join(rootDir, 'packages', 'web', 'src', 'studio', 'crosspet-lore.generated.ts');

const PLAYABLE_IDS = [
  'gemini',
  'gemini-antigravity',
  'gemini-magician',
  'gemini-navigator',
  'gemini-winter',
  'claude',
  'claude-saint',
  'claude-antlers',
  'deepseek',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'deepseek-gift',
  'gpt',
  'gpt-astra',
  'gpt-onesie',
  'gpt-miracle',
  'kimi',
  'kimi-street',
  'grok',
  'glm',
  'doubao',
  'qwen',
  'qwen-office',
  'minimax',
  'hunyuan',
];

const KEPT_LINE_KEYS = [
  'idle',
  'listening',
  'thinking',
  'reading',
  'writing',
  'running',
  'searching',
  'delegating',
  'happy',
  'proud',
  'oops',
  'surprised',
  'pat',
  'sleeping',
  'tired',
  'hum',
  'stretch',
  'yawn',
  'drink',
  'asking',
  'bye',
  'annoyed',
  'puffed',
  'redhot',
  'sulk',
  'dizzy',
  'coaxed',
  'forgiven',
  'sorry',
  'float',
  'clawd',
  'eat',
  'slack',
  'swim',
  'conduct',
  'factcheck',
  'sass',
  'masked',
  'soldout',
  'starspin',
  'gift',
  'filming',
  'penguin_scarf',
];

function normalizeLines(rawLines) {
  const out = {};
  if (!rawLines || typeof rawLines !== 'object') return out;
  for (const key of KEPT_LINE_KEYS) {
    const val = rawLines[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = [val.trim()];
    } else if (Array.isArray(val)) {
      const cleaned = val
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim());
      if (cleaned.length > 0) {
        out[key] = cleaned;
      }
    }
  }
  return out;
}

function normalizeIdleActions(rawActions) {
  if (!Array.isArray(rawActions)) return [];
  return rawActions
    .map((a) => (typeof a === 'string' ? a : a && typeof a === 'object' ? a.name : ''))
    .filter((s) => typeof s === 'string' && s.trim().length > 0);
}

const characterData = {};
for (const id of PLAYABLE_IDS) {
  const jsonPath = path.join(spritesDir, id, 'character.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Missing character.json for ${id}: ${jsonPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const entry = {};
  if (typeof parsed.name === 'string' && parsed.name.trim()) entry.name = parsed.name.trim();
  if (typeof parsed.skinOf === 'string' && parsed.skinOf.trim()) entry.skinOf = parsed.skinOf.trim();
  if (typeof parsed.skinName === 'string' && parsed.skinName.trim()) entry.skinName = parsed.skinName.trim();
  if (typeof parsed.accent === 'string' && parsed.accent.trim()) entry.accent = parsed.accent.trim();
  if (typeof parsed.greeting === 'string' && parsed.greeting.trim()) entry.greeting = parsed.greeting.trim();
  const idleActions = normalizeIdleActions(parsed.idleActions);
  if (idleActions.length > 0) entry.idleActions = idleActions;
  const lines = normalizeLines(parsed.lines);
  if (Object.keys(lines).length > 0) entry.lines = lines;
  characterData[id] = entry;
}

// Parse upstream pair-chat.js & optional en-lines.js via CLI flags
let pairChatPath = null;
let enLinesPath = null;
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--pair-chat' && process.argv[i + 1]) {
    pairChatPath = path.resolve(process.argv[i + 1]);
    i += 1;
  } else if (process.argv[i] === '--en-lines' && process.argv[i + 1]) {
    enLinesPath = path.resolve(process.argv[i + 1]);
    i += 1;
  }
}

if (!pairChatPath || !fs.existsSync(pairChatPath)) {
  throw new Error('Please pass --pair-chat <path-to-upstream-pair-chat.js>');
}

const pairChatSrc = fs.readFileSync(pairChatPath, 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(pairChatSrc, sandbox);
const pc = sandbox.window.PairChat || sandbox.PairChat;
if (!pc || !pc.LINES) {
  throw new Error('Failed to load PairChat exports from ' + pairChatPath);
}

// Normalize pair-chat turns to compact [speakerId, text] or [speakerId, text, explicitPose] tuples
function cleanDialog(dlg) {
  return dlg.map((turn) => {
    const who = String(turn[0]);
    const text = String(turn[1]);
    const explicitPose = typeof turn[2] === 'string' && turn[2].trim() ? turn[2].trim() : null;
    return explicitPose ? [who, text, explicitPose] : [who, text];
  });
}

const pairLines = {};
for (const [key, tiers] of Object.entries(pc.LINES)) {
  pairLines[key] = tiers.map((tier) => tier.map(cleanDialog));
}

const skinPairs = {};
for (const [skinId, targets] of Object.entries(pc.SKIN_PAIRS || {})) {
  skinPairs[skinId] = {};
  for (const [otherId, tiers] of Object.entries(targets)) {
    skinPairs[skinId][otherId] = tiers.map((tier) => tier.map(cleanDialog));
  }
}

const combos = {};
for (const [comboKey, tiers] of Object.entries(pc.COMBOS || {})) {
  combos[comboKey] = tiers.map((tier) => tier.map(cleanDialog));
}

const outfits = {};
for (const [k, v] of Object.entries(pc.OUTFITS || {})) {
  outfits[k] = Array.isArray(v) ? v.map(String) : [String(v)];
}
const praise = {};
for (const [k, v] of Object.entries(pc.PRAISE || {})) {
  praise[k] = Array.isArray(v) ? v.map(String) : [String(v)];
}

// Collect only the Chinese strings actually referenced in Studio so the EN map stays lean
const usedZhStrings = new Set();
for (const entry of Object.values(characterData)) {
  if (entry.greeting) usedZhStrings.add(entry.greeting);
  if (entry.lines) {
    for (const arr of Object.values(entry.lines)) {
      for (const s of arr) usedZhStrings.add(s);
    }
  }
}
const addTiersStrings = (tiers) => {
  for (const tier of tiers || []) {
    for (const dlg of tier || []) {
      for (const turn of dlg || []) {
        if (typeof turn[1] === 'string') usedZhStrings.add(turn[1]);
      }
    }
  }
};
for (const tiers of Object.values(pairLines)) addTiersStrings(tiers);
for (const targets of Object.values(skinPairs)) {
  for (const tiers of Object.values(targets)) addTiersStrings(tiers);
}
for (const tiers of Object.values(combos)) addTiersStrings(tiers);
for (const arr of Object.values(outfits)) arr.forEach((s) => usedZhStrings.add(s));
for (const arr of Object.values(praise)) arr.forEach((s) => usedZhStrings.add(s));

const enLinesMap = {};
if (enLinesPath && fs.existsSync(enLinesPath)) {
  const enSrc = fs.readFileSync(enLinesPath, 'utf8');
  const enSandbox = { globalThis: {} };
  vm.runInNewContext(enSrc, enSandbox);
  const rawEn = enSandbox.globalThis.EN_LINES || enSandbox.EN_LINES || {};
  for (const zh of usedZhStrings) {
    if (typeof rawEn[zh] === 'string' && rawEn[zh].trim()) {
      enLinesMap[zh] = rawEn[zh].trim();
    }
  }
}

const banner = `/* eslint-disable */
// AUTO-GENERATED by scripts/sync-crosspet-lore.mjs from upstream lokicorvus/crosspet
// Character dialogues & personas: CC BY-NC-SA 4.0 | pair-chat & en-lines data: MIT (see THIRD_PARTY_NOTICES.md)

export interface RawCrossPetCharacterLore {
  name?: string;
  skinOf?: string;
  skinName?: string;
  accent?: string;
  greeting?: string;
  idleActions?: string[];
  lines?: Record<string, string[]>;
}

export type PairChatTurn = [speaker: string, text: string] | [speaker: string, text: string, pose: string];
export type PairChatDialog = PairChatTurn[];
export type PairChatTiers = PairChatDialog[][];

export const CROSSPET_CHARACTER_LORE: Record<string, RawCrossPetCharacterLore> = ${JSON.stringify(characterData, null, 2)};

export const CROSSPET_PAIR_CHAT_DATA: {
  lines: Record<string, PairChatTiers>;
  skinPairs: Record<string, Record<string, PairChatTiers>>;
  combos: Record<string, PairChatTiers>;
  outfits: Record<string, string[]>;
  praise: Record<string, string[]>;
} = ${JSON.stringify({ lines: pairLines, skinPairs, combos, outfits, praise })};

export const CROSSPET_EN_LINES: Record<string, string> = ${JSON.stringify(enLinesMap)};
`;

fs.writeFileSync(outputFile, banner, 'utf8');
const kb = (Buffer.byteLength(banner, 'utf8') / 1024).toFixed(1);
console.log(
  `[sync-crosspet-lore] Generated ${path.relative(rootDir, outputFile)} (${kb} KB): ` +
    `${Object.keys(characterData).length} characters/skins, ${Object.keys(pairLines).length} base pairs, ` +
    `${Object.keys(skinPairs).length} skin pairs, ${Object.keys(combos).length} combos, ` +
    `${Object.keys(enLinesMap).length}/${usedZhStrings.size} EN lines matched.`,
);
