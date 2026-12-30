import React, { createContext, useContext } from 'react';
import {
  DEPARTMENTS,
  ENTERTAINMENT_DISCLAIMER,
  WORK_STATE_LABELS,
  type AgentWorkState,
  type CrossPetCharacterId,
  type DepartmentId,
  type StudioLanguage,
} from '@studio/shared';
import type { SouvenirId } from './souvenirs.js';

export type { StudioLanguage };

const LANG_STORAGE_KEY = 'ai-agent-studio:language:v1';

let currentLang: StudioLanguage = (() => {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore opaque-origin localStorage errors
  }
  return 'zh';
})();

export function getStudioLang(): StudioLanguage {
  return currentLang;
}

export function setStudioLang(lang: StudioLanguage): void {
  currentLang = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }
}

export function tx(zh: string, en: string, lang: StudioLanguage = currentLang): string {
  return lang === 'en' ? en : zh;
}

interface StudioLangContextValue {
  lang: StudioLanguage;
  isEn: boolean;
  t: (zh: string, en: string) => string;
}

const StudioLangContext = createContext<StudioLangContextValue>({
  lang: 'zh',
  isEn: false,
  t: (zh) => zh,
});

export const StudioLangProvider: React.FC<{
  lang: StudioLanguage;
  children: React.ReactNode;
}> = ({ lang, children }) => {
  const value: StudioLangContextValue = {
    lang,
    isEn: lang === 'en',
    t: (zh: string, en: string) => (lang === 'en' ? en : zh),
  };
  return React.createElement(StudioLangContext.Provider, { value }, children);
};

export function useStudioLang(): StudioLangContextValue {
  return useContext(StudioLangContext);
}

export const WORK_STATE_LABELS_EN: Record<AgentWorkState, string> = {
  idle: 'Idle',
  assigned: 'Assigned',
  planning: 'Planning',
  reading: 'Reading Code',
  coding: 'Coding',
  researching: 'Researching',
  running_command: 'Running Cmd',
  testing: 'Testing',
  waiting: 'Waiting',
  awaiting_approval: 'Needs Approval',
  error: 'Error',
  submitting: 'Submitting',
  completed: 'Completed',
  offline: 'Offline',
  processing: 'Processing',
  unknown: 'Unknown',
};

export function getWorkStateLabel(
  state: AgentWorkState,
  lang: StudioLanguage = currentLang,
): string {
  return lang === 'en' ? WORK_STATE_LABELS_EN[state] : WORK_STATE_LABELS[state];
}

export function getDepartmentLabel(
  deptId: DepartmentId,
  lang: StudioLanguage = currentLang,
): string {
  const meta = DEPARTMENTS[deptId];
  if (!meta) return deptId;
  return lang === 'en' ? meta.englishName : meta.name;
}

export function getEntertainmentDisclaimer(lang: StudioLanguage = currentLang): string {
  if (lang === 'en') {
    return 'Entertainment-only local RPG stats & badges computed from real completions (zero extra model tokens).';
  }
  return ENTERTAINMENT_DISCLAIMER;
}

const DOLLHOUSE_ROOM_LABELS_EN: Record<string, string> = {
  'dh-arch': 'Architecture',
  'dh-hq': 'Command HQ',
  'dh-research': 'Research',
  'dh-design': 'Design Studio',
  'dh-eng': 'Engineering',
  'dh-docs': 'Docs & Lore',
  'dh-qa': 'QA & Review',
  'dh-lounge': 'Café Lounge',
  'dh-devops': 'DevOps',
  'dh-garden': 'Lawn Garden',
};

export function getDollhouseRoomLabel(
  roomId: string,
  zhFallback: string,
  lang: StudioLanguage = currentLang,
): string {
  if (lang !== 'en') return zhFallback;
  return DOLLHOUSE_ROOM_LABELS_EN[roomId] ?? zhFallback;
}

