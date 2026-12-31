import React from 'react';
import { SOUVENIR_DEFS, type SouvenirId } from '../studio/souvenirs.js';
import { getSouvenirLabel, useStudioLang } from '../studio/i18n.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';

interface SouvenirsModalProps {
  earnedIds: SouvenirId[];
  isDemo: boolean;
  onClose: () => void;
}

export const SouvenirsModal: React.FC<SouvenirsModalProps> = ({ earnedIds, isDemo, onClose }) => {
  const { lang, t } = useStudioLang();
  useEscapeKey(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={t('浮岛纪念册', 'Souvenir Book')}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 640 }}
      >
        <div className="panel-header">
          <h3 className="panel-title">
            📖 {t('浮岛纪念册', 'Souvenir Book')} · {earnedIds.length} / {SOUVENIR_DEFS.length}
          </h3>
          <button type="button" className="cozy-btn" onClick={onClose}>
            ✕ {t('关闭', 'Close')}
          </button>
        </div>

        <div className="panel-body">
          <div className="cozy-card" style={{ background: '#FFF7E8', fontSize: 12 }}>
            {isDemo
              ? t(
                  '当前为演示模式：演示期间点亮的纪念章仅在本次浏览显示，不会写入本地存档。',
                  'Demo mode: souvenirs unlocked here are preview-only and never saved to disk.',
                )
              : t(
                  '纯本地娱乐收集纪念章，与真实工作成就完全分开记录，零模型 Token 消耗。',
                  'Purely local collectible badges separated from real work stats (zero extra model tokens).',
                )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
              gap: 10,
            }}
          >
            {SOUVENIR_DEFS.map((item) => {
              const unlocked = earnedIds.includes(item.id);
              const copy = getSouvenirLabel(item.id, item.title, item.hint, lang);
              return (
                <div
                  key={item.id}
                  className="cozy-card"
                  style={{
                    background: unlocked ? '#EBF7F1' : '#F8F2E9',
                    borderColor: unlocked ? '#4EA885' : '#E2D0BA',
                    opacity: unlocked ? 1 : 0.74,
                    textAlign: 'center',
                    padding: '12px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%',
                  }}
                >
                  <div style={{ fontSize: 26, filter: unlocked ? 'none' : 'grayscale(0.7)' }}>
                    {item.icon}
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 13, marginTop: 4 }}>
                    {copy.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4, lineHeight: 1.45 }}>
                    {copy.hint}
                  </div>
                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 8,
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: unlocked ? '#2F6653' : '#856C58',
                    }}
                  >
                    {unlocked ? t('✓ 已收集', '✓ Unlocked') : t('未解锁', 'Locked')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
