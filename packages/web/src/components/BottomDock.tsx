import React from 'react';
import { SOUVENIR_DEFS } from '../studio/souvenirs.js';
import { useStudioLang } from '../studio/i18n.js';

export type ActiveModal = 'boss' | 'monitor' | 'customize' | 'achievements' | 'souvenirs' | null;

interface BottomDockProps {
  activeModal: ActiveModal;
  attentionCount: number;
  souvenirCount?: number;
  isDemo: boolean;
  onOpenModal: (m: ActiveModal) => void;
  onResetCamera: () => void;
  onSnapshot?: () => void;
  onMegaphoneRally?: () => void;
  onTriggerDemo?: (kind: 'approval' | 'error' | 'celebration') => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeModal,
  attentionCount,
  souvenirCount,
  isDemo,
  onOpenModal,
  onResetCamera,
  onSnapshot,
  onMegaphoneRally,
  onTriggerDemo,
}) => {
  const { t } = useStudioLang();
  return (
    <nav className="hud-bottom" aria-label={t('工作室快捷栏', 'Studio quick dock')}>
      <button
        type="button"
        className={`cozy-btn ${activeModal === 'boss' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'boss' ? null : 'boss')}
      >
        💼 {t('老板办公室', 'Boss Office')} {attentionCount > 0 ? `(${attentionCount})` : ''}
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'monitor' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'monitor' ? null : 'monitor')}
      >
        📊 {t('项目监控与 Git', 'Monitor & Git')}
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'customize' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'customize' ? null : 'customize')}
      >
        🎨 {t('员工与装扮', 'Staff & Wardrobe')}
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'achievements' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'achievements' ? null : 'achievements')}
      >
        🏆 {t('工作室成就', 'Achievements')}
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'souvenirs' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'souvenirs' ? null : 'souvenirs')}
      >
        📖 {t('纪念册', 'Souvenirs')}{typeof souvenirCount === 'number' ? ` ${souvenirCount}/${SOUVENIR_DEFS.length}` : ''}
      </button>

      <button type="button" className="cozy-btn" onClick={onResetCamera} title={t('居中视角（快捷键 R）', 'Reset camera (Shortcut: R)')}>
        🎯 {t('居中视角', 'Center')}
      </button>

      {onSnapshot && (
        <button type="button" className="cozy-btn" onClick={onSnapshot} title={t('导出当前工作室画面 PNG', 'Export current studio view as PNG')}>
          📷 {t('拍一张', 'Snapshot')}
        </button>
      )}

      {onMegaphoneRally && (
        <button type="button" className="cozy-btn" onClick={onMegaphoneRally}>
          📢 {t('抓摸鱼点名', 'Roll Call')}
        </button>
      )}

      {isDemo && onTriggerDemo && (
        <>
          <button type="button" className="cozy-btn coral" onClick={() => onTriggerDemo('approval')}>
            ⚠ {t('演示授权', 'Demo Approval')}
          </button>
          <button type="button" className="cozy-btn" onClick={() => onTriggerDemo('celebration')}>
            🎉 {t('演示交付', 'Demo Ship')}
          </button>
        </>
      )}
    </nav>
  );
};