const CLUB_ROOM_LABELS_EN: Record<string, { label: string; subtitle: string }> = {
  'b1-esports': { label: '🎮 Esports Arena', subtitle: '5V5 Clash' },
  'b1-pingpong': { label: '🏓 Ping-Pong Room', subtitle: 'Spin Smash Rally' },
  'b1-billiards': { label: '🎱 Starlight Billiards', subtitle: '9-Ball Lounge' },
  'b1-gym': { label: '🏋️ Fitness Gym', subtitle: 'Cardio & Dumbbell' },
};

export function getClubRoomLabel(
  roomId: string,
  zhLabel: string,
  lang: StudioLanguage = currentLang,
): string {
  if (lang !== 'en') return zhLabel;
  return CLUB_ROOM_LABELS_EN[roomId]?.label ?? zhLabel;
}

const EXTRA_FLOOR_BADGE_EN: Record<string, string> = {
  '🔭 看星星': '🔭 Stargazing',
  '🧺 野餐茶会': '🧺 Tea Picnic',
  '🍰 甜品下午茶': '🍰 Tea & Cake',
  '🌿 荡秋千': '🌿 Swinging',
  '🌸 数云朵': '🌸 Cloud Watching',
  '🍃 吹微风': '🍃 Cool Breeze',
  '🪴 照看花草': '🪴 Gardening',
  '💧 喷泉许愿': '💧 Fountain Wish',
  '☁️ 屋顶派对': '☁️ Roof Party',
  '✨ 晒太阳': '✨ Sunbathing',
  '📖 天台听风读书': '📖 Roof Reading',
  '💤 星梦好眠': '💤 Sweet Dreams',
  '💤 呼呼大睡': '💤 Fast Asleep',
  '💤 赖床五分钟': '💤 5 More Mins',
  '💤 香甜午睡': '💤 Cozy Nap',
  '💤 梦游星海': '💤 Starlight Nap',
  '👗 对镜试衣': '👗 Trying Outfits',
  '☕ 热可可夜话': '☕ Hot Cocoa',
  '🧸 睡衣派对': '🧸 Pajama Party',
  '🏆 欣赏纪念柜': '🏆 Souvenir Shelf',
  '🎀 挑蝴蝶结': '🎀 Picking Ribbons',
  '📖 睡前闲读': '📖 Bedtime Book',
};

export function getExtraFloorBadgeLabel(
  zhBadge: string,
  lang: StudioLanguage = currentLang,
): string {
  if (lang !== 'en') return zhBadge;
  return EXTRA_FLOOR_BADGE_EN[zhBadge] ?? zhBadge;
}

const SOUVENIR_EN: Record<SouvenirId, { title: string; hint: string }> = {
  pet: { title: 'Head-Pat Pro', hint: 'Pet any studio dog, cat, or penguin' },
  pet_carrier: { title: 'Pet Carrier', hint: 'Drag a studio pet to another room or floor' },
  pet_feeder: { title: 'Treat Master', hint: 'Feed a studio pet their favorite snack' },
  move: { title: 'Sky Mover', hint: 'Drag and drop an idle staff member to a new spot' },
  dance: { title: 'Noodle Dancer', hint: 'Start a break-lounge noodle cup dance' },
  bonk: { title: 'Gentle Bonk', hint: 'Give a slacking employee a friendly bonk' },
  whip: { title: 'Star Supervisor', hint: 'Dispatch a supervisor to keep a slacker on track' },
  coax: { title: 'Cozy Boss', hint: 'Pat and comfort an idle or sleeping employee' },
  party: { title: 'Club Party Host', hint: 'Gather the idle crew at the B1 Recreation Club' },
  cheer: { title: 'MVP Cheerleader', hint: 'Cheer for a player in the B1 Club (+2 pts)' },
  nap: { title: '5 More Minutes', hint: 'Approve a snooze in the B2 Starlight Dorm' },
  rally: { title: 'Megaphone Captain', hint: 'Sound the megaphone roll call in the lounge' },
};

