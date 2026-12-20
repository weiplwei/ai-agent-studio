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
  CROSSPET_OUTFIT_GROUPS,
  getOutfitsForCrossPet,
} from '../studio/crosspet-sprites.js';
import {
  computeLoungeAchievements,
  loadLoungeStats,
  type LoungeAnticStats,
} from '../studio/lounge-antics.js';
import { SOUVENIR_DEFS } from '../studio/souvenirs.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { CrossPetImg } from './CrossPetImg.js';
import '../styles/wardrobe.css';

interface CustomizeModalProps {
  mode: 'customize' | 'achievements';
  snapshot: StudioSnapshot;
  loungeStats?: LoungeAnticStats;
  souvenirCount?: number;
  queryApi: <T>(path: string) => Promise<T>;
  onClose: () => void;
  onOpenSouvenirs?: () => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => Promise<void>;
  onCustomizeRoster: (
    id: string,
    patch: Partial<Pick<RosterEmployee, 'appearance'>>,
  ) => Promise<boolean>;
  onSelectEmployee: (rosterId: string, boundAgentId: string | null) => void;
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  mode,
  snapshot,
  loungeStats,
  souvenirCount,
  queryApi,
  onClose,
  onOpenSouvenirs,
  onUpdateSettings,
  onCustomizeRoster,
  onSelectEmployee,
}) => {
  const { settings, roster, achievements } = snapshot;
  const [tab, setTab] = useState<'wardrobe' | 'preferences'>('wardrobe');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(roster[0]?.id ?? '');
  const [stickerDirDraft, setStickerDirDraft] = useState(settings.loungeStickerDir ?? '');
  const [stickerStatus, setStickerStatus] = useState<{
    dir: string;
    exists: boolean;
    count: number;
  } | null>(null);

  useEscapeKey(onClose);

  useEffect(() => {
    setStickerDirDraft(settings.loungeStickerDir ?? '');
  }, [settings.loungeStickerDir]);

  useEffect(() => {
    if (mode !== 'customize') return;
    let cancelled = false;
    queryApi<{ dir?: string; exists?: boolean; files?: unknown[] }>('/api/lounge-stickers')
      .then((data) => {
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
  }, [mode, settings.loungeStickerDir, queryApi]);

  const allAchievements =
    mode === 'achievements'
      ? [...achievements, ...computeLoungeAchievements(loungeStats ?? loadLoungeStats(snapshot.isDemo))]
      : achievements;

  if (mode === 'achievements') {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <section
          className="modal-card"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          aria-label="工作室成就"
        >
          <div className="panel-header">
            <h3 className="panel-title">🏆 工作室成就与里程碑</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {onOpenSouvenirs && (
                <button type="button" className="cozy-btn primary" onClick={onOpenSouvenirs}>
                  📖 浮岛纪念册 {typeof souvenirCount === 'number' ? `(${souvenirCount}/${SOUVENIR_DEFS.length})` : ''}
                </button>
              )}
              <button type="button" className="cozy-btn" onClick={onClose}>
                ✕ 关闭
              </button>
            </div>
          </div>

          <div className="panel-body">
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
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                    {ach.description}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 6, fontWeight: 700 }}>
                    进度：{ach.progress} / {ach.target}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const activeAgents = new Map(
    snapshot.agents.filter((a) => a.isLive).map((a) => [a.id, a]),
  );
  const employee = roster.find((r) => r.id === selectedEmpId) ?? roster[0];
  const currentSkin: CrossPetCharacterId = employee?.appearance.crosspetId ?? 'doubao';
  const ownOutfits = employee ? getOutfitsForCrossPet(currentSkin) : [];
  const isTopExec = employee?.id === 'emp-gm';
  const boundAgent = employee?.boundAgentId ? activeAgents.get(employee.boundAgentId) : undefined;

  const equip = (outfitId: CrossPetCharacterId) => {
    if (!employee || currentSkin === outfitId) return;
    void onCustomizeRoster(employee.id, {
      appearance: { ...employee.appearance, crosspetId: outfitId },
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-card wardrobe-modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        aria-label="员工与换装衣橱"
      >
        <div className="panel-header">
          <h3 className="panel-title">👗 员工名册与试衣间</h3>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ 关闭
          </button>
        </div>

        <div className="wardrobe-tabs" role="tablist" aria-label="衣橱分页">
          <button
            type="button"
            role="tab"
            className="wardrobe-tab"
            aria-selected={tab === 'wardrobe'}
            onClick={() => setTab('wardrobe')}
          >
            👗 名册衣橱
          </button>
          <button
            type="button"
            role="tab"
            className="wardrobe-tab"
            aria-selected={tab === 'preferences'}
            onClick={() => setTab('preferences')}
          >
            🏡 场景与偏好
          </button>
        </div>

        <div className="panel-body">
          {tab === 'wardrobe' ? (
            <div className="wardrobe-layout">
              <div className="wardrobe-roster" role="group" aria-label="选择员工">
                {roster.map((item) => {
                  const inst = item.boundAgentId ? activeAgents.get(item.boundAgentId) : undefined;
                  const state = inst ? (inst.isDemo ? 'demo' : 'live') : 'idle';
                  const skin = item.appearance.crosspetId ?? 'doubao';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="wardrobe-emp-btn"
                      aria-pressed={item.id === employee?.id}
                      onClick={() => setSelectedEmpId(item.id)}
                    >
                      <span className="wardrobe-avatar-sm">
                        <CrossPetImg characterId={skin} pose="idle" alt="" />
                      </span>
                      <span className="wardrobe-emp-meta">
                        <strong>{item.name}</strong>
                        <span>{DEPARTMENTS[item.department].name}</span>
                      </span>
                      <span className="wardrobe-dot" data-state={state} title={state === 'live' ? '工作中' : state === 'demo' ? '演示中' : '待命'} />
                    </button>
                  );
                })}
              </div>

              {employee ? (
                <div className="wardrobe-stage">
                  <div
                    className="wardrobe-profile-card"
                    style={isTopExec ? { borderColor: '#E9A83B' } : undefined}
                  >
                    <div className="wardrobe-portrait">
                      <CrossPetImg characterId={currentSkin} pose="idle" alt={employee.name} />
                    </div>
                    <div className="wardrobe-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                          {DEPARTMENTS[employee.department].name} · {employee.roleTitle}
                        </span>
                        {employee.rankBadge && (
                          <span className={`status-badge ${isTopExec ? 'amber' : ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                            {employee.rankBadge}
                          </span>
                        )}
                      </div>
                      <h3>{employee.name}</h3>
                      {employee.reportsTo && (
                        <div style={{ fontSize: 11, color: '#8F5C0C' }}>上级：{employee.reportsTo}</div>
                      )}
                      {employee.capabilityBasis && (
                        <div style={{ fontSize: 11, color: '#5C768D', marginTop: 2 }}>
                          分工依据：{employee.capabilityBasis}
                        </div>
                      )}
                      {boundAgent && (
                        <div style={{ fontSize: 11, color: '#2F6653', marginTop: 3, fontWeight: 700 }}>
                          ● 当前执勤：{boundAgent.modelDisplay}
                        </div>
                      )}
                      <button
                        type="button"
                        className="cozy-btn"
                        style={{ marginTop: 8, padding: '4px 10px', fontSize: 11 }}
                        onClick={() => {
                          onClose();
                          onSelectEmployee(employee.id, employee.boundAgentId);
                        }}
                      >
                        查看员工详情 →
                      </button>
                    </div>
                  </div>

                  <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0 }}>当前角色服饰</h4>
                      <select
                        className="cozy-select"
                        aria-label="跨角色换装"
                        style={{ fontSize: 11, padding: '4px 8px', minWidth: 160 }}
                        value={currentSkin}
                        onChange={(e) => equip(e.target.value as CrossPetCharacterId)}
                      >
                        {CROSSPET_OUTFIT_GROUPS.map((group) => (
                          <optgroup key={group.baseId} label={group.baseName}>
                            {group.outfits.map((outfit) => (
                              <option key={outfit.id} value={outfit.id}>
                                {outfit.fullLabel}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div className="wardrobe-outfit-grid" role="group" aria-label="服饰缩略图">
                      {ownOutfits.map((outfit) => (
                        <button
                          key={outfit.id}
                          type="button"
                          className="wardrobe-outfit-tile"
                          aria-pressed={outfit.id === currentSkin}
                          title={outfit.fullLabel}
                          onClick={() => equip(outfit.id)}
                        >
                          <CrossPetImg characterId={outfit.id} pose="idle" alt="" />
                          <span>{outfit.shortLabel}</span>
                        </button>
                      ))}
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      收录开源项目 lokicorvus/crosspet 全部 18 套立绘服饰（CC BY-NC-SA 4.0），支持任意跨角色换装并实时保存。
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cozy-card">名册暂无员工</div>
              )}
            </div>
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
                    显示 8 只工作室萌宠（柴犬/二哈/金毛/猫咪/企鹅）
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
            </>
          )}
        </div>
      </section>
    </div>
  );
};
