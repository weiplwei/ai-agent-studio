import React, { useEffect, useState } from 'react';
import {
  getCrossPetPortraitUrl,
  loadCrossPetPortraitViaMcp,
} from '../studio/crosspet-sprites.js';
import { resolveLoopbackFallbackOrigin } from '../studio/api-base.js';

interface CrossPetPortraitImgProps {
  portraitId: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}

/**
 * Full-body CrossPet portrait renderer with loopback and MCP base64 data URL fallback
 * so portraits work cleanly in Web, native Sidecar, and CSP-restricted MCP App sandboxes.
 */
export const CrossPetPortraitImg: React.FC<CrossPetPortraitImgProps> = ({
  portraitId,
  alt,
  className,
  style,
  onClick,
}) => {
  const [src, setSrc] = useState(() => getCrossPetPortraitUrl(portraitId));
  const [stage, setStage] = useState<'primary' | 'loopback' | 'mcp' | 'failed'>('primary');

  useEffect(() => {
    setSrc(getCrossPetPortraitUrl(portraitId));
    setStage('primary');
  }, [portraitId]);

  const handleError = () => {
    if (stage === 'primary') {
      const loopbackUrl = `${resolveLoopbackFallbackOrigin()}/sprites/portraits/${portraitId}.webp`;
      if (loopbackUrl !== src) {
        setStage('loopback');
        setSrc(loopbackUrl);
        return;
      }
    }
    if (stage === 'primary' || stage === 'loopback') {
      setStage('mcp');
      void loadCrossPetPortraitViaMcp(portraitId).then((dataUrl) => {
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
    return null;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
      onError={handleError}
    />
  );
};
