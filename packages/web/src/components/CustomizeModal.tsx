import React, { useEffect, useState } from 'react';
import {
  type AvatarStyle,
  type BackdropStyle,
  type CrossPetCharacterId,
  type OfficeTheme,
  type RosterEmployee,
  type StudioLanguage,
  type StudioSettings,
  type StudioSnapshot,
} from '@studio/shared';
import {
  CROSSPET_CATALOG,
  CROSSPET_OUTFIT_GROUPS,
  getOutfitsForCrossPet,
} from '../studio/crosspet-sprites.js';
import { getCrossPetPersona } from '../studio/crosspet-lore.js';
import {
  getCrossPetOutfitLabels,
  getDepartmentLabel,
  getEntertainmentDisclaimer,
  useStudioLang,
} from '../studio/i18n.js';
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
  const { lang, isEn, t } = useStudioLang();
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
            <h3 className="panel-title">🏆 {t('工作室成就与里程碑', 'Studio Achievements & Milestones')}</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {onOpenSouvenirs && (
                <button type="button" className="cozy-btn primary" onClick={onOpenSouvenirs}>
                  📖 {t('浮岛纪念册', 'Souvenir Book')} {typeof souvenirCount === 'number' ? `(${souvenirCount}/${SOUVENIR_DEFS.length})` : ''}
                </button>
              )}
              <button type="button" className="cozy-btn" onClick={onClose}>
                ✕ {t('关闭', 'Close')}
              </button>
            </div>
          </div>

          <div className="panel-body">
            <div className="cozy-card" style={{ background: '#F7F1E3', fontSize: 12 }}>
              {getEntertainmentDisclaimer(lang)}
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
                    {ach.title} {ach.unlocked ? t('· 已解锁', '· Unlocked') : ''}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                    {ach.description}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 6, fontWeight: 700 }}>
                    {t('进度', 'Progress')}：{ach.progress} / {ach.target}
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
  const currentPersona = getCrossPetPersona(currentSkin, lang);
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
          <h3 className="panel-title">👗 {t('员工名册与试衣间', 'Roster & Wardrobe')}</h3>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ {t('关闭', 'Close')}
          </button>
        </div>

        <div className="wardrobe-tabs" role="tablist" aria-label={t('衣橱分页', 'Wardrobe tabs')}>
          <button
            type="button"
            role="tab"
            className="wardrobe-tab"
            aria-selected={tab === 'wardrobe'}
            onClick={() => setTab('wardrobe')}
          >
            👗 {t('名册衣橱', 'Wardrobe')}
          </button>
          <button
            type="button"
            role="tab"
            className="wardrobe-tab"
            aria-selected={tab === 'preferences'}
            onClick={() => setTab('preferences')}
          >
            🏡 {t('场景与偏好', 'Scene & Preferences')}
          </button>
        </div>

        <div className="panel-body">
          {tab === 'wardrobe' ? (
            <div className="wardrobe-layout">
              <div className="wardrobe-roster" role="group" aria-label={t('选择员工', 'Select staff')}>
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
                        <span>{getDepartmentLabel(item.department, lang)}</span>
                      </span>
                      <span
                        className="wardrobe-dot"
                        data-state={state}
                        title={
                          state === 'live'
                            ? t('工作中', 'Working')
                            : state === 'demo'
                              ? t('演示中', 'Demo')
                              : t('待命', 'Standby')
                        }
                      />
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
                          {getDepartmentLabel(employee.department, lang)} · {employee.roleTitle}
                        </span>
                        {employee.rankBadge && (
                          <span className={`status-badge ${isTopExec ? 'amber' : ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                            {employee.rankBadge}
                          </span>
                        )}
                      </div>
                      <h3>{employee.name}</h3>
                      <div className="wardrobe-greeting-bubble" title={t('当前立绘/皮肤开场白', 'Greeting line for this skin')}>
                        {isEn ? `"${currentPersona.greeting}"` : `「${currentPersona.greeting}」`}
                      </div>
                      {employee.reportsTo && (
                        <div style={{ fontSize: 11, color: '#8F5C0C' }}>
                          {t('上级', 'Reports to')}：{employee.reportsTo}
                        </div>
                      )}
                      {employee.capabilityBasis && (
                        <div style={{ fontSize: 11, color: '#5C768D', marginTop: 2 }}>
                          {t('分工依据', 'Specialty')}：{employee.capabilityBasis}
                        </div>
                      )}
                      {boundAgent && (
                        <div style={{ fontSize: 11, color: '#2F6653', marginTop: 3, fontWeight: 700 }}>
                          ● {t('当前执勤', 'On duty')}：{boundAgent.modelDisplay}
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
                        {t('查看员工详情 →', 'View Staff Details →')}
                      </button>
                    </div>
                  </div>

                  <div className="wardrobe-persona-box">
                    <div className="wardrobe-persona-head">
                      <strong>📖 {t('角色设定', 'Character Lore')} · {currentPersona.title}</strong>
                      {currentPersona.skinBadge && (
                        <span
                          className={`wardrobe-skin-badge ${currentPersona.hasAltPersona ? 'alt' : ''}`}
                        >
                          {currentPersona.skinBadge}
                        </span>
                      )}
                    </div>
                    <p className="wardrobe-persona-desc">{currentPersona.archetype}</p>
                    <div className="wardrobe-persona-style">
                      <span>{t('说话口吻：', 'Voice Style: ')}</span>
                      {currentPersona.speechStyle}
                    </div>
                    {currentPersona.signatureActions.length > 0 && (
                      <div className="wardrobe-sig-chips">
                        <span className="wardrobe-sig-label">{t('招牌动作：', 'Signature: ')}</span>
                        {currentPersona.signatureActions.map((act) => (
                          <span key={act.pose} className="wardrobe-sig-chip">
                            {act.icon} {isEn ? act.enLabel : act.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0 }}>{t('当前角色服饰', 'Character Outfits')}</h4>
                      <select
                        className="cozy-select"
                        aria-label={t('跨角色换装', 'Cross-character outfit picker')}
                        style={{ fontSize: 11, padding: '4px 8px', minWidth: 160 }}
                        value={currentSkin}
                        onChange={(e) => equip(e.target.value as CrossPetCharacterId)}
                      >
                        {CROSSPET_OUTFIT_GROUPS.map((group) => (
                          <optgroup key={group.baseId} label={group.baseName}>
                            {group.outfits.map((outfit) => {
                              const labels = getCrossPetOutfitLabels(outfit.id, outfit.shortLabel, outfit.fullLabel, lang);
                              return (
                                <option key={outfit.id} value={outfit.id}>
                                  {labels.fullLabel}
                                </option>
                              );
                            })}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div className="wardrobe-outfit-grid" role="group" aria-label={t('服饰缩略图', 'Outfit thumbnails')}>
                      {ownOutfits.map((outfit) => {
                        const outfitPersona = getCrossPetPersona(outfit.id, lang);
                        const labels = getCrossPetOutfitLabels(outfit.id, outfit.shortLabel, outfit.fullLabel, lang);
                        return (
                          <button
                            key={outfit.id}
                            type="button"
                            className="wardrobe-outfit-tile"
                            aria-pressed={outfit.id === currentSkin}
                            title={
                              outfitPersona.hasAltPersona
                                ? `${labels.fullLabel} (${t('换装改性格', 'Alt Persona')}: ${outfitPersona.speechStyle})`
                                : labels.fullLabel
                            }
                            onClick={() => equip(outfit.id)}
                          >
                            <CrossPetImg characterId={outfit.id} pose="idle" alt="" />
                            <span>
                              {labels.shortLabel}
                              {outfitPersona.hasAltPersona ? ' 🎭' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {t(
                        `收录开源项目 lokicorvus/crosspet 全部 ${CROSSPET_CATALOG.length} 套立绘服饰（含 ${CROSSPET_OUTFIT_GROUPS.length} 位角色，CC BY-NC-SA 4.0），支持任意跨角色换装并实时保存。`,
                        `Includes all ${CROSSPET_CATALOG.length} outfits across ${CROSSPET_OUTFIT_GROUPS.length} characters from lokicorvus/crosspet (CC BY-NC-SA 4.0), with live cross-character swapping.`,
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cozy-card">{t('名册暂无员工', 'No staff in roster')}</div>
              )}
            </div>
          ) : (
            <>
              <div className="cozy-card">
                <h4>🌐 {t('界面语言 / Language', 'Language / 界面语言')}</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  {([
                    ['zh', '🇨🇳 简体中文'],
                    ['en', '🌐 English'],
                  ] as Array<[StudioLanguage, string]>).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`cozy-btn ${lang === id ? 'primary' : ''}`}
                      onClick={() => void onUpdateSettings({ language: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cozy-card">
                <h4>{t('角色形象风格', 'Avatar Style')}</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  {([
                    ['crosspet', t('🐱 CrossPet 角色立绘 (CC BY-NC-SA 4.0)', '🐱 CrossPet Sprites (CC BY-NC-SA 4.0)')],
                    ['chibi_vector', t('🎨 矢量 Q版小人', '🎨 Vector Chibi')],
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
                <h4>{t('场景画风与主题装饰', 'Backdrop & Office Theme')}</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                  {([
                    ['illustrated', t('✨ 精装手绘工作室 (Nano Banana)', '✨ Illustrated Studio (2.7K)')],
                    ['procedural', t('🪵 经典矢量工作室', '🪵 Classic Vector Studio')],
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
                    ['warm_oak', t('🪵 暖橡木工坊', '🪵 Warm Oak')],
                    ['mint_studio', t('🌿 薄荷森系室', '🌿 Mint Studio')],
                    ['sunset_loft', t('🌇 落日砖墙阁楼', '🌇 Sunset Loft')],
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
                    {t('显示绿植、街机与窗户装饰', 'Show plants, arcade & decor props')}
                  </label>
                  <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={settings.showPet}
                      onChange={(e) => onUpdateSettings({ showPet: e.target.checked })}
                    />
                    {t('显示 8 只工作室萌宠（柴犬/二哈/金毛/猫咪/企鹅）', 'Show 8 studio pets (dogs, cats & penguin)')}
                  </label>
                </div>
              </div>

              <div className="cozy-card">
                <h4>🎬 {t('本地休息区表情包剧场', 'Local Lounge Sticker Theater')}</h4>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                  {t(
                    '触发休息区敲打、鞭策、泡面舞或点名时，优先从你本机的表情素材文件夹弹出剧场动图（仅本地读取，不上传或打包进开源包）。',
                    'Plays matching local reaction GIFs/WebPs from your own folder during lounge antics (read-only local, never uploaded).',
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <input
                    className="cozy-input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder={t('默认自动检测：~/Pictures/AI Agent（留空即可）', 'Default: ~/Pictures/AI Agent (leave blank)')}
                    value={stickerDirDraft}
                    onChange={(e) => setStickerDirDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="cozy-btn primary"
                    onClick={() => void onUpdateSettings({ loungeStickerDir: stickerDirDraft.trim() })}
                  >
                    💾 {t('保存路径', 'Save Path')}
                  </button>
                </div>
                <div style={{ fontSize: 11, marginTop: 6, color: stickerStatus?.exists && stickerStatus.count > 0 ? '#2F6653' : 'var(--ink-muted)' }}>
                  {stickerStatus
                    ? stickerStatus.exists && stickerStatus.count > 0
                      ? t(`✅ 已检测到 ${stickerStatus.count} 个本地素材 (${stickerStatus.dir})`, `✅ Found ${stickerStatus.count} local stickers (${stickerStatus.dir})`)
                      : t(
                          `当前目录暂无可用图片素材 (${stickerStatus.dir})，将自动使用内置 CrossPet 剧场卡片`,
                          `No images found in ${stickerStatus.dir}; using built-in CrossPet theater cards`,
                        )
                    : t('正在检查本地素材目录…', 'Checking local sticker folder…')}
                </div>
              </div>

              {snapshot.dataDir && (
                <div className="cozy-card">
                  <h4>💾 {t('本地数据存储目录', 'Local Data Directory')}</h4>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 6 }}>
                    {t(
                      '员工定制、经验值、纪念册、任务与历史时间线保存在独立用户数据目录中（每次保存自动保留 .bak 备份），插件升级或重装时不会丢失。',
                      'Staff outfits, XP, souvenirs, tasks, and timeline are stored in a persistent user data folder (with automatic .bak backups), safe across plugin upgrades.',
                    )}
                  </div>
                  <div
                    style={{
                      fontFamily: 'monospace',
                      fontSize: 11,
                      padding: '6px 9px',
                      borderRadius: 8,
                      background: '#F8EFE0',
                      border: '1px solid #E6D3BD',
                      color: '#4A3525',
                      wordBreak: 'break-all',
                    }}
                  >
                    {snapshot.dataDir}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
