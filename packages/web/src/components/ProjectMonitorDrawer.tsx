import React, { useEffect, useState } from 'react';
import type { StudioSnapshot } from '@studio/shared';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { resolveApiBase, sidecarAwareFetch } from '../studio/api-base.js';

const CAPABILITY_LABELS: Record<string, string> = {
  transcriptWatcher: '本地日志只读监听',
  hookIngest: 'Hook 事件实时接入',
  conversationApi: 'ConversationService API',
  taskDispatch: '直接创建并派发任务',
  taskCancel: '取消运行中会话',
  approvalAction: '授权审批操作',
  gitInspection: 'Git 只读状态检查',
  mcpApp: 'Antigravity MCP App 插件',
};

interface GitInspectResponse {
  available: boolean;
  reason?: string;
  branch?: string;
  statusLines: string[];
  diffStat: string;
  diffPreview: string;
  recentCommits: string[];
}

interface ProjectMonitorDrawerProps {
  snapshot: StudioSnapshot;
  queryApi: <T>(path: string) => Promise<T>;
  onClose: () => void;
  onCreateProject: (payload: { name: string; workspacePath: string; description: string }) => Promise<void>;
  onSwitchProject: (id: string | null) => Promise<void>;
  onArchiveProject: (id: string, archived: boolean) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ProjectMonitorDrawer: React.FC<ProjectMonitorDrawerProps> = ({
  snapshot,
  queryApi,
  onClose,
  onCreateProject,
  onSwitchProject,
  onArchiveProject,
  onToast,
}) => {
  const [tab, setTab] = useState<'overview' | 'timeline' | 'git' | 'projects'>('overview');
  const [gitInfo, setGitInfo] = useState<GitInspectResponse | null>(null);
  const [gitRefreshSeq, setGitRefreshSeq] = useState(0);
  const [timelineSeverity, setTimelineSeverity] = useState<'all' | 'error' | 'warning' | 'success'>('all');
  const [timelineQuery, setTimelineQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');
  const [newDesc, setNewDesc] = useState('');

  useEscapeKey(onClose);

  const activeProj = snapshot.projects.find((p) => p.id === snapshot.activeProjectId);

  useEffect(() => {
    if (tab !== 'git') return;
    if (!snapshot.activeProjectId) {
      setGitInfo({
        available: false,
        reason: '请先在顶部下拉框或「多项目管理」选择一个已绑定本地工作区路径的项目',
        statusLines: [],
        diffStat: '',
        diffPreview: '',
        recentCommits: [],
      });
      return;
    }
    let cancelled = false;
    setGitInfo(null);
    queryApi<GitInspectResponse>(`/api/git/${encodeURIComponent(snapshot.activeProjectId)}`)
      .then((d) => {
        if (!cancelled) setGitInfo(d);
      })
      .catch(() => {
        if (!cancelled) {
          setGitInfo({
            available: false,
            reason: 'Git 检查请求失败',
            statusLines: [],
            diffStat: '',
            diffPreview: '',
            recentCommits: [],
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, snapshot.activeProjectId, queryApi, gitRefreshSeq]);

  const handleExportJson = async () => {
    try {
      const resp = await sidecarAwareFetch('/api/export');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ai-agent-studio-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('已导出脱敏 JSON 档案');
    } catch {
      const fallbackUrl = `${resolveApiBase()}/api/export`;
      window.open(fallbackUrl, '_blank', 'noreferrer');
    }
  };

  const { metrics } = snapshot;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" style={{ width: 'min(560px, 96vw)' }} onClick={(e) => e.stopPropagation()} aria-label="项目监控面板">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">📊 项目监控与活动档案</h3>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
              当前项目：{activeProj ? activeProj.name : '全部项目总览'}
            </div>
          </div>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ 关闭
          </button>
        </div>

        <div className="tab-bar">
          <button type="button" className={`cozy-btn ${tab === 'overview' ? 'primary' : ''}`} onClick={() => setTab('overview')}>
            指标统计
          </button>
          <button type="button" className={`cozy-btn ${tab === 'timeline' ? 'primary' : ''}`} onClick={() => setTab('timeline')}>
            活动时间线 ({snapshot.timeline.length})
          </button>
          <button type="button" className={`cozy-btn ${tab === 'git' ? 'primary' : ''}`} onClick={() => setTab('git')}>
            Git 变更
          </button>
          <button type="button" className={`cozy-btn ${tab === 'projects' ? 'primary' : ''}`} onClick={() => setTab('projects')}>
            多项目管理
          </button>
        </div>

        <div className="panel-body">
          {tab === 'overview' && (
            <>
              <div className="cozy-card">
                <h4>实时运行概览</h4>
                <div className="kv-grid">
                  <div>
                    <div className="kv-label">活跃员工</div>
                    <div className="kv-value">{metrics.activeAgentsCount}</div>
                  </div>
                  <div>
                    <div className="kv-label">运行中任务</div>
                    <div className="kv-value">{metrics.runningTasksCount}</div>
                  </div>
                  <div>
                    <div className="kv-label">等待任务 / 依赖</div>
                    <div className="kv-value">{metrics.waitingTasksCount}</div>
                  </div>
                  <div>
                    <div className="kv-label">已完成任务</div>
                    <div className="kv-value">{metrics.completedTasksCount}</div>
                  </div>
                  <div>
                    <div className="kv-label">失败 / 报错</div>
                    <div className="kv-value" style={{ color: metrics.failedTasksCount > 0 ? '#9E2A2B' : undefined }}>
                      {metrics.failedTasksCount}
                    </div>
                  </div>
                  <div>
                    <div className="kv-label">需人工介入</div>
                    <div className="kv-value" style={{ color: metrics.attentionRequiredCount > 0 ? '#9E422B' : undefined }}>
                      {metrics.attentionRequiredCount}
                    </div>
                  </div>
                </div>
              </div>

              <div className="cozy-card">
                <h4>模型使用分布</h4>
                {Object.keys(metrics.modelUsageCounts).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂无已记录的模型调用</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {Object.entries(metrics.modelUsageCounts).map(([model, count]) => (
                      <div key={model} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>{model}</span>
                        <strong>{count} 个实例</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="cozy-card">
                <h4>可获取的 Token 用量统计</h4>
                <div className="kv-grid">
                  <div>
                    <div className="kv-label">Input Tokens</div>
                    <div className="kv-value">{metrics.totalInputTokens?.toLocaleString() ?? '未知/不可用'}</div>
                  </div>
                  <div>
                    <div className="kv-label">Cache Read Tokens</div>
                    <div className="kv-value">{metrics.totalCacheReadTokens?.toLocaleString() ?? '未知/不可用'}</div>
                  </div>
                  <div>
                    <div className="kv-label">Output Tokens</div>
                    <div className="kv-value">{metrics.totalOutputTokens?.toLocaleString() ?? '未知/不可用'}</div>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 8 }}>{metrics.tokenAccountingNote}</div>
              </div>

              <div className="cozy-card">
                <h4>系统能力接入清单 (诚实状态)</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
                  {Object.entries(snapshot.capabilities).map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                      <span>{v.available ? '✅' : 'ℹ️'}</span>
                      <div>
                        <strong>{CAPABILITY_LABELS[k] ?? k}</strong>：{v.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'timeline' && (() => {
            const errorCount = snapshot.timeline.filter((e) => e.severity === 'error').length;
            const warningCount = snapshot.timeline.filter((e) => e.severity === 'warning').length;
            const successCount = snapshot.timeline.filter((e) => e.severity === 'success').length;
            const q = timelineQuery.trim().toLowerCase();
            const filteredTimeline = snapshot.timeline.filter((ev) => {
              if (timelineSeverity !== 'all' && ev.severity !== timelineSeverity) return false;
              if (q && !ev.agentName.toLowerCase().includes(q) && !ev.summary.toLowerCase().includes(q)) {
                return false;
              }
              return true;
            });
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="cozy-card" style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {([
                      ['all', `全部 (${snapshot.timeline.length})`],
                      ['error', `❌ 错误 (${errorCount})`],
                      ['warning', `⚠ 警告 (${warningCount})`],
                      ['success', `✅ 交付 (${successCount})`],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={`cozy-btn ${timelineSeverity === key ? 'primary' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => setTimelineSeverity(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      className="cozy-input"
                      style={{ flex: 1, fontSize: 12, padding: '5px 8px' }}
                      placeholder="筛选员工、工具或事件关键词..."
                      value={timelineQuery}
                      onChange={(e) => setTimelineQuery(e.target.value)}
                    />
                    {timelineQuery && (
                      <button
                        type="button"
                        className="cozy-btn"
                        aria-label="清空筛选"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => setTimelineQuery('')}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                {snapshot.timeline.length === 0 ? (
                  <div className="cozy-card" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂无事件记录</div>
                ) : filteredTimeline.length === 0 ? (
                  <div className="cozy-card" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>当前筛选条件下暂无匹配事件</div>
                ) : (
                  filteredTimeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="cozy-card"
                      style={{
                        padding: '8px 12px',
                        borderLeft: `4px solid ${
                          ev.severity === 'error'
                            ? '#E05252'
                            : ev.severity === 'warning'
                              ? '#E9A83B'
                              : ev.severity === 'success'
                                ? '#4EA885'
                                : '#81B29A'
                        }`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-muted)' }}>
                        <span>{ev.agentName}</span>
                        <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div style={{ fontSize: 12, marginTop: 3 }}>{ev.summary}</div>
                    </div>
                  ))
                )}
              </div>
            );
          })()}

          {tab === 'git' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!gitInfo ? (
                <div className="cozy-card" style={{ fontSize: 12 }}>正在检查 Git 工作区...</div>
              ) : !gitInfo.available ? (
                <div className="cozy-card" style={{ fontSize: 12, color: 'var(--ink-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span>{gitInfo.reason || '当前项目未关联可检查的 Git 仓库'}</span>
                  <button type="button" className="cozy-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => setGitRefreshSeq((n) => n + 1)}>
                    🔄 刷新
                  </button>
                </div>
              ) : (
                <>
                  <div className="cozy-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <h4 style={{ margin: 0 }}>分支：{gitInfo.branch}</h4>
                      <button type="button" className="cozy-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => setGitRefreshSeq((n) => n + 1)}>
                        🔄 刷新
                      </button>
                    </div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>变更文件数：{gitInfo.statusLines.length}</div>
                    {gitInfo.statusLines.length > 0 && (
                      <pre className="code-box" style={{ marginTop: 8 }}>{gitInfo.statusLines.join('\n')}</pre>
                    )}
                  </div>
                  {gitInfo.diffPreview && (
                    <div className="cozy-card">
                      <h4>Diff 预览 (已脱敏)</h4>
                      <pre className="code-box">{gitInfo.diffPreview}</pre>
                    </div>
                  )}
                  {gitInfo.recentCommits.length > 0 && (
                    <div className="cozy-card">
                      <h4>最近提交</h4>
                      <pre className="code-box">{gitInfo.recentCommits.join('\n')}</pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'projects' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <h4>新建工作室项目</h4>
                <input className="cozy-input" placeholder="项目名称" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <input className="cozy-input" placeholder="本地工作区路径 (可选，如 D:\AI\MyApp)" value={newPath} onChange={(e) => setNewPath(e.target.value)} />
                <input className="cozy-input" placeholder="项目简述" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
                <button
                  type="button"
                  className="cozy-btn primary"
                  onClick={async () => {
                    if (!newName.trim()) {
                      onToast('请输入项目名称');
                      return;
                    }
                    try {
                      await onCreateProject({ name: newName.trim(), workspacePath: newPath.trim(), description: newDesc.trim() });
                      setNewName('');
                      setNewPath('');
                      setNewDesc('');
                      onToast('已创建并切换到新项目');
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : '创建项目失败');
                    }
                  }}
                >
                  ➕ 创建项目
                </button>
              </div>

              <div className="cozy-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h4 style={{ margin: 0 }}>项目列表</h4>
                  <button type="button" className="cozy-btn" onClick={() => void handleExportJson()}>
                    📦 导出脱敏 JSON
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {snapshot.projects.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        background: p.id === snapshot.activeProjectId ? '#E6F5EE' : '#FBF7F0',
                        border: '1px solid #DFCBB2',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{p.name} {p.archived ? '(已归档)' : ''}</strong>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!p.isDemo && (
                            <>
                              <button
                                type="button"
                                className="cozy-btn"
                                onClick={async () => {
                                  try {
                                    await onSwitchProject(p.id);
                                  } catch (err) {
                                    onToast(err instanceof Error ? err.message : '切换项目失败');
                                  }
                                }}
                              >
                                切换
                              </button>
                              <button
                                type="button"
                                className="cozy-btn"
                                onClick={async () => {
                                  try {
                                    await onArchiveProject(p.id, !p.archived);
                                  } catch (err) {
                                    onToast(err instanceof Error ? err.message : '更新项目归档状态失败');
                                  }
                                }}
                              >
                                {p.archived ? '恢复' : '归档'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                        {p.workspacePath || '未绑定本地路径'} · {p.description}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
