import type { AchievementRecord, AgentInstance, RosterEmployee } from './types.js';

export const ENTERTAINMENT_DISCLAIMER =
  '趣味养成指标仅根据真实完成记录本地计算，不代表底层大模型真实能力变化。';

export function calculateLevelFromXp(xp: number): number {
  if (xp <= 0) return 1;
  return Math.max(1, Math.floor(Math.sqrt(xp / 40)) + 1);
}

export function xpForNextLevel(level: number): number {
  return level * level * 40;
}

export function computeAchievements(
  roster: RosterEmployee[],
  agents: AgentInstance[],
  projectCount: number,
): AchievementRecord[] {
  const totalCompleted = roster.reduce((sum, emp) => sum + emp.completedTasksCount, 0);
  const subagentCount = agents.filter((a) => a.parentId !== null && !a.isDemo).length;
  const maxEmployeeLevel = roster.reduce((m, r) => Math.max(m, r.level), 1);
  const activeModels = new Set(
    agents.filter((a) => !a.isDemo && a.modelRaw).map((a) => a.modelDisplay),
  ).size;

  return [
    {
      id: 'ach-first-spark',
      title: '工作室开张大吉',
      description: '至少记录 1 次真实任务或会话完成',
      unlocked: totalCompleted >= 1,
      progress: Math.min(1, totalCompleted),
      target: 1,
      icon: '🏡',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-team-collab',
      title: '多智能体协同作战',
      description: '观察到至少 2 个真实 Subagent 协同执行',
      unlocked: subagentCount >= 2,
      progress: Math.min(2, subagentCount),
      target: 2,
      icon: '🤝',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-ten-deliveries',
      title: '高产交付团队',
      description: '累计真实完成 10 项工作记录',
      unlocked: totalCompleted >= 10,
      progress: Math.min(10, totalCompleted),
      target: 10,
      icon: '📦',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-multi-project',
      title: '多项目大老板',
      description: '同时管理至少 3 个真实开发项目',
      unlocked: projectCount >= 3,
      progress: Math.min(3, projectCount),
      target: 3,
      icon: '🗂️',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-multi-model',
      title: '多模型调度官',
      description: '记录到 2 种以上不同 AI 模型协同工作',
      unlocked: activeModels >= 2,
      progress: Math.min(2, activeModels),
      target: 2,
      icon: '🎛️',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
    {
      id: 'ach-veteran',
      title: '资深员工养成',
      description: '任意员工趣味等级达到 Lv.5',
      unlocked: maxEmployeeLevel >= 5,
      progress: Math.min(5, maxEmployeeLevel),
      target: 5,
      icon: '⭐',
      disclaimer: ENTERTAINMENT_DISCLAIMER,
    },
  ];
}
