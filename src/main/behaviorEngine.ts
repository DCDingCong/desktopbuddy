import type { PetAction, PetBehaviorIntent, PetStats, PetVisualState } from '../shared/types';
import { resolveBehavior } from './themeRegistry';

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function visualStateForIntent(intent: PetBehaviorIntent, current: PetStats): PetVisualState {
  if (intent.behavior === 'dragReaction') {
    return 'dragging';
  }

  if (intent.behavior === 'touchReaction' || intent.variant === 'feed' || intent.variant === 'play') {
    return 'happy';
  }

  if (intent.behavior === 'lifeRoutine' && intent.variant === 'sleep') {
    return 'sleeping';
  }

  if (intent.behavior === 'lifeRoutine' && intent.variant === 'rest') {
    return 'sleepy';
  }

  if (intent.behavior === 'dropReaction') {
    return current.energy < 28 ? 'sleepy' : 'idle';
  }

  return current.energy < 24 ? 'sleepy' : 'idle';
}

function withIntent(current: PetStats, intent: PetBehaviorIntent, next: Partial<PetStats>, themeId: string): PetStats {
  const resolved = resolveBehavior(themeId, intent);
  const visualState = visualStateForIntent(intent, { ...current, ...next });

  return {
    ...current,
    ...next,
    behavior: {
      ...intent,
      message: intent.message
    },
    resolvedBehavior: resolved,
    visualState,
    message: intent.message ?? current.message,
  };
}

export function applyPetAction(current: PetStats, action: PetAction, themeId: string): PetStats {
  if (action === 'drag-start') {
    return withIntent(
      current,
      {
        behavior: 'dragReaction',
        variant: 'start',
        intensity: 'normal',
        message: '哎呀，被拎起来了。'
      },
      {},
      themeId
    );
  }

  if (action === 'drag-end') {
    return withIntent(
      current,
      {
        behavior: 'dropReaction',
        variant: 'default',
        message: current.energy < 28 ? '有点困，想眯一会儿。' : '位置不错，我待这里。'
      },
      {},
      themeId
    );
  }

  if (action === 'pet') {
    return withIntent(
      current,
      {
        behavior: 'touchReaction',
        variant: 'head',
        mood: 'happy',
        intensity: 'normal',
        ttlMs: 2400,
        message: '摸摸收到，心情变好了。'
      },
      {
        mood: clamp(current.mood + 8),
        intimacy: clamp(current.intimacy + 4)
      },
      themeId
    );
  }

  if (action === 'feed') {
    return withIntent(
      current,
      {
        behavior: 'optionalCare',
        variant: 'feed',
        mood: 'happy',
        ttlMs: 2400,
        message: '好吃，已经补充能量了。'
      },
      {
        hunger: clamp(current.hunger - 22),
        mood: clamp(current.mood + 6)
      },
      themeId
    );
  }

  if (action === 'play') {
    const tired = current.energy < 24;
    return withIntent(
      current,
      {
        behavior: tired ? 'lifeRoutine' : 'optionalCare',
        variant: tired ? 'rest' : 'play',
        mood: tired ? 'sleepy' : 'happy',
        ttlMs: 2400,
        message: tired ? '玩累了，但很开心。' : '再玩一小会儿也可以。'
      },
      {
        mood: clamp(current.mood + 12),
        energy: clamp(current.energy - 16),
        intimacy: clamp(current.intimacy + 7)
      },
      themeId
    );
  }

  if (action === 'sleep-toggle') {
    if (current.visualState === 'sleeping' || current.behavior.variant === 'sleep') {
      return withIntent(
        current,
        {
          behavior: 'lifeRoutine',
          variant: 'wake',
          message: '醒啦，精神恢复了一点。'
        },
        {
          energy: clamp(current.energy + 12)
        },
        themeId
      );
    }

    return withIntent(
      current,
      {
        behavior: 'lifeRoutine',
        variant: 'sleep',
        mood: 'sleepy',
        message: '我先睡一小会儿。'
      },
      {
        energy: clamp(current.energy + 20),
        mood: clamp(current.mood + 2)
      },
      themeId
    );
  }

  if (action === 'wake') {
    return withIntent(
      current,
      {
        behavior: 'lifeRoutine',
        variant: 'wake',
        message: '我回来了。'
      },
      {},
      themeId
    );
  }

  return current;
}
