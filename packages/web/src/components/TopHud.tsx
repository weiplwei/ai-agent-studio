import React, { useEffect, useRef, useState } from 'react';
import type {
  BackdropStyle,
  DayNightMode,
  OfficeTheme,
  SceneMode,
  StudioSettings,
  StudioSnapshot,
  WeatherMode,
} from '@studio/shared';

interface TopHudProps {
  snapshot: StudioSnapshot;
  connected: boolean;
  onSwitchProject: (projectId: string | null) => void;
  onToggleMode: (mode: 'live' | 'demo') => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onOpenAttention?: () => void;
  onFocusLive?: () => void;
}

const WEATHER_CHIP: Record<WeatherMode, string> = {
  clear: '☀️ 晴朗',
  sakura: '🌸 樱吹雪',
  rain: '🌧️ 细雨',
  snow: '❄️ 初雪',
};

const TIME_ICON: Record<DayNightMode, string> = {
  auto: '🌓',
  morning: '🌅',
  day: '☀️',
  sunset: '🌇',
  night: '🌙',
};

export const TopHud: React.FC<TopHudProps> = ({
  snapshot,
  connected,
  onSwitchProject,
  onToggleMode,
  onUpdateSettings,
  onOpenAttention,
  onFocusLive,
}) => {
  const { settings, metrics, projects, activeProjectId, isDemo } = snapshot;
  const visibleProjects = projects.filter((p) => !p.archived);
  const [menuOpen, setMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activeScene: SceneMode = settings.sceneMode ?? 'isometric';
  const activeBackdrop: BackdropStyle = settings.backdropStyle ?? 'illustrated';

  return (
    <header className="hud-top">
      <div className="hud-pill-group">
        <div className="brand-badge">
          <span className="brand-logo">{activeScene === 'dollhouse' ? '✨' : '🏡'}</span>
          <span>AI Agent Studio · 反重力版</span>
        </div>

        <span className={`status-badge ${connected ? 'sage' : 'coral'}`}>
          <span className={`status-dot ${connected ? 'live' : 'offline'}`} />
          {connected ? '实时同步' : '重连中'}
        </span>

        <select
          className="cozy-select"
          aria-label="切换项目"
          value={activeProjectId ?? ''}
          onChange={(e) => onSwitchProject(e.target.value || null)}
        >
          <option value="">全部项目</option>
          {visibleProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {metrics.activeAgentsCount > 0 && onFocusLive ? (
          <button
            type="button"
            className="status-badge sage"
            style={{ cursor: 'pointer', border: 'none' }}
            onClick={onFocusLive}
            title="点击居中定位活跃员工（快捷键 F）"
          >
            ⚡ 活跃员工 {metrics.activeAgentsCount}
          </button>
        ) : (
          <span className="status-badge sage">
            活跃员工 {metrics.activeAgentsCount}
          </span>
        )}
        {metrics.attentionRequiredCount > 0 && (
          <button
            type="button"
            className="status-badge amber"
            style={{ cursor: 'pointer', border: 'none' }}
            onClick={onOpenAttention}
            title="点击查看待授权提醒或异常日志"
          >
            ⚠ 待处理 {metrics.attentionRequiredCount}
          </button>
        )}
      </div>

      <div className="hud-pill-group" ref={popoverRef} style={{ position: 'relative' }}>
        <button
          type="button"
          className={`cozy-btn ${!isDemo ? 'primary' : ''}`}
          onClick={() => onToggleMode('live')}
          title="仅显示真实 Antigravity 会话与 Hook 数据"
        >
          实况
        </button>
        <button
          type="button"
          className={`cozy-btn ${isDemo ? 'coral' : ''}`}
          onClick={() => onToggleMode('demo')}
          title="使用完全隔离的本地模拟剧本预览工作室动画"
        >
          演示
        </button>

        <button
          type="button"
          className={`cozy-btn ${menuOpen ? 'active' : ''}`}
          onClick={() => setMenuOpen((o) => !o)}
          title="切换工作室场景、昼夜、天气与性能偏好"
        >
          <span>{TIME_ICON[settings.dayNightMode]}</span>
          <span>{WEATHER_CHIP[settings.weather].split(' ')[1]}</span>
          <span style={{ opacity: 0.7 }}>· 🎛️</span>
        </button>

        <button
          type="button"
          className="cozy-btn"
          aria-label={settings.muted ? '取消静音' : '静音'}
          onClick={() => onUpdateSettings({ muted: !settings.muted })}
          title={settings.muted ? '点击开启音效' : '点击静音'}
        >
          {settings.muted ? '🔇' : '🔔'}
        </button>

        {menuOpen && (
          <div className="top-settings-popover" role="dialog" aria-label="场景与环境设置">
            <div className="popover-section-label">工作室场景</div>
            <div className="popover-chip-row">
              {([
                ['dollhouse', '✨ 星愿浮岛'],
                ['isometric', '🏡 2.5D 等距视角'],
              ] as Array<[SceneMode, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`cozy-btn ${activeScene === id ? 'primary' : ''}`}
                  onClick={() => onUpdateSettings({ sceneMode: id })}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeScene === 'isometric' && (
              <>
                <div className="popover-section-label">等距画风与主题</div>
                <div className="popover-chip-row">
                  {([
                    ['illustrated', '✨ 手绘 2.7K'],
                    ['procedural', '🪵 经典矢量'],
                  ] as Array<[BackdropStyle, string]>).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`cozy-btn ${activeBackdrop === id ? 'primary' : ''}`}
                      onClick={() => onUpdateSettings({ backdropStyle: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="popover-chip-row">
                  {([
                    ['warm_oak', '🪵 暖橡木'],
                    ['mint_studio', '🌿 薄荷森'],
                    ['sunset_loft', '🌇 落日阁'],
                  ] as Array<[OfficeTheme, string]>).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`cozy-btn ${settings.officeTheme === id ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ officeTheme: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="popover-section-label">昼夜光照</div>
            <div className="popover-chip-row">
              {([
                ['auto', '自动'],
                ['morning', '清晨'],
                ['day', '白昼'],
                ['sunset', '傍晚'],
                ['night', '夜晚'],
              ] as Array<[DayNightMode, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`cozy-btn ${settings.dayNightMode === id ? 'primary' : ''}`}
                  onClick={() => onUpdateSettings({ dayNightMode: id })}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="popover-section-label">窗外天气</div>
            <div className="popover-chip-row">
              {([
                ['clear', '☀️ 晴朗'],
                ['rain', '🌧️ 细雨'],
                ['snow', '❄️ 初雪'],
                ['sakura', '🌸 樱吹雪'],
              ] as Array<[WeatherMode, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`cozy-btn ${settings.weather === id ? 'primary' : ''}`}
                  onClick={() => onUpdateSettings({ weather: id })}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="popover-toggle-row">
              <label>
                <input
                  type="checkbox"
                  checked={settings.lowPerformanceMode}
                  onChange={(e) => onUpdateSettings({ lowPerformanceMode: e.target.checked })}
                />
                省电 (24FPS)
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                />
                减少动效
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!settings.muted}
                  onChange={(e) => onUpdateSettings({ muted: !e.target.checked })}
                />
                音效
              </label>
            </div>
          </div>
        )}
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
