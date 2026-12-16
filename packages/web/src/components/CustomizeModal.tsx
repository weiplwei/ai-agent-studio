import React from 'react';
import {
  DEPARTMENTS,
  ENTERTAINMENT_DISCLAIMER,
  type AvatarStyle,
  type OfficeTheme,
  type StudioSettings,
  type StudioSnapshot,
} from '@studio/shared';
import { getCrossPetSpriteUrl } from '../studio/crosspet-sprites.js';

interface CustomizeModalProps {
  mode: 'customize' | 'achievements';
  snapshot: StudioSnapshot;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => Promise<void>;
  onSelectEmployee: (rosterId: string, boundAgentId: string | null) => void;
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  mode,
  snapshot,
  onClose,
  onUpdateSettings,
  onSelectEmployee,
}) => {
  const { settings, roster, achievements } = snapshot;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-card" onClick={(e) => e.stopPropagation()} aria-label={mode === 'achievements' ? '工作室成就' : '装扮与员工'}>
        <div className="panel-header">
          <h3 className="panel-title">
            {mode === 'achievements' ? '🏆 工作室成就与里程碑' : '🎨 工作室装扮与常驻员工名册'}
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
                {achievements.map((ach) => (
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
                  CrossPet 角色立绘来自开源项目 lokicorvus/crosspet，遵循 CC BY-NC-SA 4.0（署名 · 非商业性使用 · 相同方式共享）。
                </div>
              </div>

              <div className="cozy-card">
                <h4>办公室主题与装饰</h4>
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
                <h4>常驻员工名册 (点击可查看详情或更换外观)</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                  {roster.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      className="cozy-card"
                      style={{ textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => {
                        onClose();
                        onSelectEmployee(emp.id, emp.boundAgentId);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {settings.avatarStyle === 'crosspet' && (
                            <img
                              src={getCrossPetSpriteUrl(emp.appearance.crosspetId ?? 'doubao', 'idle')}
                              alt={emp.name}
                              style={{ width: 28, height: 28, objectFit: 'contain' }}
                            />
                          )}
                          <strong>{emp.name}</strong>
                        </div>
                        <span className={`status-badge ${emp.boundAgentId ? 'sage' : ''}`}>
                          {emp.boundAgentId ? '在岗' : '空闲'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                        {emp.employeeCode} · {DEPARTMENTS[emp.department].name}
                      </div>
                      <div style={{ fontSize: 11, marginTop: 4 }}>{emp.roleTitle} · Lv.{emp.level}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
