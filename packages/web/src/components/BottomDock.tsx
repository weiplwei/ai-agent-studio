import React from 'react';
import { SOUVENIR_DEFS } from '../studio/souvenirs.js';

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
  return (
    <nav className="hud-bottom" aria-label="工作室快捷栏">
      <button
        type="button"
        className={`cozy-btn ${activeModal === 'boss' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'boss' ? null : 'boss')}
      >
        💼 老板办公室 {attentionCount > 0 ? `(${attentionCount})` : ''}
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'monitor' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'monitor' ? null : 'monitor')}
      >
        📊 项目监控与 Git
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'customize' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'customize' ? null : 'customize')}
      >
        🎨 员工与装扮
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'achievements' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'achievements' ? null : 'achievements')}
      >
        🏆 工作室成就
      </button>

      <button
        type="button"
        className={`cozy-btn ${activeModal === 'souvenirs' ? 'primary' : ''}`}
        onClick={() => onOpenModal(activeModal === 'souvenirs' ? null : 'souvenirs')}
      >
        📖 纪念册{typeof souvenirCount === 'number' ? ` ${souvenirCount}/${SOUVENIR_DEFS.length}` : ''}
      </button>

      <button type="button" className="cozy-btn" onClick={onResetCamera} title="居中视角（快捷键 R）">
        🎯 居中视角
      </button>

      {onSnapshot && (
        <button type="button" className="cozy-btn" onClick={onSnapshot} title="导出当前工作室画面 PNG">
          📷 拍一张
        </button>
      )}

      {onMegaphoneRally && (
        <button type="button" className="cozy-btn" onClick={onMegaphoneRally}>
          📢 抓摸鱼点名
        </button>
      )}

      {isDemo && onTriggerDemo && (
        <>
          <button type="button" className="cozy-btn coral" onClick={() => onTriggerDemo('approval')}>
            ⚠ 演示授权
          </button>
          <button type="button" className="cozy-btn" onClick={() => onTriggerDemo('celebration')}>
            🎉 演示交付
          </button>
        </>
      )}
    </nav>
  );
};
