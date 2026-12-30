import React, { useEffect, useState } from 'react';
import {
  DEPARTMENTS,
  xpForNextLevel,
  type AgentInstance,
  type AvatarAppearance,
  type CrossPetCharacterId,
  type DepartmentId,
  type RosterEmployee,
  type StudioSnapshot,
} from '@studio/shared';
import {
  CROSSPET_CATALOG,
  getOutfitsForCrossPet,
} from '../studio/crosspet-sprites.js';
import { getCrossPetPersona } from '../studio/crosspet-lore.js';
import {
  getCrossPetOutfitLabels,
  getDepartmentLabel,
  getEntertainmentDisclaimer,
  getWorkStateLabel,
  useStudioLang,
} from '../studio/i18n.js';
import type { SelectedEntity } from '../studio/StudioCanvas.js';
import type { LoungeActionKind, LoungeAnticStats } from '../studio/lounge-antics.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { CrossPetImg } from './CrossPetImg.js';

interface EmployeeDrawerProps {
  selected: SelectedEntity;
  snapshot: StudioSnapshot;
  loungeStats?: LoungeAnticStats;
  onClose: () => void;
  onSelectAgent: (agentId: string) => void;
  onCustomizeRoster: (
    id: string,
    patch: Partial<Pick<RosterEmployee, 'name' | 'department' | 'personalityTag' | 'appearance'>>,
  ) => Promise<boolean>;
  onLoungeAction?: (kind: LoungeActionKind, rosterId: string) => void;
  onToast?: (msg: string) => void;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export const EmployeeDrawer: React.FC<EmployeeDrawerProps> = ({
  selected,
  snapshot,
  loungeStats,
  onClose,
  onSelectAgent,
  onCustomizeRoster,
  onLoungeAction,
  onToast,
}) => {
  const { lang, isEn, t } = useStudioLang();
  const roster = selected.rosterId ? snapshot.roster.find((r) => r.id === selected.rosterId) : undefined;
  const agent: AgentInstance | undefined = selected.agentId
    ? snapshot.agents.find((a) => a.id === selected.agentId)
    : roster?.boundAgentId
      ? snapshot.agents.find((a) => a.id === roster.boundAgentId)
      : undefined;

  const [editing, setEditing] = useState(false);
  const [showAllTools, setShowAllTools] = useState(false);
  const [nameDraft, setNameDraft] = useState(roster?.name ?? '');
  const [deptDraft, setDeptDraft] = useState<DepartmentId>(roster?.department ?? 'engineering');
  const [tagDraft, setTagDraft] = useState(roster?.personalityTag ?? '');
  const [crosspetId, setCrosspetId] = useState<CrossPetCharacterId>(roster?.appearance.crosspetId ?? 'doubao');
  const [hairStyle, setHairStyle] = useState<AvatarAppearance['hairStyle']>(roster?.appearance.hairStyle ?? 'bob');
  const [outfitColor, setOutfitColor] = useState(roster?.appearance.outfitColor ?? '#5B8E7D');
  const [hairColor, setHairColor] = useState(roster?.appearance.hairColor ?? '#3B2F2F');

  useEscapeKey(onClose);

  useEffect(() => {
    setShowAllTools(false);
  }, [agent?.id]);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(text);
      onToast?.(`已复制${label}`);
    } catch {
      onToast?.(`当前环境限制自动复制，请手动复制${label}`);
    }
  };

  useEffect(() => {
    if (!roster) return;
    setNameDraft(roster.name);
    setDeptDraft(roster.department);
    setTagDraft(roster.personalityTag);
    setCrosspetId(roster.appearance.crosspetId ?? 'doubao');
    setHairStyle(roster.appearance.hairStyle);
    setOutfitColor(roster.appearance.outfitColor);
    setHairColor(roster.appearance.hairColor);
  }, [
    roster?.id,
    roster?.name,
    roster?.department,
    roster?.personalityTag,
    roster?.appearance.crosspetId,
    roster?.appearance.hairStyle,
    roster?.appearance.outfitColor,
    roster?.appearance.hairColor,
  ]);

  if (!roster && !agent) return null;

  const deptId = agent?.department ?? roster?.department ?? 'hq';
  const persona = roster ? getCrossPetPersona(roster.appearance.crosspetId, lang) : null;
  const firstSignature = persona?.signatureActions[0] ?? null;
  const parentAgent = agent?.parentId ? snapshot.agents.find((a) => a.id === agent.parentId) : undefined;
  const childAgents = (agent?.childIds ?? [])
    .map((cid) => snapshot.agents.find((a) => a.id === cid))
    .filter((x): x is AgentInstance => Boolean(x));

  const saveEdit = async () => {
    if (!roster) return;
    const ok = await onCustomizeRoster(roster.id, {
      name: nameDraft.trim() || roster.name,
      department: deptDraft,
      personalityTag: tagDraft.trim(),
      appearance: {
        ...roster.appearance,
        crosspetId,
        hairStyle,
        outfitColor,
        hairColor,
      },
    });
    if (ok) setEditing(false);
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} aria-label="员工详情面板">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {roster && snapshot.settings.avatarStyle === 'crosspet' && (
                <CrossPetImg
                  characterId={roster.appearance.crosspetId ?? 'doubao'}
                  pose="idle"
                  alt={roster.name}
                  style={{ width: 42, height: 42, objectFit: 'contain', borderRadius: 10, background: '#FFFDF8', border: '1.5px solid #D9BFA3' }}
                />
              )}
              <div>
                <h3 className="panel-title">
                  <span>{agent?.displayName ?? roster?.name}</span>
                  {roster?.rankBadge && (
                    <span className={`status-badge ${roster.id === 'emp-gm' ? 'amber' : ''}`}>
                      {roster.rankBadge}
                    </span>
                  )}
                  <span className={`status-badge ${agent?.isLive ? (agent.isDemo ? 'amber' : 'sage') : ''}`}>
                    {agent
                      ? agent.isLive
                        ? agent.isDemo
                          ? t('● 演示运行中', '● Demo Active')
                          : t('● 真实运行中', '● Live Active')
                        : t('历史/已结束实例', 'Past Session')
                      : t('空闲 · 未绑定实例', 'Idle · Unbound')}
                  </span>
                </h3>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                  {roster?.employeeCode ?? 'TMP-SUB'} · {getDepartmentLabel(deptId, lang)} · {agent?.roleTitle ?? roster?.roleTitle}
                </div>
                {roster?.reportsTo && (
                  <div style={{ fontSize: 11, color: '#8F5C0C', marginTop: 2, fontWeight: 600 }}>
                    {t('汇报关系：直属上级为 ', 'Reports to: ')}{roster.reportsTo}
                    {roster.id === 'emp-gm'
                      ? t(` · 统管全部 ${Math.max(0, snapshot.roster.length - 1)} 位部门员工`, ` · Leads all ${Math.max(0, snapshot.roster.length - 1)} department staff`)
                      : ''}
                  </div>
                )}
                {roster?.capabilityBasis && (
                  <div style={{ fontSize: 11, color: '#5C768D', marginTop: 2 }}>
                    {t('能力分工：', 'Specialty: ')}{roster.capabilityBasis}
                  </div>
                )}
              </div>
            </div>
          </div>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ {t('关闭', 'Close')}
          </button>
        </div>

        <div className="panel-body">
          {!agent && roster && (
            <div className="cozy-card" style={{ background: '#F7F1E3' }}>
              <h4>{t('当前状态：空闲 / 未分配真实 Agent 实例', 'Status: Idle / No Live Agent Bound')}</h4>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-muted)' }}>
                {t(
                  `${roster.name} 是工作室常驻 Q版员工。当前没有真实的 Antigravity 会话或 Subagent 绑定到该工位，因此它在休息区自由放松（零模型 Token 消耗）。`,
                  `${roster.name} is a permanent studio staff member currently relaxing off-duty (zero model token cost).`,
                )}
              </p>
              {onLoungeAction && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => onLoungeAction('bonk', roster.id)}
                  >
                    🪵 {t('敲打督促', 'Bonk')}
                  </button>
                  <button
                    type="button"
                    className="cozy-btn coral"
                    onClick={() => onLoungeAction('whip', roster.id)}
                  >
                    💘 {t('派上司鞭策', 'Supervise')}
                  </button>
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => onLoungeAction('noodle_dance', roster.id)}
                  >
                    🍜 {t('泡面舞', 'Noodle Dance')}
                  </button>
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => onLoungeAction('signature', roster.id)}
                  >
                    {firstSignature
                      ? `${firstSignature.icon} ${isEn ? firstSignature.enLabel : firstSignature.label}`
                      : t('✨ 招牌动作', '✨ Signature')}
                  </button>
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => onLoungeAction('coax', roster.id)}
                  >
                    🫧 {t('摸头安抚', 'Head Pat')}
                  </button>
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => onLoungeAction('pair_chat', roster.id)}
                  >
                    💬 {t('闲聊', 'Chat')}
                  </button>
                </div>
              )}
              {loungeStats && (
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 8 }}>
                  {t(
                    `休息区娱乐统计（纯本地）：抓包 ${loungeStats.caughtCount} 次 · 敲打 ${loungeStats.bonkCount} 次 · 鞭策 ${loungeStats.whipCount} 次 · 安抚 ${loungeStats.coaxCount} 次`,
                    `Lounge stats (local): Caught ${loungeStats.caughtCount} · Bonk ${loungeStats.bonkCount} · Supervise ${loungeStats.whipCount} · Pat ${loungeStats.coaxCount}`,
                  )}
                </div>
              )}
            </div>
          )}

          {agent && (
            <>
              <div className="cozy-card">
                <h4>{t('运行状态与模型信息', 'Runtime & Model Info')}</h4>
                <div className="kv-grid">
                  <div>
                    <div className="kv-label">{t('当前状态', 'State')}</div>
                    <div className="kv-value">{getWorkStateLabel(agent.workState, lang)}</div>
                  </div>
                  <div>
                    <div className="kv-label">{t('运行时长', 'Duration')}</div>
                    <div className="kv-value">{formatDuration(agent.runtimeMs)}</div>
                  </div>
                  <div>
                    <div className="kv-label">{t('使用模型', 'Model')}</div>
                    <div className="kv-value">{agent.modelDisplay}</div>
                  </div>
                  <div>
                    <div className="kv-label">{t('推理等级', 'Reasoning Tier')}</div>
                    <div className="kv-value">{agent.reasoningTier}</div>
                  </div>
                  <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="kv-label">{t('会话 ID', 'Conversation ID')}</div>
                      <div className="kv-value" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                        {agent.conversationId.length > 12 ? `${agent.conversationId.slice(0, 12)}…` : agent.conversationId}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cozy-btn"
                      style={{ padding: '2px 8px', fontSize: 11, flexShrink: 0 }}
                      onClick={() => void copyToClipboard(agent.conversationId, t('会话 ID', 'Conversation ID'))}
                    >
                      📋 {t('复制 ID', 'Copy ID')}
                    </button>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div className="kv-label">{t('当前任务摘要', 'Current Task')}</div>
                    <div className="kv-value">{agent.currentTaskSummary || t('未知 / 暂未记录', 'Unknown / Not recorded')}</div>
                  </div>
                  {agent.waitingReason && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div className="kv-label">{t('等待原因', 'Waiting Reason')}</div>
                      <div className="kv-value" style={{ color: '#9e422b' }}>{agent.waitingReason}</div>
                    </div>
                  )}
                  {agent.stepProgress && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div className="kv-label">{t('任务清单进度 (来自真实 update_steps)', 'Checklist Progress (from update_steps)')}</div>
                      <div className="kv-value">
                        {agent.stepProgress.completed} / {agent.stepProgress.total} {t('步', 'steps')}
                        {agent.stepProgress.currentTitle ? ` · ${agent.stepProgress.currentTitle}` : ''}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {(parentAgent || childAgents.length > 0) && (
                <div className="cozy-card">
                  <h4>{t('上下级协同关系', 'Parent / Subagent Collaboration')}</h4>
                  {parentAgent && (
                    <div style={{ marginBottom: 6, fontSize: 12 }}>
                      {t('上级：', 'Parent: ')}
                      <button
                        type="button"
                        className="cozy-btn"
                        style={{ marginLeft: 6, padding: '2px 8px' }}
                        onClick={() => onSelectAgent(parentAgent.id)}
                      >
                        {parentAgent.displayName}
                      </button>
                    </div>
                  )}
                  {childAgents.length > 0 && (
                    <div style={{ fontSize: 12, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <span>{t('下级 Subagents：', 'Subagents: ')}</span>
                      {childAgents.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="cozy-btn"
                          style={{ padding: '2px 8px' }}
                          onClick={() => onSelectAgent(c.id)}
                        >
                          {c.displayName} ({getWorkStateLabel(c.workState, lang)})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="cozy-card">
                <h4>{t('Token 消耗统计 (会话累计)', 'Token Usage (Session Total)')}</h4>
                {agent.tokenUsage.available ? (
                  <div className="kv-grid">
                    <div>
                      <div className="kv-label">{t('累计 Input', 'Input Tokens')}</div>
                      <div className="kv-value">{agent.tokenUsage.inputTokens?.toLocaleString() ?? t('未知', 'N/A')}</div>
                    </div>
                    <div>
                      <div className="kv-label">{t('累计 Cache Read', 'Cache Read')}</div>
                      <div className="kv-value">{agent.tokenUsage.cacheReadTokens?.toLocaleString() ?? t('未知', 'N/A')}</div>
                    </div>
                    <div>
                      <div className="kv-label">{t('累计 Output', 'Output Tokens')}</div>
                      <div className="kv-value">{agent.tokenUsage.outputTokens?.toLocaleString() ?? t('未知', 'N/A')}</div>
                    </div>
                    <div>
                      <div className="kv-label">{t('累计总计 (In + Out)', 'Total (In + Out)')}</div>
                      <div className="kv-value">{agent.tokenUsage.totalTokens?.toLocaleString() ?? t('未知', 'N/A')}</div>
                    </div>
                    {typeof agent.tokenUsage.latestContextTokens === 'number' && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <div className="kv-label">{t('最新单步上下文 (Input + Cache Read)', 'Latest Context (In + Cache)')}</div>
                        <div className="kv-value">{agent.tokenUsage.latestContextTokens.toLocaleString()}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {t('未知 / 当前事件源未上报 Token 用量字段', 'Unavailable / Event source did not report token counts')}
                  </div>
                )}
              </div>

              {agent.lastError && (
                <div className="cozy-card" style={{ borderColor: '#E07A5F', background: '#FFF5F3' }}>
                  <h4>{t('最近错误信息 (已脱敏)', 'Recent Error (Redacted)')}</h4>
                  <div style={{ fontSize: 12, color: '#9E2A2B', wordBreak: 'break-word' }}>{agent.lastError}</div>
                </div>
              )}

              <div className="cozy-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <h4 style={{ margin: 0 }}>{t(`最近工具调用 (${agent.recentTools.length})`, `Recent Tools (${agent.recentTools.length})`)}</h4>
                  {agent.recentTools.length > 6 && (
                    <button
                      type="button"
                      className="cozy-btn"
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => setShowAllTools((prev) => !prev)}
                    >
                      {showAllTools ? t('收起', 'Collapse') : t(`展开全部 (${agent.recentTools.length})`, `Show All (${agent.recentTools.length})`)}
                    </button>
                  )}
                </div>
                {agent.recentTools.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{t('暂无工具调用记录', 'No tool calls yet')}</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(showAllTools ? agent.recentTools : agent.recentTools.slice(0, 6)).map((tc) => (
                      <div
                        key={tc.id}
                        style={{
                          fontSize: 11,
                          padding: '6px 8px',
                          borderRadius: 8,
                          background: '#FBF7F0',
                          border: '1px solid #EADBC8',
                        }}
                      >
                        <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                          <span>{tc.name}</span>
                          <span>
                            {tc.status === 'error'
                              ? t('❌ 失败', '❌ Error')
                              : tc.status === 'running'
                                ? t('⏳ 执行中', '⏳ Running')
                                : t('✓ 完成', '✓ Done')}
                          </span>
                        </div>
                        {tc.summary && <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{tc.summary}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {agent.modifiedFiles.length > 0 && (
                <div className="cozy-card">
                  <h4>{t(`最近修改的文件 (${agent.modifiedFiles.length})`, `Modified Files (${agent.modifiedFiles.length})`)}</h4>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11, color: 'var(--ink-primary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {agent.modifiedFiles.slice(0, 15).map((f) => (
                      <li key={f} style={{ wordBreak: 'break-all' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{f}</span>
                          <button
                            type="button"
                            className="cozy-btn"
                            title={t('复制文件路径', 'Copy file path')}
                            style={{ padding: '1px 5px', fontSize: 10 }}
                            onClick={() => void copyToClipboard(f, t('文件路径', 'file path'))}
                          >
                            📋
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {agent.lastDeliverableSummary && (
                <div className="cozy-card">
                  <h4>{t('工作成果摘要', 'Deliverable Summary')}</h4>
                  <div style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{agent.lastDeliverableSummary}</div>
                </div>
              )}
            </>
          )}

          {roster && (
            <div className="cozy-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>{t('员工档案与趣味养成', 'Staff Profile & Fun Stats')}</h4>
                <button type="button" className="cozy-btn" onClick={() => setEditing(!editing)}>
                  {editing ? t('取消编辑', 'Cancel') : t('✏️ 自定义形象', '✏️ Customize')}
                </button>
              </div>
              <div className="kv-grid" style={{ marginBottom: 8 }}>
                <div>
                  <div className="kv-label">{t('性格标签', 'Tag')}</div>
                  <div className="kv-value">{roster.personalityTag}</div>
                </div>
                <div>
                  <div className="kv-label">{t('趣味等级 (娱乐指标)', 'Fun Level (Local RPG)')}</div>
                  <div className="kv-value">
                    Lv.{roster.level} ({roster.xp}/{xpForNextLevel(roster.level)} XP · {t(`真实完成 ${roster.completedTasksCount} 次`, `${roster.completedTasksCount} completions`)})
                  </div>
                </div>
              </div>
              {persona && (
                <div
                  style={{
                    marginBottom: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: '#FFFDF7',
                    border: '1px solid #EADBC8',
                    fontSize: 11.5,
                    lineHeight: 1.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                    <strong style={{ color: '#4A3525' }}>📖 {t('CrossPet 设定', 'CrossPet Lore')} · {persona.title}</strong>
                    {persona.skinBadge && (
                      <span className={`status-badge ${persona.hasAltPersona ? 'amber' : ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                        {persona.skinBadge}
                      </span>
                    )}
                  </div>
                  <div style={{ color: '#7D4E2D', fontStyle: 'italic', marginBottom: 3 }}>
                    {isEn ? `"${persona.greeting}"` : `「${persona.greeting}」`}
                  </div>
                  <div style={{ color: 'var(--ink-primary)' }}>{persona.archetype}</div>
                  <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>
                    {t('说话口吻：', 'Voice Style: ')}{persona.speechStyle}
                  </div>
                  {persona.signatureActions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                      {persona.signatureActions.map((act) => (
                        <span
                          key={act.pose}
                          style={{
                            fontSize: 10.5,
                            padding: '1px 7px',
                            borderRadius: 999,
                            background: '#F6ECDF',
                            border: '1px solid #E3CEB4',
                            color: '#5C4330',
                            fontWeight: 600,
                          }}
                        >
                          {act.icon} {isEn ? act.enLabel : act.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{getEntertainmentDisclaimer(lang)}</div>

              {editing && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px dashed #DFCBB2', paddingTop: 10 }}>
                  <label style={{ fontSize: 12 }}>
                    {t('员工名称：', 'Name:')}
                    <input className="cozy-input" style={{ width: '100%', marginTop: 4 }} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
                  </label>
                  <label style={{ fontSize: 12 }}>
                    {t('所属部门：', 'Department:')}
                    <select className="cozy-select" style={{ width: '100%', marginTop: 4 }} value={deptDraft} onChange={(e) => setDeptDraft(e.target.value as DepartmentId)}>
                      {Object.values(DEPARTMENTS).map((d) => (
                        <option key={d.id} value={d.id}>{getDepartmentLabel(d.id, lang)}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 12 }}>
                    {t('性格标签：', 'Personality Tag:')}
                    <input className="cozy-input" style={{ width: '100%', marginTop: 4 }} value={tagDraft} onChange={(e) => setTagDraft(e.target.value)} />
                  </label>
                  <label style={{ fontSize: 12 }}>
                    {t('CrossPet 角色立绘与服饰 (CC BY-NC-SA 4.0)：', 'CrossPet Sprite & Outfit (CC BY-NC-SA 4.0):')}
                    {getOutfitsForCrossPet(crosspetId).length > 1 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 4 }}>
                        {getOutfitsForCrossPet(crosspetId).map((o) => {
                          const labels = getCrossPetOutfitLabels(o.id, o.shortLabel, o.fullLabel, lang);
                          return (
                            <button
                              key={o.id}
                              type="button"
                              className={`cozy-btn ${crosspetId === o.id ? 'primary' : ''}`}
                              style={{ padding: '2px 8px', fontSize: 11 }}
                              onClick={() => setCrosspetId(o.id)}
                            >
                              {labels.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <select className="cozy-select" style={{ width: '100%', marginTop: 4 }} value={crosspetId} onChange={(e) => setCrosspetId(e.target.value as CrossPetCharacterId)}>
                      {CROSSPET_CATALOG.map((item) => {
                        const labels = getCrossPetOutfitLabels(item.id, item.label, item.label, lang);
                        return (
                          <option key={item.id} value={item.id}>
                            {labels.fullLabel}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <label style={{ fontSize: 11 }}>
                      {t('发型', 'Hair')}
                      <select className="cozy-select" style={{ width: '100%', marginTop: 3 }} value={hairStyle} onChange={(e) => setHairStyle(e.target.value as AvatarAppearance['hairStyle'])}>
                        <option value="bob">{t('波波头', 'Bob')}</option>
                        <option value="spiky">{t('刺猬短发', 'Spiky')}</option>
                        <option value="bun">{t('丸子头', 'Bun')}</option>
                        <option value="ponytail">{t('马尾', 'Ponytail')}</option>
                        <option value="parted">{t('分头', 'Parted')}</option>
                        <option value="curly">{t('自然卷', 'Curly')}</option>
                      </select>
                    </label>
                    <label style={{ fontSize: 11 }}>
                      {t('服装色', 'Outfit Color')}
                      <input type="color" style={{ width: '100%', height: 28, display: 'block', marginTop: 3 }} value={outfitColor} onChange={(e) => setOutfitColor(e.target.value)} />
                    </label>
                    <label style={{ fontSize: 11 }}>
                      {t('发色', 'Hair Color')}
                      <input type="color" style={{ width: '100%', height: 28, display: 'block', marginTop: 3 }} value={hairColor} onChange={(e) => setHairColor(e.target.value)} />
                    </label>
                  </div>
                  <button type="button" className="cozy-btn primary" onClick={saveEdit}>
                    💾 {t('保存员工外观', 'Save Appearance')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
