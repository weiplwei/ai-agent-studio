import React, { useEffect, useState } from 'react';
import type { StudioSettings } from '@studio/shared';
import { StudioCanvas, type IdleActorSelection, type SelectedEntity } from './studio/StudioCanvas.js';
import { studioAudio } from './studio/audio.js';
import type { CrossPetPose } from './studio/crosspet-sprites.js';
import {
  loadLoungeStats,
  recordLoungeStat,
  resolveLoungeStickerMedia,
  type LoungeActionKind,
  type LoungeAnticStats,
} from './studio/lounge-antics.js';
import { useStudioConnection } from './hooks/useStudioConnection.js';
import { TopHud } from './components/TopHud.js';
import { BottomDock, type ActiveModal } from './components/BottomDock.js';
import { EmployeeDrawer } from './components/EmployeeDrawer.js';
import { BossOfficeModal } from './components/BossOfficeModal.js';
import { ProjectMonitorDrawer } from './components/ProjectMonitorDrawer.js';
import { CustomizeModal } from './components/CustomizeModal.js';
import { LoungeTheaterPopup, type LoungeTheaterScene } from './components/LoungeTheaterPopup.js';

export const App: React.FC = () => {
  const { snapshot, connected, error, mcpState, refresh, apiCall } = useStudioConnection();
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [loungeTarget, setLoungeTarget] = useState<IdleActorSelection | null>(null);
  const [anticCommand, setAnticCommand] = useState<{
    seq: number;
    kind: LoungeActionKind;
    targetKey?: string;
  } | null>(null);
  const [loungeStats, setLoungeStats] = useState<LoungeAnticStats>(() => loadLoungeStats());
  const [theaterScene, setTheaterScene] = useState<LoungeTheaterScene | null>(null);
  const theaterSeqRef = React.useRef(0);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [showLegend, setShowLegend] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  const triggerLoungeAction = (kind: LoungeActionKind, targetKey?: string) => {
    setAnticCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, targetKey }));
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!theaterScene) return;
    const t = window.setTimeout(() => {
      setTheaterScene((curr) => (curr?.id === theaterScene.id ? null : curr));
    }, theaterScene.durationMs);
    return () => window.clearTimeout(t);
  }, [theaterScene?.id, theaterScene?.durationMs]);

  useEffect(() => {
    if (snapshot) {
      studioAudio.setMuted(snapshot.settings.muted);
    }
  }, [snapshot?.settings.muted]);

  useEffect(() => {
    if (!loungeTarget || !snapshot) return;
    const rosterEmp = snapshot.roster.find((r) => r.id === loungeTarget.rosterId);
    const bound = rosterEmp?.boundAgentId
      ? snapshot.agents.find((a) => a.id === rosterEmp.boundAgentId)
      : undefined;
    if (!rosterEmp || (bound && (bound.isLive || bound.workState !== 'idle'))) {
      setLoungeTarget(null);
    }
  }, [snapshot, loungeTarget]);

  const handleUpdateSettings = async (patch: Partial<StudioSettings>) => {
    try {
      await apiCall('/api/settings', { method: 'POST', body: JSON.stringify(patch) });
      await refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新设置失败');
    }
  };

  const handleCustomizeRoster = async (
    id: string,
    patch: Record<string, unknown>,
    successMsg: string,
  ) => {
    try {
      await apiCall(`/api/roster/${encodeURIComponent(id)}`, {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      await refresh();
      showToast(successMsg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '员工换装或档案更新失败');
    }
  };

  if (!snapshot) {
    return (
      <div className="studio-viewport" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 40 }}>🏡</div>
        <div style={{ fontWeight: 800, fontSize: 18 }}>正在启动 AI Agent Studio · 反重力版…</div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          {error ? `等待本地服务连接 (${error})` : '正在同步 Antigravity 真实会话状态'}
        </div>
      </div>
    );
  }

  return (
    <main className="studio-viewport">
      <StudioCanvas
        snapshot={snapshot}
        selected={selected}
        onSelect={setSelected}
        resetCameraSeq={resetCameraSeq}
        anticCommand={anticCommand}
        onIdleSelect={setLoungeTarget}
        onAnticTriggered={(evt) => {
          setLoungeStats((prev) => recordLoungeStat(evt.kind, prev));
          showToast(evt.message);

          const sceneId = ++theaterSeqRef.current;
          const durationMs = evt.kind === 'whip' ? 6400 : evt.kind === 'coax' || evt.kind === 'catch' ? 4200 : 5200;
          const fallbackPoseMap: Record<typeof evt.kind, CrossPetPose> = {
            bonk: 'dizzy',
            whip: 'swamped_left',
            noodle_dance: 'happy',
            rally: 'roll_call',
            catch: 'surprised',
            coax: 'coaxed',
          };
          const title =
            evt.kind === 'whip' && evt.partnerName
              ? `${evt.partnerName} 正在鞭策 ${evt.actorName}`
              : `${evt.actorName} · 休息区剧场`;

          setTheaterScene({
            id: sceneId,
            kind: evt.kind,
            title,
            subtitle: evt.message,
            actorName: evt.actorName,
            partnerName: evt.partnerName,
            targetCrosspetId: evt.targetCrosspetId,
            supervisorCrosspetId: evt.supervisorCrosspetId,
            slackingKind: evt.slackingKind,
            fallbackPose: fallbackPoseMap[evt.kind],
            durationMs,
            mediaUrl: null,
            fileName: null,
            loading: true,
          });

          void resolveLoungeStickerMedia({
            action: evt.kind,
            target: evt.targetCrosspetId,
            supervisor: evt.supervisorCrosspetId,
            slackingKind: evt.slackingKind,
          }).then((res) => {
            setTheaterScene((curr) => {
              if (!curr || curr.id !== sceneId) return curr;
              return {
                ...curr,
                mediaUrl: res?.mediaUrl ?? null,
                fileName: res?.fileName ?? null,
                loading: false,
              };
            });
          });
        }}
      />

      <TopHud
        snapshot={snapshot}
        connected={connected}
        onSwitchProject={async (projectId) => {
          await apiCall('/api/projects/switch', { method: 'POST', body: JSON.stringify({ projectId }) });
        }}
        onToggleMode={async (mode) => {
          await apiCall('/api/mode', { method: 'POST', body: JSON.stringify({ mode }) });
          setSelected(null);
          setLoungeTarget(null);
          showToast(mode === 'demo' ? '已进入演示模式（完全隔离，不影响真实数据）' : '已切换回真实运行模式');
        }}
        onUpdateSettings={handleUpdateSettings}
      />

      {showLegend && (
        <div className="legend-chip">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span><strong>操作提示：</strong>拖拽平移 · 滚轮缩放 · 点击小人</span>
            <button
              type="button"
              aria-label="关闭操作提示"
              onClick={() => setShowLegend(false)}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                fontSize: 12,
                padding: '0 2px',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginTop: 3 }}>
            <span style={{ color: '#2F6653', fontWeight: 700 }}>● 绿圈</span>=真实运行 · <span style={{ color: '#B87314', fontWeight: 700 }}>● 琥珀圈</span>=演示运行 · 点击摸鱼员工可抓包互动
          </div>
        </div>
      )}

      {loungeTarget && !selected && (
        <div className="lounge-action-bar" role="toolbar" aria-label="休息区互动">
          <span className="lounge-target-pill">
            {loungeTarget.phase === 'slacking' ? '🐟 抓到摸鱼：' : '🧋 休息待命：'}
            <strong>{loungeTarget.name}</strong>
          </span>
          <button
            type="button"
            className="cozy-btn"
            onClick={() => triggerLoungeAction('bonk', loungeTarget.key)}
          >
            🪵 敲打
          </button>
          <button
            type="button"
            className="cozy-btn coral"
            onClick={() => triggerLoungeAction('whip', loungeTarget.key)}
          >
            {loungeTarget.supervisorPreviewName
              ? loungeTarget.heartTip
                ? `💗 派${loungeTarget.supervisorPreviewName}反鞭策`
                : `💘 派${loungeTarget.supervisorPreviewName}鞭策`
              : '⚡ 督工鞭策'}
          </button>
          <button
            type="button"
            className="cozy-btn"
            onClick={() => triggerLoungeAction('noodle_dance', loungeTarget.key)}
          >
            🍜 泡面舞
          </button>
          <button
            type="button"
            className="cozy-btn"
            onClick={() => triggerLoungeAction('coax', loungeTarget.key)}
          >
            🫧 摸头安抚
          </button>
          <button
            type="button"
            className="cozy-btn"
            onClick={() => {
              const rid = loungeTarget.rosterId;
              setLoungeTarget(null);
              setSelected({ rosterId: rid, agentId: null });
            }}
          >
            📋 档案与换装
          </button>
          <button
            type="button"
            className="cozy-btn"
            aria-label="收起休息区互动条"
            onClick={() => setLoungeTarget(null)}
          >
            ✕
          </button>
        </div>
      )}

      <BottomDock
        activeModal={activeModal}
        attentionCount={snapshot.metrics.attentionRequiredCount}
        isDemo={snapshot.isDemo}
        onOpenModal={setActiveModal}
        onResetCamera={() => setResetCameraSeq((n) => n + 1)}
        onMegaphoneRally={() => triggerLoungeAction('rally')}
        onTriggerDemo={async (kind) => {
          await apiCall('/api/demo/trigger', { method: 'POST', body: JSON.stringify({ kind }) });
        }}
      />

      {selected && (
        <EmployeeDrawer
          selected={selected}
          snapshot={snapshot}
          loungeStats={loungeStats}
          onClose={() => setSelected(null)}
          onSelectAgent={(agentId) => {
            const ag = snapshot.agents.find((a) => a.id === agentId);
            setSelected({ rosterId: ag?.rosterEmployeeId ?? null, agentId });
          }}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工外观与档案已更新')}
          onLoungeAction={(kind, rosterId) => {
            setSelected(null);
            triggerLoungeAction(kind, `roster:${rosterId}`);
          }}
        />
      )}

      {activeModal === 'boss' && (
        <BossOfficeModal
          snapshot={snapshot}
          mcpState={mcpState}
          onClose={() => setActiveModal(null)}
          onCreateTask={async (payload) => {
            await apiCall('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
          }}
          onDispatchTask={async (taskId) => {
            try {
              await apiCall(`/api/tasks/${encodeURIComponent(taskId)}/dispatch`, { method: 'POST' });
              showToast('已创建真实 Antigravity 会话并开始执行');
            } catch (err) {
              showToast(err instanceof Error ? err.message : '派发失败');
            }
          }}
          onDeleteTask={async (taskId) => {
            await apiCall(`/api/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
          }}
          onUpdateSettings={handleUpdateSettings}
          onUpdateRouting={async (policy) => {
            await apiCall('/api/model-routing', { method: 'PUT', body: JSON.stringify(policy) });
          }}
          onToast={showToast}
        />
      )}

      {activeModal === 'monitor' && (
        <ProjectMonitorDrawer
          snapshot={snapshot}
          onClose={() => setActiveModal(null)}
          onCreateProject={async (payload) => {
            await apiCall('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
          }}
          onSwitchProject={async (projectId) => {
            await apiCall('/api/projects/switch', { method: 'POST', body: JSON.stringify({ projectId }) });
          }}
          onArchiveProject={async (id, archived) => {
            await apiCall(`/api/projects/${encodeURIComponent(id)}/archive`, {
              method: 'POST',
              body: JSON.stringify({ archived }),
            });
          }}
          onToast={showToast}
        />
      )}

      {(activeModal === 'customize' || activeModal === 'achievements') && (
        <CustomizeModal
          mode={activeModal}
          snapshot={snapshot}
          loungeStats={loungeStats}
          onClose={() => setActiveModal(null)}
          onUpdateSettings={handleUpdateSettings}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工服饰已更新')}
          onSelectEmployee={(rosterId, boundAgentId) => setSelected({ rosterId, agentId: boundAgentId })}
        />
      )}

      <LoungeTheaterPopup scene={theaterScene} onClose={() => setTheaterScene(null)} />

      {toast && (
        <div
          className="toast-banner"
          role="status"
          style={theaterScene ? { bottom: 324 } : undefined}
        >
          {toast}
        </div>
      )}
    </main>
  );
};
