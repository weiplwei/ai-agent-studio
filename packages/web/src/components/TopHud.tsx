import React, { useEffect, useRef, useState } from 'react';
import type {
  BackdropStyle,
  DayNightMode,
  FestivalMode,
  OfficeTheme,
  SceneMode,
  StudioLanguage,
  StudioSettings,
  StudioSnapshot,
  WeatherMode,
} from '@studio/shared';
import {
  FESTIVAL_CATALOG,
  FESTIVAL_ORDER,
  getFestivalGreeting,
  getFestivalLabel,
  resolveActiveFestival,
} from '../studio/festivals.js';
import { useStudioLang } from '../studio/i18n.js';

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
  const { lang, isEn, t } = useStudioLang();
  const { settings, metrics, projects, activeProjectId, isDemo } = snapshot;
  const visibleProjects = projects.filter((p) => !p.archived);
  const [menuOpen, setMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const weatherShort = isEn
    ? ({ clear: 'Clear', sakura: 'Sakura', rain: 'Rain', snow: 'Snow' } as Record<WeatherMode, string>)[
        settings.weather
      ]
    : WEATHER_CHIP[settings.weather].split(' ')[1];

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
          <span>{t('AI Agent Studio · 反重力版', 'AI Agent Studio · Antigravity')}</span>
        </div>

        <span className={`status-badge ${connected ? 'sage' : 'coral'}`}>
          <span className={`status-dot ${connected ? 'live' : 'offline'}`} />
          {connected ? t('实时同步', 'Live Sync') : t('重连中', 'Reconnecting')}
        </span>

        <select
          className="cozy-select"
          aria-label={t('切换项目', 'Switch project')}
          value={activeProjectId ?? ''}
          onChange={(e) => onSwitchProject(e.target.value || null)}
        >
          <option value="">{t('全部项目', 'All Projects')}</option>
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
            title={t('点击居中定位活跃员工（快捷键 F）', 'Click to focus active agent (Shortcut: F)')}
          >
            ⚡ {t('活跃员工', 'Active')} {metrics.activeAgentsCount}
          </button>
        ) : (
          <span className="status-badge sage">
            {t('活跃员工', 'Active')} {metrics.activeAgentsCount}
          </span>
        )}
        {metrics.attentionRequiredCount > 0 && (
          <button
            type="button"
            className="status-badge amber"
            style={{ cursor: 'pointer', border: 'none' }}
            onClick={onOpenAttention}
            title={t('点击查看待授权提醒或异常日志', 'View pending approvals or error alerts')}
          >
            ⚠ {t('待处理', 'Attention')} {metrics.attentionRequiredCount}
          </button>
        )}
      </div>

      <div className="hud-pill-group" ref={popoverRef} style={{ position: 'relative' }}>
        <button
          type="button"
          className={`cozy-btn ${!isDemo ? 'primary' : ''}`}
          onClick={() => onToggleMode('live')}
          title={t('仅显示真实 Antigravity 会话与 Hook 数据', 'Show real Antigravity sessions and hook events only')}
        >
          {t('实况', 'Live')}
        </button>
        <button
          type="button"
          className={`cozy-btn ${isDemo ? 'coral' : ''}`}
          onClick={() => onToggleMode('demo')}
          title={t('使用完全隔离的本地模拟剧本预览工作室动画', 'Preview studio animations in an isolated local sandbox')}
        >
          {t('演示', 'Demo')}
        </button>

        <button
          type="button"
          className="cozy-btn"
          aria-label={t('切换到英文界面', 'Switch to Chinese')}
          onClick={() => onUpdateSettings({ language: isEn ? 'zh' : 'en' })}
          title={t('切换语言（中文 / English）', 'Switch Language (中文 / English)')}
        >
          🌐 {isEn ? '中文' : 'EN'}
        </button>

        {(() => {
          const activeFest = resolveActiveFestival(settings.festivalMode);
          if (!activeFest) return null;
          return (
            <button
              type="button"
              className="cozy-btn festival-chip"
              onClick={() => setMenuOpen((o) => !o)}
              title={t('节日装扮已启用 · 点击可切换或预览其他节日', 'Festival decor active · Click to switch or preview festivals')}
            >
              <span>{activeFest.icon}</span>
              <span>{getFestivalGreeting(activeFest, lang)}</span>
            </button>
          );
        })()}

        <button
          type="button"
          className={`cozy-btn ${menuOpen ? 'active' : ''}`}
          onClick={() => setMenuOpen((o) => !o)}
          title={t('切换工作室场景、昼夜、天气与性能偏好', 'Scene, lighting, weather & performance settings')}
        >
          <span>{TIME_ICON[settings.dayNightMode]}</span>
          <span>{weatherShort}</span>
          <span style={{ opacity: 0.7 }}>· 🎛️</span>
        </button>

        <button
          type="button"
          className="cozy-btn"
          aria-label={settings.muted ? t('取消静音', 'Unmute') : t('静音', 'Mute')}
          onClick={() => onUpdateSettings({ muted: !settings.muted })}
          title={settings.muted ? t('点击开启音效', 'Click to enable audio') : t('点击静音', 'Click to mute')}
        >
          {settings.muted ? '🔇' : '🔔'}
        </button>

        {menuOpen && (
          <div className="top-settings-popover" role="dialog" aria-label={t('场景与环境设置', 'Scene & environment settings')}>
            <div className="popover-section-label">{t('界面语言 / Language', 'Language / 语言')}</div>
            <div className="popover-chip-row">
              {([
                ['zh', '🇨🇳 简体中文'],
                ['en', '🌐 English'],
              ] as Array<[StudioLanguage, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`cozy-btn ${lang === id ? 'primary' : ''}`}
                  onClick={() => onUpdateSettings({ language: id })}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="popover-section-label">{t('工作室场景', 'Studio Scene')}</div>
            <div className="popover-chip-row">
              {([
                ['dollhouse', t('✨ 星愿浮岛', '✨ Starlight Dollhouse')],
                ['isometric', t('🏡 2.5D 等距视角', '🏡 2.5D Isometric')],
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
                <div className="popover-section-label">{t('等距画风与主题', 'Isometric Style & Theme')}</div>
                <div className="popover-chip-row">
                  {([
                    ['illustrated', t('✨ 手绘 2.7K', '✨ Illustrated 2.7K')],
                    ['procedural', t('🪵 经典矢量', '🪵 Classic Vector')],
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
                    ['warm_oak', t('🪵 暖橡木', '🪵 Warm Oak')],
                    ['mint_studio', t('🌿 薄荷森', '🌿 Mint Studio')],
                    ['sunset_loft', t('🌇 落日阁', '🌇 Sunset Loft')],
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

            <div className="popover-section-label">{t('昼夜光照', 'Day / Night Lighting')}</div>
            <div className="popover-chip-row">
              {([
                ['auto', t('自动', 'Auto')],
                ['morning', t('清晨', 'Morning')],
                ['day', t('白昼', 'Day')],
                ['sunset', t('傍晚', 'Sunset')],
                ['night', t('夜晚', 'Night')],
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

            <div className="popover-section-label">{t('窗外天气', 'Weather')}</div>
            <div className="popover-chip-row">
              {([
                ['clear', t('☀️ 晴朗', '☀️ Clear')],
                ['rain', t('🌧️ 细雨', '🌧️ Rain')],
                ['snow', t('❄️ 初雪', '❄️ Snow')],
                ['sakura', t('🌸 樱吹雪', '🌸 Sakura')],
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

            <div className="popover-section-label">{t('🎉 节日装扮 (零 Token)', '🎉 Festival Decor (0 Token)')}</div>
            <div className="popover-chip-row">
              {([
                ['auto', t('✨ 自动', '✨ Auto')],
                ['off', t('关闭', 'Off')],
                ...FESTIVAL_ORDER.map(
                  (fid): [FestivalMode, string] => [
                    fid,
                    `${FESTIVAL_CATALOG[fid].icon} ${getFestivalLabel(FESTIVAL_CATALOG[fid], lang)}`,
                  ],
                ),
              ] as Array<[FestivalMode, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`cozy-btn ${(settings.festivalMode ?? 'auto') === id ? 'primary' : ''}`}
                  onClick={() => onUpdateSettings({ festivalMode: id })}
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
                {t('省电 (24FPS)', 'Eco (24FPS)')}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                />
                {t('减少动效', 'Reduced Motion')}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!settings.muted}
                  onChange={(e) => onUpdateSettings({ muted: !e.target.checked })}
                />
                {t('音效', 'Audio')}
              </label>
            </div>
          </div>
        )}
      </div>

      {isDemo && (
        <div style={{ flexBasis: '100%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
          <div className="demo-banner" role="status">
            <span>
              {t(
                '🎭 演示模式 (DEMO DATA) — 角色行为仅用于预览，与真实 Antigravity 数据完全隔离',
                '🎭 Demo Mode — Simulated preview completely isolated from live Antigravity data',
              )}
            </span>
            <button
              type="button"
              className="cozy-btn"
              style={{ padding: '2px 10px', fontSize: 11 }}
              onClick={() => onToggleMode('live')}
            >
              {t('退出演示', 'Exit Demo')}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
