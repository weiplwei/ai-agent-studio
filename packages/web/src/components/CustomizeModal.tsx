import React, { useEffect, useState } from 'react';
import {
  DEPARTMENTS,
  ENTERTAINMENT_DISCLAIMER,
  type AvatarStyle,
  type BackdropStyle,
  type CrossPetCharacterId,
  type OfficeTheme,
  type RosterEmployee,
  type StudioSettings,
  type StudioSnapshot,
} from '@studio/shared';
import {
  CROSSPET_CATALOG,
  getCrossPetSpriteUrl,
  getOutfitsForCrossPet,
  resolveCrossPetBaseUrl,
} from '../studio/crosspet-sprites.js';
import {
  computeLoungeAchievements,
  loadLoungeStats,
  type LoungeAnticStats,
} from '../studio/lounge-antics.js';

interface CustomizeModalProps {
  mode: 'customize' | 'achievements';
  snapshot: StudioSnapshot;
  loungeStats?: LoungeAnticStats;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => Promise<void>;
  onCustomizeRoster: (
    id: string,
    patch: Partial<Pick<RosterEmployee, 'appearance'>>,
  ) => Promise<void>;
  onSelectEmployee: (rosterId: string, boundAgentId: string | null) => void;
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  mode,
  snapshot,
  loungeStats,
  onClose,
  onUpdateSettings,
  onCustomizeRoster,
  onSelectEmployee,
}) => {
  const { settings, roster, achievements } = snapshot;
  const [stickerDirDraft, setStickerDirDraft] = useState(settings.loungeStickerDir ?? '');
  const [stickerStatus, setStickerStatus] = useState<{
    dir: string;
    exists: boolean;
    count: number;
  } | null>(null);

  useEffect(() => {
    setStickerDirDraft(settings.loungeStickerDir ?? '');
  }, [settings.loungeStickerDir]);

  useEffect(() => {
    if (mode !== 'customize') return;
    let cancelled = false;
    const base = resolveCrossPetBaseUrl();
    const url = `${base}/api/lounge-stickers`;
    window
      .fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { dir?: string; exists?: boolean; files?: unknown[] } | null) => {
        if (cancelled || !data) return;
        setStickerStatus({
          dir: data.dir ?? '',
          exists: Boolean(data.exists),
          count: Array.isArray(data.files) ? data.files.length : 0,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, settings.loungeStickerDir]);

  const allAchievements =
    mode === 'achievements'
      ? [...achievements, ...computeLoungeAchievements(loungeStats ?? loadLoungeStats())]
      : achievements;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-card" onClick={(e) => e.stopPropagation()} aria-label={mode === 'achievements' ? '工作室成就' : '装扮与员工'}>
        <div className="panel-header">
          <h3 className="panel-title">
            {mode === 'achievements' ? '🏆 工作室成就与里程碑' : '🎨 工作室装扮与员工服饰切换'}
          </h3>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ 关闭
          </button>
        </div>

        <div className="panel-body">
          {mode === 'achievements' ? (
            <>
              <div className="cozy-card" style={{ background: '#F7F1E3', fontSize: 12 }}>
                {ENTERTAINMENT_DISCLAIMER}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                {allAchievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="cozy-card"
                    style={{
                      background: ach.unlocked ? '#EBF7F1' : '#FBF7F0',
                      borderColor: ach.unlocked ? '#4EA885' : '#E6D3bd',
                    }}
                  >
                    <div style={{ fontSize: 22 }}>{ach.icon}</div>
                    <div style={{ fontWeight: 800, fontSize: 13, marginTop: 4 }}>
                      {ach.title} {ach.unlocked ? '· 已解锁' : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>{ach.description}</div>
                    <div style={{ fontSize: 11, marginTop: 6, fontWeight: 700 }}>
                      进度：{ach.progress} / {ach.target}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="cozy-card">
                <h4>角色形象风格</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  {([
                    ['crosspet', '🐱 CrossPet 角色立绘 (CC BY-NC-SA 4.0)'],
                    ['chibi_vector', '🎨 矢量 Q版小人'],
                  ] as Array<[AvatarStyle, string]>).map(([styleId, label]) => (
                    <button
                      key={styleId}
                      type="button"
                      className={`cozy-btn ${settings.avatarStyle === styleId ? 'primary' : ''}`}
                      onClick={() => onUpdateSettings({ avatarStyle: styleId })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 6 }}>
                  完整收录开源项目 lokicorvus/crosspet 全部角色立绘与换装，遵循 CC BY-NC-SA 4.0（署名 · 非商业性使用 · 相同方式共享）。
                </div>
              </div>

              <div className="cozy-card">
                <h4>场景画风与主题装饰</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                  {([
                    ['illustrated', '✨ 精装手绘工作室 (Nano Banana)'],
                    ['procedural', '🪵 经典矢量工作室'],
                  ] as Array<[BackdropStyle, string]>).map(([styleId, label]) => {
                    const active = (settings.backdropStyle ?? 'illustrated') === styleId;
                    return (
                      <button
                        key={styleId}
                        type="button"
                        className={`cozy-btn ${active ? 'primary' : ''}`}
                        onClick={() => onUpdateSettings({ backdropStyle: styleId })}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  {([
                    ['warm_oak', '🪵 暖橡木工坊'],
                    ['mint_studio', '🌿 薄荷森系室'],
                    ['sunset_loft', '🌇 落日砖墙阁楼'],
                  ] as Array<[OfficeTheme, string]>).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`cozy-btn ${settings.officeTheme === id ? 'primary' : ''}`}
                      onClick={() => onUpdateSettings({ officeTheme: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', marginTop: 10 }}>
                  <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={settings.showDecorProps}
                      onChange={(e) => onUpdateSettings({ showDecorProps: e.target.checked })}
                    />
                    显示绿植、街机与窗户装饰
                  </label>

                  <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={settings.showPet}
                      onChange={(e) => onUpdateSettings({ showPet: e.target.checked })}
                    />
                    显示工作室吉祥物「Mochi 小柴」
                  </label>
                </div>
              </div>

              <div className="cozy-card">
                <h4>🎬 本地休息区表情包剧场</h4>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                  触发休息区敲打、鞭策、泡面舞或点名时，优先从你本机的表情素材文件夹弹出剧场动图（仅本地读取，不上传或打包进开源包）。
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <input
                    className="cozy-input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder="默认自动检测：~/Pictures/AI Agent（留空即可）"
                    value={stickerDirDraft}
                    onChange={(e) => setStickerDirDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="cozy-btn primary"
                    onClick={() => void onUpdateSettings({ loungeStickerDir: stickerDirDraft.trim() })}
                  >
                    💾 保存路径
                  </button>
                </div>
                <div style={{ fontSize: 11, marginTop: 6, color: stickerStatus?.exists && stickerStatus.count > 0 ? '#2F6653' : 'var(--ink-muted)' }}>
                  {stickerStatus
                    ? stickerStatus.exists && stickerStatus.count > 0
                      ? `✅ 已检测到 ${stickerStatus.count} 个本地素材 (${stickerStatus.dir})`
                      : `当前目录暂无可用图片素材 (${stickerStatus.dir})，将自动使用内置 CrossPet 剧场卡片`
                    : '正在检查本地素材目录…'}
                </div>
              </div>

              <div className="cozy-card">
                <h4>常驻员工名册与服饰切换</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))', gap: 10 }}>
                  {roster.map((emp) => {
                    const currentSkin = emp.appearance.crosspetId ?? 'doubao';
                    const ownOutfits = getOutfitsForCrossPet(currentSkin);
                    const isTopExec = emp.id === 'emp-gm';
                    return (
                      <div
                        key={emp.id}
                        className="cozy-card"
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          background: isTopExec ? '#FFF9EC' : '#FFFDF9',
                          borderColor: isTopExec ? '#E9A83B' : undefined,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {settings.avatarStyle === 'crosspet' && (
                              <img
                                src={getCrossPetSpriteUrl(currentSkin, 'idle')}
                                alt={emp.name}
                                style={{ width: 38, height: 38, objectFit: 'contain', borderRadius: 8, background: '#FAF2E4', border: '1px solid #DFCBB2' }}
                              />
                            )}
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                <span>{emp.name}</span>
                                {emp.rankBadge && (
                                  <span className={`status-badge ${isTopExec ? 'amber' : ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                                    {emp.rankBadge}
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                                {DEPARTMENTS[emp.department].name} · {emp.roleTitle}
                              </div>
                              {emp.reportsTo && (
                                <div style={{ fontSize: 10, color: '#8F5C0C' }}>
                                  上级：{emp.reportsTo}
                                </div>
                              )}
                              {emp.capabilityBasis && (
                                <div style={{ fontSize: 10, color: '#5C768D', marginTop: 1 }}>
                                  分工依据：{emp.capabilityBasis}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className={`status-badge ${emp.boundAgentId ? 'sage' : ''}`}>
                            {emp.boundAgentId ? '在岗' : '空闲'}
                          </span>
                        </div>

                        {ownOutfits.length > 1 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: 'var(--ink-muted)', marginRight: 2 }}>服饰：</span>
                            {ownOutfits.map((outfit) => (
                              <button
                                key={outfit.id}
                                type="button"
                                className={`cozy-btn ${currentSkin === outfit.id ? 'primary' : ''}`}
                                style={{ padding: '2px 8px', fontSize: 11, borderRadius: 8 }}
                                onClick={() =>
                                  void onCustomizeRoster(emp.id, {
                                    appearance: { ...emp.appearance, crosspetId: outfit.id },
                                  })
                                }
                              >
                                {outfit.shortLabel}
                              </button>
                            ))}
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 'auto' }}>
                          <span style={{ fontSize: 11, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>换装：</span>
                          <select
                            className="cozy-select"
                            aria-label={`${emp.name} 角色服饰`}
                            style={{ flex: 1, fontSize: 11, padding: '4px 6px', minWidth: 0 }}
                            value={currentSkin}
                            onChange={(e) =>
                              void onCustomizeRoster(emp.id, {
                                appearance: {
                                  ...emp.appearance,
                                  crosspetId: e.target.value as CrossPetCharacterId,
                                },
                              })
                            }
                          >
                            {CROSSPET_CATALOG.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="cozy-btn"
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() => {
                              onClose();
                              onSelectEmployee(emp.id, emp.boundAgentId);
                            }}
                          >
                            详情
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