export function getSouvenirLabel(
  id: SouvenirId,
  zhTitle: string,
  zhHint: string,
  lang: StudioLanguage = currentLang,
): { title: string; hint: string } {
  if (lang !== 'en') return { title: zhTitle, hint: zhHint };
  return SOUVENIR_EN[id] ?? { title: zhTitle, hint: zhHint };
}

const OUTFIT_EN: Record<CrossPetCharacterId, { shortLabel: string; fullLabel: string }> = {
  gemini: { shortLabel: 'Classic', fullLabel: 'Gemini · Classic (Star Cat-Ear)' },
  'gemini-antigravity': { shortLabel: 'Antigravity', fullLabel: 'Gemini · Antigravity (Carbon)' },
  'gemini-magician': { shortLabel: 'Magician', fullLabel: 'Gemini · Stage Magician' },
  'gemini-navigator': { shortLabel: 'Navigator', fullLabel: 'Gemini · Holiday Navigator' },
  'gemini-winter': { shortLabel: 'Winter Cloak', fullLabel: 'Gemini · Festive Winter (Community)' },
  claude: { shortLabel: 'Classic', fullLabel: 'Claude · Classic (Scholar)' },
  'claude-saint': { shortLabel: 'Saint', fullLabel: 'Claude · Saint Vestment' },
  'claude-antlers': { shortLabel: 'Antlers', fullLabel: 'Claude · Cozy Antlers' },
  deepseek: { shortLabel: 'Classic', fullLabel: 'DeepSeek · Classic (Whale Maid)' },
  'deepseek-hoodie': { shortLabel: 'Hoodie', fullLabel: 'DeepSeek · Casual Hoodie' },
  'deepseek-knit': { shortLabel: 'Knit', fullLabel: 'DeepSeek · Cozy Sweater' },
  'deepseek-pajamas': { shortLabel: 'Pajamas', fullLabel: 'DeepSeek · Soft Pajamas' },
  'deepseek-winter': { shortLabel: 'Winter', fullLabel: 'DeepSeek · Winter Coat' },
  'deepseek-gift': { shortLabel: 'Gift Whale', fullLabel: 'DeepSeek · Gift-Giver' },
  gpt: { shortLabel: 'Classic', fullLabel: 'GPT · Classic (White Dragon)' },
  'gpt-astra': { shortLabel: 'Astra', fullLabel: 'GPT · Starlight Gown' },
  'gpt-onesie': { shortLabel: 'Onesie', fullLabel: 'GPT · Dragon Onesie' },
  'gpt-miracle': { shortLabel: 'Miracle', fullLabel: 'GPT · Holiday Miracle' },
  kimi: { shortLabel: 'Classic', fullLabel: 'Kimi · Classic (Moon Violinist)' },
  'kimi-street': { shortLabel: 'Streetwear', fullLabel: 'Kimi · Cool Hoodie' },
  grok: { shortLabel: 'Classic', fullLabel: 'Grok · Classic (Gothic Imp)' },
  glm: { shortLabel: 'Classic', fullLabel: 'GLM · Classic (Black Fox Maid)' },
  doubao: { shortLabel: 'Classic', fullLabel: 'Doubao · Classic (Plush Hood Helper)' },
  qwen: { shortLabel: 'Classic', fullLabel: 'Qwen · Classic (Graceful Heiress)' },
  'qwen-office': { shortLabel: 'Office Suit', fullLabel: 'Qwen · Office Suit' },
  minimax: { shortLabel: 'Classic', fullLabel: 'MiniMax · Classic (Studio Director)' },
  hunyuan: { shortLabel: 'Classic', fullLabel: 'Hunyuan · Classic (Scholarly Lady)' },
};

export function getCrossPetOutfitLabels(
  id: CrossPetCharacterId,
  zhShort: string,
  zhFull: string,
  lang: StudioLanguage = currentLang,
): { shortLabel: string; fullLabel: string } {
  if (lang !== 'en') return { shortLabel: zhShort, fullLabel: zhFull };
  return OUTFIT_EN[id] ?? { shortLabel: zhShort, fullLabel: zhFull };
}
