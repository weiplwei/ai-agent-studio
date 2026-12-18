import React, { useEffect, useState } from 'react';
import type { StudioSettings } from '@studio/shared';
import {
  StudioCanvas,
  type CameraCommand,
  type ClubCommandKind,
  type IdleActorSelection,
  type SelectedEntity,
} from './studio/StudioCanvas.js';
import type { ClubAttendanceMode } from './studio/dollhouse-scene.js';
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
  const [clubCommand, setClubCommand] = useState<{
    seq: number;
    kind: ClubCommandKind;
    targetKey?: string;
  } | null>(null);
  const [clubAttendance, setClubAttendance] = useState<ClubAttendanceMode>('auto');
  const [loungeStats, setLoungeStats] = useState<LoungeAnticStats>(() => loadLoungeStats());
  const [theaterScene, setTheaterScene] = useState<LoungeTheaterScene | null>(null);
  const theaterSeqRef = React.useRef(0);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [activeFloor, setActiveFloor] = useState<-1 | 0 | 1 | 2 | 3>(0);
  const [zoomPct, setZoomPct] = useState(78);
  const [showLegend, setShowLegend] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  const issueCameraCommand = (kind: CameraCommand['kind'], floor?: -1 | 0 | 1 | 2 | 3) => {
    if (kind === 'floor' && floor !== undefined) setActiveFloor(floor);
    if (kind === 'reset') setActiveFloor(0);
    setCameraCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, floor }));
  };

  const triggerLoungeAction = (kind: LoungeActionKind, targetKey?: string) => {
    setAnticCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, targetKey }));
  };

  const triggerClubAction = (kind: ClubCommandKind, targetKey?: string) => {
    setClubCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, targetKey }));
  };

  const callAllToClub = () => {
    triggerClubAction('call_all');
    issueCameraCommand('floor', -1);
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
    if (patch.sceneMode && patch.sceneMode !== 'dollhouse') {
      setActiveFloor(0);
    }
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
        cameraCommand={cameraCommand}
        activeFloor={activeFloor}
        onRequestFloor={(fl) => issueCameraCommand('floor', fl)}
        onZoomChange={setZoomPct}
        anticCommand={anticCommand}
        clubCommand={clubCommand}
        onIdleSelect={setLoungeTarget}
        onClubEvent={(msg) => showToast(msg)}
        onClubAttendanceChange={setClubAttendance}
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
            <span><strong>操作提示：</strong>拖动抓小人 · 点空白拖视角 · 滚轮缩放</span>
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
            <span style={{ color: '#2F6653', fontWeight: 700 }}>● 绿圈</span>=真实运行 · <span style={{ color: '#B87314', fontWeight: 700 }}>● 琥珀圈</span>=演示运行 · 点击或拎起休息员工可互动
          </div>
        </div>
      )}

      {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && (
        <nav className="floor-nav-pill" aria-label="浮岛楼层导航">
          {([
            [0, '🏛️', '整栋浮岛全览'],
            [3, '3F', '3F 架构 / HQ / 情报'],
            [2, '2F', '2F 设计 / 开发 / 文档'],
            [1, '1F', '1F 测试 / 休息区 / 草坪'],
            [-1, '🎮', 'B1 潮玩会所（电竞/乒乓/台球/健身）'],
          ] as Array<[-1 | 0 | 1 | 2 | 3, string, string]>).map(([fl, label, tip]) => (
            <button
              key={fl}
              type="button"
              title={tip}
              className={`cozy-btn ${activeFloor === fl ? 'primary' : ''}`}
              style={{ padding: '5px 8px', justifyContent: 'center' }}
              onClick={() => issueCameraCommand('floor', fl)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            title="一键呼叫全部空闲员工来 B1 潮玩会所团建！"
            className={`cozy-btn ${clubAttendance === 'all' && activeFloor === -1 ? 'coral' : ''}`}
            style={{ padding: '5px 8px', justifyContent: 'center' }}
            onClick={callAllToClub}
          >
            🎉
          </button>
        </nav>
      )}

      <div className="zoom-pill" aria-label="缩放控制">
        <button
          type="button"
          className="cozy-btn"
          style={{ padding: '3px 8px' }}
          aria-label="缩小"
          onClick={() => issueCameraCommand('zoom_out')}
        >
          －
        </button>
        <span style={{ fontSize: 11, fontWeight: 800, minWidth: 38, textAlign: 'center' }}>
          {zoomPct}%
        </span>
        <button
          type="button"
          className="cozy-btn"
          style={{ padding: '3px 8px' }}
          aria-label="放大"
          onClick={() => issueCameraCommand('zoom_in')}
        >
          ＋
        </button>
      </div>

      {loungeTarget && !selected && (
        <div className="lounge-action-bar" role="toolbar" aria-label="休息区互动">
          <span className="lounge-target-pill">
            {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === -1
              ? '🎮 潮玩对局：'
              : loungeTarget.phase === 'slacking'
                ? '🐟 抓到摸鱼：'
                : '🧋 休息待命：'}
            <strong>{loungeTarget.name}</strong>
          </span>
          {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === -1 ? (
            <>
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerClubAction('cheer', loungeTarget.key)}
              >
                🔥 为 {loungeTarget.name} 加油 (+2分)
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('rematch')}
              >
                🎲 换对手开新局
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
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

      {!loungeTarget &&
        !selected &&
        (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
        activeFloor === -1 && (
          <div className="lounge-action-bar" role="toolbar" aria-label="B1 潮玩会所互动">
            <span className="lounge-target-pill">
              🎮 <strong>B1 潮玩会所</strong>（纯本地娱乐 · 0 Token）
            </span>
            <button
              type="button"
              className={`cozy-btn ${clubAttendance === 'all' ? 'primary' : 'coral'}`}
              onClick={() => triggerClubAction('call_all')}
            >
              🎉 全员来B1玩
            </button>
            <button
              type="button"
              className="cozy-btn coral"
              onClick={() => triggerClubAction('cheer')}
            >
              📣 随机加油必杀
            </button>
            <button
              type="button"
              className="cozy-btn"
              onClick={() => triggerClubAction('rematch')}
            >
              🎲 换对手开新局
            </button>
            {clubAttendance !== 'empty' && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('send_home')}
              >
                🧹 清空回主楼
              </button>
            )}
            {clubAttendance !== 'auto' && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('auto_flow')}
              >
                🔄 自由轮换
              </button>
            )}
            {snapshot.metrics.activeAgentsCount > 0 && (
              <button
                type="button"
                className="cozy-btn primary"
                onClick={() => issueCameraCommand('floor', 0)}
              >
                🟢 楼上 {snapshot.metrics.activeAgentsCount} 人真实工作中 · 查看
              </button>
            )}
            <button
              type="button"
              className="cozy-btn"
              onClick={() => issueCameraCommand('floor', 0)}
            >
              🏛️ 回主楼
            </button>
          </div>
        )}

      <BottomDock
        activeModal={activeModal}
        attentionCount={snapshot.metrics.attentionRequiredCount}
        isDemo={snapshot.isDemo}
        onOpenModal={setActiveModal}
        onResetCamera={() => {
          setActiveFloor(0);
          setResetCameraSeq((n) => n + 1);
        }}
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
