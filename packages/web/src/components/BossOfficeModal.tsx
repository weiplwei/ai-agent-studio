import React, { useEffect, useState } from 'react';
import {
  DEPARTMENTS,
  recommendModelForTask,
  type DepartmentId,
  type ModelRoutingPolicy,
  type StudioSettings,
  type StudioSnapshot,
  type StudioTaskStatus,
  type TaskPriority,
} from '@studio/shared';
import type { McpBridgeState } from '../hooks/useStudioConnection.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';

const STATUS_LABELS: Record<StudioTaskStatus, string> = {
  queued: '排队中',
  blocked: '待依赖',
  running: '执行中',
  awaiting_approval: '待审批',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: '低',
  normal: '普通',
  high: '高',
  urgent: '紧急',
};

interface BossOfficeModalProps {
  snapshot: StudioSnapshot;
  mcpState: McpBridgeState;
  initialTab?: 'dispatch' | 'queue' | 'approvals' | 'routing';
  onClose: () => void;
  onCreateTask: (payload: {
    title: string;
    prompt: string;
    priority: TaskPriority;
    complexity: 'simple' | 'medium' | 'complex';
    highRisk: boolean;
    assignedDepartment: DepartmentId;
    dependencies: string[];
  }) => Promise<string | null>;
  onDispatchTask: (taskId: string) => Promise<void>;
  onCancelTask?: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<StudioSettings>) => Promise<void>;
  onUpdateRouting: (policy: ModelRoutingPolicy) => Promise<void>;
  onToast: (msg: string) => void;
}

