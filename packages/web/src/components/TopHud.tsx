import React from 'react';
import type { DayNightMode, StudioSettings, StudioSnapshot, WeatherMode } from '@studio/shared';

interface TopHudProps {
  snapshot: StudioSnapshot;
  connected: boolean;
  onSwitchProject: (projectId: string | null) => void;
  onToggleMode: (mode: 'live' | 'demo') => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  snapshot,
  connected,
  onSwitchProject,
  onToggleMode,
  onUpdateSettings,
}) => {
  const { settings, metrics, projects, activeProjectId, isDemo } = snapshot;
  const visibleProjects = projects.filter((p) => !p.archived);

  return (
    <header className="hud-top">
      <div className="hud-pill-group">
        <div className="brand-badge">
          <span className="brand-logo">🏡</span>
          <span>AI Agent Studio · 反重力版</span>
        </div>

        <span className={`status-badge ${connected ? 'sage' : 'coral'}`}>
          <span className={`status-dot ${connected ? 'live' : 'offline'}`} />
          {connected ? '实时已连接' : '重连中'}
        </span>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ color: 'var(--ink-muted)', fontWeight: 700 }}>项目</span>
          <select
            className="cozy-select"
            aria-label="切换项目"
            value={activeProjectId ?? ''}
            onChange={(e) => onSwitchProject(e.target.value || null)}
          >
            <option value="">全部项目视图</option>
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <span className="status-badge sage">
          活跃员工 {metrics.activeAgentsCount}
        </span>
        {metrics.attentionRequiredCount > 0 && (
          <span className="status-badge amber">
            ⚠ 待处理 {metrics.attentionRequiredCount}
          </span>
        )}
      </div>

      <div className="hud-pill-group">
        <button
          type="button"
          className={`cozy-btn ${!isDemo ? 'primary' : ''}`}
          onClick={() => onToggleMode('live')}
          title="仅显示真实 Antigravity 会话与 Hook 数据"
        >
          真实运行
        </button>
        <button
          type="button"
          className={`cozy-btn ${isDemo ? 'coral' : ''}`}
          onClick={() => onToggleMode('demo')}
          title="使用完全隔离的本地模拟剧本预览工作室动画"
        >
          演示模式
        </button>

        <select
          className="cozy-select"
          aria-label="昼夜光照"
          value={settings.dayNightMode}
          onChange={(e) => onUpdateSettings({ dayNightMode: e.target.value as DayNightMode })}
        >
          <option value="auto">🕒 自动昼夜</option>
          <option value="morning">🌅 清晨</option>
          <option value="day">☀️ 白昼</option>
          <option value="sunset">🌇 傍晚</option>
          <option value="night">🌙 夜间</option>
        </select>

        <select
          className="cozy-select"
          aria-label="窗外天气"
          value={settings.weather}
          onChange={(e) => onUpdateSettings({ weather: e.target.value as WeatherMode })}
        >
          <option value="clear">🌤️ 晴朗</option>
          <option value="sakura">🌸 樱吹雪</option>
          <option value="rain">🌧️ 细雨</option>
          <option value="snow">❄️ 初雪</option>
        </select>

        <button
          type="button"
          className={`cozy-btn ${settings.lowPerformanceMode ? 'active' : ''}`}
          onClick={() => onUpdateSettings({ lowPerformanceMode: !settings.lowPerformanceMode })}
          title="限制帧率为 24FPS 并关闭氛围粒子"
        >
          {settings.lowPerformanceMode ? '🍃 省电开' : '🍃 流畅'}
        </button>

        <button
          type="button"
          className={`cozy-btn ${settings.reducedMotion ? 'active' : ''}`}
          onClick={() => onUpdateSettings({ reducedMotion: !settings.reducedMotion })}
          title="减少角色弹跳与动画"
        >
          {settings.reducedMotion ? '🧘 减动效' : '✨ 动效'}
        </button>

        <button
          type="button"
          className="cozy-btn"
          onClick={() => onUpdateSettings({ muted: !settings.muted })}
          title="切换提示音"
        >
          {settings.muted ? '🔇 静音' : '🔔 有声'}
        </button>
      </div>
      {isDemo && (
        <div style={{ flexBasis: '100%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
          <div className="demo-banner" role="status">
            <span>🎭 演示模式 (DEMO DATA) — 角色行为仅用于预览，与真实 Antigravity 数据完全隔离</span>
            <button
              type="button"
              className="cozy-btn"
              style={{ padding: '2px 10px', fontSize: 11 }}
              onClick={() => onToggleMode('live')}
            >
              退出演示
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
