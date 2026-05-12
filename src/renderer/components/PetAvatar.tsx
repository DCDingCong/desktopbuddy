import type { CSSProperties } from 'react';
import type { PetVisualState } from '../types';

interface PetAvatarProps {
  visualState: PetVisualState;
  inheritScale?: boolean;
}

export function PetAvatar({ visualState, inheritScale = true }: PetAvatarProps) {
  const sleeping = visualState === 'sleeping';

  return (
    <div
      className={`pet-avatar cat-avatar cat-avatar-${visualState}`}
      style={inheritScale ? undefined : ({ '--pet-size': 1 } as CSSProperties & Record<'--pet-size', number>)}
      aria-label="写实小猫桌面宠物"
    >
      <div className="cat-shadow" />
      <div className="cat-tail">
        <div className="cat-tail-tip" />
      </div>
      <div className="cat-body">
        <div className="cat-fur-layer cat-fur-layer-1" />
        <div className="cat-fur-layer cat-fur-layer-2" />
        <div className="cat-chest" />
        <div className="cat-front-leg cat-front-leg-left" />
        <div className="cat-front-leg cat-front-leg-right" />
        <div className="cat-back-paw cat-back-paw-left" />
        <div className="cat-back-paw cat-back-paw-right" />
      </div>
      <div className="cat-head">
        <div className="cat-ear cat-ear-left">
          <span />
        </div>
        <div className="cat-ear cat-ear-right">
          <span />
        </div>
        <div className="cat-forehead">
          <i />
          <i />
          <i />
        </div>
        <div className="cat-muzzle" />
        <div className={`cat-eye cat-eye-left ${sleeping ? 'cat-eye-sleep' : ''}`}>
          <span />
        </div>
        <div className={`cat-eye cat-eye-right ${sleeping ? 'cat-eye-sleep' : ''}`}>
          <span />
        </div>
        <div className="cat-nose" />
        <div className="cat-mouth" />
        <div className="cat-whisker cat-whisker-left cat-whisker-top" />
        <div className="cat-whisker cat-whisker-left cat-whisker-mid" />
        <div className="cat-whisker cat-whisker-left cat-whisker-low" />
        <div className="cat-whisker cat-whisker-right cat-whisker-top" />
        <div className="cat-whisker cat-whisker-right cat-whisker-mid" />
        <div className="cat-whisker cat-whisker-right cat-whisker-low" />
      </div>
      {sleeping ? <div className="sleep-mark">Z</div> : null}
    </div>
  );
}
