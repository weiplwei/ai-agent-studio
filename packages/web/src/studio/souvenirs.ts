export type SouvenirId =
  | 'pet'
  | 'pet_carrier'
  | 'pet_feeder'
  | 'move'
  | 'dance'
  | 'bonk'
  | 'whip'
  | 'coax'
  | 'party'
  | 'cheer'
  | 'nap'
  | 'rally';

export interface SouvenirDef {
  id: SouvenirId;
  icon: string;
  title: string;
  hint: string;
}

export const SOUVENIR_DEFS: SouvenirDef[] = [
  { id: 'pet', icon: '🐾', title: '毛茸茸的朋友', hint: '摸摸在浮岛巡逻的任意一只萌宠' },
  { id: 'move', icon: '🪽', title: '空中飞人', hint: '拎起闲置员工并拖到另一个房间或楼层' },
  { id: 'dance', icon: '🎵', title: '舞池之星', hint: '在休息区触发一次「泡面舞」互动' },
  { id: 'bonk', icon: '🪵', title: '老板敲黑板', hint: '轻敲摸鱼中的员工提醒回神' },
  { id: 'whip', icon: '👑', title: '亲自督促', hint: '派上级去督促摸鱼员工归位' },
  { id: 'coax', icon: '💗', title: '温柔鼓励', hint: '摸摸头安抚一下休息中的员工' },
  { id: 'party', icon: '☀️', title: '屋顶派对', hint: '在星愿天台花园召集空闲员工聚会' },
  { id: 'cheer', icon: '📣', title: '最佳应援', hint: '在 B1 潮玩会所为比赛加油必杀' },
  { id: 'nap', icon: '💤', title: '星梦午休', hint: '在 B2 星梦宿舍召集大家集体午休' },
  { id: 'rally', icon: '📢', title: '点名时间', hint: '用大喇叭一键抓摸鱼点名归位' },
  { id: 'pet_carrier', icon: '🧺', title: '萌宠搬运工', hint: '拎起任意萌宠放到新房间、楼层或员工身边' },
  { id: 'pet_feeder', icon: '🦴', title: '金牌铲屎官', hint: '给工作室的小动物投喂一次专属零食' },
];

export const SOUVENIR_STORAGE_KEY = 'antigravity-studio.starhouse.souvenirs.v1';

const VALID_IDS = new Set<string>(SOUVENIR_DEFS.map((s) => s.id));

export function loadSouvenirs(isDemo: boolean): SouvenirId[] {
  if (isDemo) return [];
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = JSON.parse(window.localStorage.getItem(SOUVENIR_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return SOUVENIR_DEFS.map((s) => s.id).filter((id) => raw.includes(id) && VALID_IDS.has(id));
  } catch {
    return [];
  }
}

export function earnSouvenir(
  current: SouvenirId[],
  id: SouvenirId,
  isDemo: boolean,
): { next: SouvenirId[]; added: boolean; def: SouvenirDef } {
  const def = SOUVENIR_DEFS.find((s) => s.id === id)!;
  if (current.includes(id)) {
    return { next: current, added: false, def };
  }
  const next = [...current, id];
  if (!isDemo) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SOUVENIR_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage quota or opaque-origin sandbox restrictions
    }
  }
  return { next, added: true, def };
}
