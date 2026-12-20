import React, { useState } from 'react';
import type { CrossPetCharacterId } from '@studio/shared';
import {
  resolveSafePoseForCharacter,
  type CrossPetPose,
} from '../studio/crosspet-sprites.js';
import type { LoungeActionKind, SlackingKind } from '../studio/lounge-antics.js';
import { CrossPetImg } from './CrossPetImg.js';

export interface LoungeTheaterScene {
  id: number;
  kind: 'catch' | LoungeActionKind;
  title: string;
  subtitle: string;
  actorName: string;
  partnerName?: string;
  targetCrosspetId?: CrossPetCharacterId;
  supervisorCrosspetId?: CrossPetCharacterId;
  slackingKind?: SlackingKind;
  isDormBed?: boolean;
  fallbackPose: CrossPetPose;
  durationMs: number;
  mediaUrl: string | null;
  fileName: string | null;
  loading: boolean;
}

interface LoungeTheaterPopupProps {
  scene: LoungeTheaterScene | null;
  onClose: () => void;
}

const KIND_BADGE: Record<LoungeTheaterScene['kind'], string> = {
  bonk: '🪵 敲打现场',
  whip: '💘 鞭策名场面',
  noodle_dance: '🍜 泡面扭扭舞',
  rally: '📢 大喇叭点名',
  catch: '🕵️ 摸鱼抓包',
  coax: '🫧 温柔摸头',
};

export const LoungeTheaterPopup: React.FC<LoungeTheaterPopupProps> = ({ scene, onClose }) => {
  const [imgFailedId, setImgFailedId] = useState<number | null>(null);

  if (!scene) return null;

  const targetId = scene.targetCrosspetId ?? 'doubao';
  const safeFallbackPose = resolveSafePoseForCharacter(targetId, scene.fallbackPose);
  const showLocalSticker = Boolean(scene.mediaUrl) && imgFailedId !== scene.id;

  return (
    <aside className="lounge-theater-card" aria-label="休息区小剧场" role="dialog" aria-modal="false">
      <div className="lounge-theater-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span>🎬 休息区小剧场</span>
          <span className="status-badge amber" style={{ fontSize: 10, padding: '1px 7px' }}>
            {scene.isDormBed && scene.kind === 'catch' ? '🛏️ 躲进被窝' : KIND_BADGE[scene.kind]}
          </span>
        </div>
        <button
          type="button"
          className="cozy-btn"
          style={{ padding: '2px 7px', fontSize: 11 }}
          aria-label="关闭休息区小剧场"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="lounge-theater-stage">
        {showLocalSticker ? (
          <img
            key={`${scene.id}:${scene.mediaUrl}`}
            src={scene.mediaUrl!}
            alt={scene.title}
            className="lounge-theater-media"
            onError={() => setImgFailedId(scene.id)}
          />
        ) : (
          <div className="lounge-theater-fallback">
            {scene.supervisorCrosspetId && scene.kind === 'whip' && (
              <>
                <CrossPetImg
                  characterId={scene.supervisorCrosspetId}
                  pose={resolveSafePoseForCharacter(scene.supervisorCrosspetId, 'delegating')}
                  alt={scene.partnerName || '上司'}
                  className="lounge-theater-sprite"
                />
                <span style={{ fontSize: 18, alignSelf: 'center' }} aria-hidden="true">⚡</span>
              </>
            )}
            <CrossPetImg
              characterId={targetId}
              pose={safeFallbackPose}
              alt={scene.actorName}
              className={`lounge-theater-sprite ${
                scene.kind === 'noodle_dance'
                  ? 'theater-dance-bounce'
                  : scene.isDormBed && scene.kind === 'catch'
                    ? 'theater-sleep-breathe'
                    : ''
              }`}
            />
          </div>
        )}
      </div>

      <div className="lounge-theater-caption">
        <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--ink-primary)' }}>{scene.title}</div>
        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>{scene.subtitle}</div>
        <div style={{ fontSize: 10, color: '#8F5C0C', marginTop: 3 }}>
          {showLocalSticker && scene.fileName
            ? `本地素材：${scene.fileName} · 0 Token`
            : scene.loading
              ? '正在读取本地素材剧场…'
              : '内置 CrossPet 剧场 · 0 Token'}
        </div>
      </div>

      <div className="lounge-theater-bar-track">
        <div
          key={scene.id}
          className="lounge-theater-bar-fill"
          style={{ animationDuration: `${scene.durationMs}ms` }}
        />
      </div>
    </aside>
  );
};
