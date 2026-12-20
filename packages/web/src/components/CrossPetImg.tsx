import React, { useEffect, useState } from 'react';
import type { CrossPetCharacterId } from '@studio/shared';
import {
  getCrossPetSpriteUrl,
  loadCrossPetSpriteViaMcp,
  type CrossPetPose,
} from '../studio/crosspet-sprites.js';
import { resolveLoopbackFallbackOrigin } from '../studio/api-base.js';

interface CrossPetImgProps {
  characterId: CrossPetCharacterId;
  pose?: CrossPetPose;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * DOM <img> wrapper for CrossPet WebP sprites that gracefully falls back to
 * loopback origin and then the MCP App base64 loader when sandbox CSP blocks HTTP images.
 */
export const CrossPetImg: React.FC<CrossPetImgProps> = ({
  characterId,
  pose = 'idle',
  alt,
  className,
  style,
}) => {
  const primaryUrl = getCrossPetSpriteUrl(characterId, pose);
  const [src, setSrc] = useState(primaryUrl);
  const [stage, setStage] = useState<'primary' | 'loopback' | 'mcp' | 'failed'>('primary');

  useEffect(() => {
    setSrc(getCrossPetSpriteUrl(characterId, pose));
    setStage('primary');
  }, [characterId, pose]);

  const handleError = () => {
    if (stage === 'primary') {
      const loopbackUrl = `${resolveLoopbackFallbackOrigin()}/sprites/crosspet/${characterId}/${pose}.webp`;
      if (loopbackUrl !== src) {
        setStage('loopback');
        setSrc(loopbackUrl);
        return;
      }
    }
    if (stage === 'primary' || stage === 'loopback') {
      setStage('mcp');
      void loadCrossPetSpriteViaMcp(characterId, pose).then((dataUrl) => {
        if (dataUrl) {
          setSrc(dataUrl);
        } else {
          setStage('failed');
        }
      });
      return;
    }
    setStage('failed');
  };

  if (stage === 'failed') {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          ...style,
        }}
        aria-label={alt}
      >
        🐱
      </span>
    );
  }

  return <img src={src} alt={alt} className={className} style={style} onError={handleError} />;
};
