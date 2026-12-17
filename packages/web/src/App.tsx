import React, { useEffect, useState } from 'react';
import type { StudioSettings } from '@studio/shared';
import { StudioCanvas, type SelectedEntity } from './studio/StudioCanvas.js';
import { studioAudio } from './studio/audio.js';
import { useStudioConnection } from './hooks/useStudioConnection.js';
import { TopHud } from './components/TopHud.js';
import { BottomDock, type ActiveModal } from './components/BottomDock.js';
import { EmployeeDrawer } from './components/EmployeeDrawer.js';
import { BossOfficeModal } from './components/BossOfficeModal.js';
import { ProjectMonitorDrawer } from './components/ProjectMonitorDrawer.js';
import { CustomizeModal } from './components/CustomizeModal.js';

export const App: React.FC = () => {
  const { snapshot, connected, error, mcpState, refresh, apiCall } = useStudioConnection();
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [showLegend, setShowLegend] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (snapshot) {
      studioAudio.setMuted(snapshot.settings.muted);
    }
  }, [snapshot?.settings.muted]);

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
            <span style={{ color: '#2F6653', fontWeight: 700 }}>● 绿圈</span>=真实运行 · <span style={{ color: '#B87314', fontWeight: 700 }}>● 琥珀圈</span>=演示运行 · 无圈=休息待命
          </div>
        </div>
      )}

      <BottomDock
        activeModal={activeModal}
        attentionCount={snapshot.metrics.attentionRequiredCount}
        isDemo={snapshot.isDemo}
        onOpenModal={setActiveModal}
        onResetCamera={() => setResetCameraSeq((n) => n + 1)}
        onTriggerDemo={async (kind) => {
          await apiCall('/api/demo/trigger', { method: 'POST', body: JSON.stringify({ kind }) });
        }}
      />

      {selected && (
        <EmployeeDrawer
          selected={selected}
          snapshot={snapshot}
          onClose={() => setSelected(null)}
          onSelectAgent={(agentId) => {
            const ag = snapshot.agents.find((a) => a.id === agentId);
            setSelected({ rosterId: ag?.rosterEmployeeId ?? null, agentId });
          }}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工外观与档案已更新')}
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
          onClose={() => setActiveModal(null)}
          onUpdateSettings={handleUpdateSettings}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工服饰已更新')}
          onSelectEmployee={(rosterId, boundAgentId) => setSelected({ rosterId, agentId: boundAgentId })}
        />
      )}

      {toast && (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      )}
    </main>
  );
};