export const BossOfficeModal: React.FC<BossOfficeModalProps> = ({
  snapshot,
  mcpState,
  initialTab = 'dispatch',
  onClose,
  onCreateTask,
  onDispatchTask,
  onCancelTask,
  onDeleteTask,
  onUpdateSettings,
  onUpdateRouting,
  onToast,
}) => {
  const [tab, setTab] = useState<'dispatch' | 'queue' | 'approvals' | 'routing'>(initialTab);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [complexity, setComplexity] = useState<'simple' | 'medium' | 'complex'>('medium');
  const [highRisk, setHighRisk] = useState(false);
  const [dept, setDept] = useState<DepartmentId>('hq');
  const [selectedDeps, setSelectedDeps] = useState<string[]>([]);
  const [routingDraft, setRoutingDraft] = useState<ModelRoutingPolicy>(snapshot.modelRouting);

  useEscapeKey(onClose);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setRoutingDraft(snapshot.modelRouting);
  }, [snapshot.modelRouting]);

  const previewRec = recommendModelForTask(
    { complexity, highRisk, assignedDepartment: dept, retryCount: 0, priority },
    snapshot.modelRouting,
  );

  const canDirectDispatch = snapshot.capabilities.taskDispatch.available || mcpState.canSendMessage;

  const handleCreateAndMaybeDispatch = async (dispatchNow: boolean) => {
    if (!title.trim() || !prompt.trim()) {
      onToast('请填写任务标题和具体需求描述');
      return;
    }
    if (dispatchNow && mcpState.canSendMessage && !snapshot.capabilities.taskDispatch.available) {
      const res = await mcpState.launchConversation(`# ${title}\n\n${prompt}`);
      if (res.ok) {
        onToast('已通过 Antigravity MCP App 发起真实新会话！');
        setTitle('');
        setPrompt('');
        return;
      }
      onToast(res.error || '发送失败');
      return;
    }
    try {
      const createdId = await onCreateTask({
        title: title.trim(),
        prompt: prompt.trim(),
        priority,
        complexity,
        highRisk,
        assignedDepartment: dept,
        dependencies: selectedDeps,
      });
      setTitle('');
      setPrompt('');
      setSelectedDeps([]);
      setTab('queue');
      if (dispatchNow && createdId && snapshot.capabilities.taskDispatch.available) {
        await onDispatchTask(createdId);
      } else {
        onToast('任务已加入工作室任务队列');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : '创建任务失败');
    }
  };

  const pendingApprovals = snapshot.approvals.filter((a) => !a.resolved);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} aria-label="老板办公室">
        <div className="panel-header">
          <h3 className="panel-title">💼 老板办公室 · 任务指挥与策略中心</h3>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ 关闭
          </button>
        </div>

        <div className="tab-bar">
          <button type="button" className={`cozy-btn ${tab === 'dispatch' ? 'primary' : ''}`} onClick={() => setTab('dispatch')}>
            📝 发布任务
          </button>
          <button type="button" className={`cozy-btn ${tab === 'queue' ? 'primary' : ''}`} onClick={() => setTab('queue')}>
            📋 任务队列 ({snapshot.tasks.length})
          </button>
          <button type="button" className={`cozy-btn ${tab === 'approvals' ? 'primary' : ''}`} onClick={() => setTab('approvals')}>
            ⚠ 授权提醒 ({pendingApprovals.length})
          </button>
          <button type="button" className={`cozy-btn ${tab === 'routing' ? 'primary' : ''}`} onClick={() => setTab('routing')}>
            🎛️ 模型分工与并发
          </button>
        </div>

        <div className="panel-body">
          {tab === 'dispatch' && (
            <>
              <div className="cozy-card">
                <h4>能力与真实派发状态说明</h4>
                <div style={{ fontSize: 12, color: canDirectDispatch ? '#2F6653' : '#8F5C0C' }}>
                  {canDirectDispatch
                    ? '✅ 当前环境支持直接创建真实的 Antigravity 会话任务。'
                    : `ℹ️ ${snapshot.capabilities.taskDispatch.reason}`}
                </div>
              </div>

              <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ fontSize: 12 }}>
                  任务标题
                  <input
                    className="cozy-input"
                    style={{ width: '100%', marginTop: 4 }}
                    placeholder="例如：为订单模块补充边界单测并审查 SQL 注入风险"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>

                <label style={{ fontSize: 12 }}>
                  详细目标与验收要求
                  <textarea
                    className="cozy-textarea"
                    rows={4}
                    style={{ width: '100%', marginTop: 4 }}
                    placeholder="输入希望 AI 团队执行的具体任务内容..."
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <label style={{ fontSize: 12 }}>
                    责任部门
                    <select className="cozy-select" style={{ width: '100%', marginTop: 4 }} value={dept} onChange={(e) => setDept(e.target.value as DepartmentId)}>
                      {Object.values(DEPARTMENTS)
                        .filter((d) => d.isWorkZone)
                        .map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                    </select>
                  </label>
                  <label style={{ fontSize: 12 }}>
                    任务复杂度
                    <select className="cozy-select" style={{ width: '100%', marginTop: 4 }} value={complexity} onChange={(e) => setComplexity(e.target.value as 'simple' | 'medium' | 'complex')}>
                      <option value="simple">简单 (单兵快办)</option>
                      <option value="medium">中等 (常规功能)</option>
                      <option value="complex">复杂 (建议多 Agent 并行)</option>
                    </select>
                  </label>
                  <label style={{ fontSize: 12 }}>
                    优先级
                    <select className="cozy-select" style={{ width: '100%', marginTop: 4 }} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                      <option value="low">低</option>
                      <option value="normal">普通</option>
                      <option value="high">高</option>
                      <option value="urgent">紧急</option>
                    </select>
                  </label>
                </div>

                <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={highRisk} onChange={(e) => setHighRisk(e.target.checked)} />
                  高风险改动（触发高能力模型升级与独立复核建议）
                </label>

                {snapshot.tasks.some((t) => t.status !== 'completed' && t.status !== 'cancelled') && (
                  <div style={{ fontSize: 12 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>前置依赖任务（可选）</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 110, overflowY: 'auto', padding: '6px 8px', borderRadius: 8, background: '#FBF7F0', border: '1px solid #EADBC8' }}>
                      {snapshot.tasks
                        .filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                        .map((depTask) => {
                          const checked = selectedDeps.includes(depTask.id);
                          return (
                            <label key={depTask.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedDeps((prev) => [...prev, depTask.id]);
                                  } else {
                                    setSelectedDeps((prev) => prev.filter((id) => id !== depTask.id));
                                  }
                                }}
                              />
                              <span>
                                {depTask.title} ({STATUS_LABELS[depTask.status] ?? depTask.status})
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div style={{ padding: '8px 10px', borderRadius: 10, background: '#F7F1E3', fontSize: 12 }}>
                  <strong>智能模型分工建议：</strong>
                  推荐档位 <code>{previewRec.tier}</code>（别名 <code>{previewRec.modelAlias}</code>）· {previewRec.reason}
                  {previewRec.shouldParallelize ? ' · 建议拆分为并行子任务。' : ' · 单 Agent 即可高效完成。'}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="cozy-btn primary"
                    onClick={() => handleCreateAndMaybeDispatch(false)}
                  >
                    📥 加入工作室队列
                  </button>

                  <button
                    type="button"
                    className="cozy-btn coral"
                    disabled={!canDirectDispatch}
                    title={canDirectDispatch ? '直接派发到 Antigravity' : snapshot.capabilities.taskDispatch.reason}
                    onClick={() => handleCreateAndMaybeDispatch(true)}
                  >
                    🚀 直接派发真实会话
                  </button>

                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={async () => {
                      const text = `${title ? title + '\n' : ''}${prompt}`;
                      try {
                        if (!navigator.clipboard?.writeText) {
                          throw new Error('Clipboard unavailable');
                        }
                        await navigator.clipboard.writeText(text);
                        onToast('已复制任务提示词，可直接粘贴到 Antigravity 对话框');
                      } catch {
                        onToast('当前环境限制自动复制，请手动选中文本框内容复制');
                      }
                    }}
                  >
                    📋 复制提示词
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'queue' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {snapshot.tasks.length === 0 ? (
                <div className="cozy-card" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  队列暂无手动编排任务。你可以前往「发布任务」添加，或直接观察 Antigravity 真实运行的会话。
                </div>
              ) : (
                snapshot.tasks.map((task) => (
                  <div key={task.id} className="cozy-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>{task.title}</strong>
                      <span className={`status-badge ${task.status === 'running' ? 'sage' : task.status === 'blocked' ? 'amber' : ''}`}>
                        {STATUS_LABELS[task.status] ?? task.status} · {PRIORITY_LABELS[task.priority] ?? task.priority}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>{task.prompt}</div>
                    <div style={{ fontSize: 11, marginTop: 6, color: 'var(--oak-dark)' }}>
                      推荐档位：{task.recommendedTier} ({task.recommendedModelAlias}) · {task.routingReason}
                      {task.retryCount > 0 && (
                        <span className={`status-badge ${task.escalated ? 'amber' : ''}`} style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px' }}>
                          重试 {task.retryCount} 次{task.escalated ? ' · 已升档' : ''}
                        </span>
                      )}
                    </div>
                    {task.resultSummary && (
                      <div style={{ fontSize: 11, color: '#2F6653', marginTop: 4 }}>
                        ✅ {task.resultSummary}
                      </div>
                    )}
                    {task.errorSummary && (
                      <div style={{ fontSize: 11, color: '#9E2A2B', marginTop: 4 }}>
                        ❌ {task.errorSummary}
                      </div>
                    )}
                    {task.conflictWarnings.length > 0 && (
                      <div style={{ fontSize: 11, color: '#9E2A2B', marginTop: 4 }}>
                        ⚠ {task.conflictWarnings.join('；')}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="cozy-btn primary"
                        disabled={
                          !snapshot.capabilities.taskDispatch.available ||
                          task.status === 'blocked' ||
                          task.status === 'running' ||
                          task.status === 'completed' ||
                          task.status === 'cancelled'
                        }
                        title={snapshot.capabilities.taskDispatch.available ? '调用 ConversationService 派发' : snapshot.capabilities.taskDispatch.reason}
                        onClick={() => onDispatchTask(task.id)}
                      >
                        {task.status === 'failed' ? '🔄 重试派发' : '🚀 派发执行'}
                      </button>
                      {onCancelTask && (task.status === 'queued' || task.status === 'blocked') && (
                        <button
                          type="button"
                          className="cozy-btn"
                          onClick={async () => {
                            try {
                              await onCancelTask(task.id);
                              onToast('已取消排队任务');
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : '取消任务失败');
                            }
                          }}
                        >
                          ⏹ 取消
                        </button>
                      )}
                      <button
                        type="button"
                        className="cozy-btn"
                        onClick={async () => {
                          try {
                            await onDeleteTask(task.id);
                            onToast('已移除队列任务');
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : '移除任务失败');
                          }
                        }}
                      >
                        🗑️ 移除
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'approvals' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="cozy-card" style={{ background: '#FFF8EB', fontSize: 12 }}>
                <strong>安全与权限声明：</strong> {snapshot.capabilities.approvalAction.reason}
              </div>
              {pendingApprovals.length === 0 ? (
                <div className="cozy-card" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  当前没有待处理的授权或人工介入提醒。
                </div>
              ) : (
                pendingApprovals.map((appr) => (
                  <div key={appr.id} className="cozy-card" style={{ borderColor: '#E9A83B' }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>⚠ {appr.agentName} 请求确认</div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>{appr.questionSummary}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 6 }}>{appr.note}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'routing' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="cozy-card">
                <h4>工作室并发与显示上限</h4>
                <div className="kv-grid">
                  <label style={{ fontSize: 12 }}>
                    最大并行 Agent 数 ({snapshot.settings.maxConcurrency})
                    <input
                      type="range"
                      min={1}
                      max={12}
                      value={snapshot.settings.maxConcurrency}
                      style={{ width: '100%' }}
                      onChange={(e) => onUpdateSettings({ maxConcurrency: Number(e.target.value) })}
                    />
                  </label>
                  <label style={{ fontSize: 12 }}>
                    同屏最多 Q版角色数 ({snapshot.settings.maxVisibleAgents})
                    <input
                      type="range"
                      min={4}
                      max={30}
                      value={snapshot.settings.maxVisibleAgents}
                      style={{ width: '100%' }}
                      onChange={(e) => onUpdateSettings({ maxVisibleAgents: Number(e.target.value) })}
                    />
                  </label>
                </div>
              </div>

              <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h4>三档模型分工策略 (可配置，不写死)</h4>
                {(['high', 'balanced', 'fast'] as const).map((tierKey) => {
                  const cfg = routingDraft.tiers[tierKey];
                  return (
                    <div key={tierKey} style={{ padding: 10, borderRadius: 10, background: '#FBF7F0', border: '1px solid #EADBC8' }}>
                      <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>{cfg.label}</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
                        <label style={{ fontSize: 11 }}>
                          模型别名 (API Tier)
                          <input
                            className="cozy-input"
                            style={{ width: '100%', marginTop: 3 }}
                            value={cfg.modelAlias}
                            onChange={(e) =>
                              setRoutingDraft({
                                ...routingDraft,
                                tiers: {
                                  ...routingDraft.tiers,
                                  [tierKey]: { ...cfg, modelAlias: e.target.value },
                                },
                              })
                            }
                          />
                        </label>
                        <label style={{ fontSize: 11 }}>
                          偏好模型列表 (逗号分隔)
                          <input
                            className="cozy-input"
                            style={{ width: '100%', marginTop: 3 }}
                            value={cfg.preferredModelNames.join(', ')}
                            onChange={(e) =>
                              setRoutingDraft({
                                ...routingDraft,
                                tiers: {
                                  ...routingDraft.tiers,
                                  [tierKey]: {
                                    ...cfg,
                                    preferredModelNames: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  },
                                },
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="cozy-btn primary"
                  onClick={async () => {
                    try {
                      await onUpdateRouting(routingDraft);
                      onToast('模型分工策略已保存');
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : '保存模型策略失败');
                    }
                  }}
                >
                  💾 保存模型路由策略
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
