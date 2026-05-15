import type { PetAction, PetBehavior, PetBehaviorIntent, PetRuntimeEvent, PetStats, PetVisualState } from '../shared/types';
import { getTheme, resolveBehavior } from './themeRegistry';

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

function relationshipLevel(intimacy: number): PetStats['relationshipLevel'] {
  if (intimacy >= 70) {
    return 'close';
  }
  if (intimacy >= 38) {
    return 'familiar';
  }
  return 'new';
}

function relationshipIdleText(stats: PetStats) {
  if (stats.relationshipLevel === 'close') {
    return '它自在地陪在你旁边。';
  }
  if (stats.relationshipLevel === 'familiar') {
    return '它已经习惯了你的桌面节奏。';
  }
  return '它今天也在桌面陪你。';
}

export function statusTextForStats(stats: PetStats) {
  if (stats.behavior.behavior === 'aiThinking') {
    return '它正在认真想你的问题。';
  }
  if (stats.behavior.behavior === 'aiSpeaking') {
    return '它正在把想法说给你听。';
  }
  if (stats.behavior.behavior === 'aiSuccess') {
    return '它完成了这次回应。';
  }
  if (stats.behavior.behavior === 'aiError') {
    return '这次 AI 回应没有顺利完成。';
  }
  if (stats.behavior.behavior === 'aiNeedConfirm') {
    return '它在等你确认下一步。';
  }
  if (stats.attentionActive) {
    return '它正跟着你的鼠标看。';
  }
  if (stats.behavior.behavior === 'dragReaction') {
    return '它被你轻轻拎起来了。';
  }
  if (stats.behavior.behavior === 'dropReaction') {
    return '它重新找到了舒服的位置。';
  }
  if (stats.behavior.behavior === 'touchReaction') {
    if (stats.relationshipLevel === 'close') {
      return '它很熟悉你的回应，靠近了一点。';
    }
    if (stats.relationshipLevel === 'familiar') {
      return '它认出了你的触碰。';
    }
    return '它收到了你的回应。';
  }
  if (stats.behavior.behavior === 'optionalCare') {
    return '它和你互动了一小会儿。';
  }
  if (stats.behavior.behavior === 'lifeRoutine') {
    if (stats.behavior.variant === 'morning') {
      return '它开始了今天的桌面生活。';
    }
    if (stats.behavior.variant === 'focusTime') {
      return '它安静地陪你专注。';
    }
    if (stats.behavior.variant === 'idleLong') {
      return '它进入了自己的小片段。';
    }
    if (stats.behavior.variant === 'night' || stats.behavior.variant === 'sleep') {
      return '它进入了夜间安静状态。';
    }
    if (stats.behavior.variant === 'wake') {
      return '它刚刚醒来。';
    }
    return '它正按自己的节奏生活。';
  }
  if (stats.visualState === 'sleepy') {
    return '它想安静待一会儿。';
  }
  return relationshipIdleText(stats);
}

export function visualStateForIntent(intent: PetBehaviorIntent, current: PetStats): PetVisualState {
  if (intent.behavior === 'aiThinking' || intent.behavior === 'aiSpeaking' || intent.behavior === 'aiNeedConfirm') {
    return current.visualState === 'sleeping' ? 'sleepy' : 'attentive';
  }

  if (intent.behavior === 'aiSuccess') {
    return 'happy';
  }

  if (intent.behavior === 'aiError') {
    return 'sleepy';
  }

  if (intent.behavior === 'attention') {
    return current.visualState === 'sleeping' ? 'sleeping' : 'attentive';
  }

  if (intent.behavior === 'dragReaction') {
    return 'dragging';
  }

  if (intent.behavior === 'touchReaction' || intent.variant === 'feed' || intent.variant === 'play') {
    return 'happy';
  }

  if (intent.behavior === 'lifeRoutine' && (intent.variant === 'sleep' || intent.variant === 'night')) {
    return 'sleeping';
  }

  if (intent.behavior === 'lifeRoutine' && (intent.variant === 'rest' || intent.variant === 'idleLong' || intent.variant === 'focusTime')) {
    return 'sleepy';
  }

  if (intent.behavior === 'dropReaction') {
    return current.energy < 28 ? 'sleepy' : 'idle';
  }

  return current.energy < 24 ? 'sleepy' : 'idle';
}

function withIntent(current: PetStats, intent: PetBehaviorIntent, next: Partial<PetStats>, themeId: string): PetStats {
  const relationship = relationshipLevel(next.intimacy ?? current.intimacy);
  const resolved = resolveBehavior(themeId, intent);
  const visualState = visualStateForIntent(intent, { ...current, ...next, relationshipLevel: relationship });

  const nextStats: PetStats = {
    ...current,
    ...next,
    behavior: {
      ...intent,
      message: intent.message
    },
    resolvedBehavior: resolved,
    visualState,
    message: intent.message ?? current.message,
    relationshipLevel: relationship
  };

  return {
    ...nextStats,
    statusText: statusTextForStats(nextStats)
  };
}

export function applyPetBehaviorIntent(current: PetStats, intent: PetBehaviorIntent, themeId: string): PetStats {
  return withIntent(
    current,
    intent,
    {
      attentionActive: false,
      attentionPoint: undefined,
      routineSegment: undefined,
      lastInteractionAt: Date.now()
    },
    themeId
  );
}

function parseBehaviorRef(ref: string | undefined): { behavior: PetBehavior; variant?: string } {
  if (!ref) {
    return { behavior: 'lifeRoutine' };
  }

  const [behavior, variant] = ref.split('.');
  return {
    behavior: behavior as PetBehavior,
    variant
  };
}

function markInteraction(next: Partial<PetStats>, now: number): Partial<PetStats> {
  return {
    attentionActive: false,
    attentionPoint: undefined,
    routineSegment: undefined,
    lastInteractionAt: now,
    ...next
  };
}

function interactionMessage(label: string | undefined) {
  return label ? `${label}，收到。` : '它回应了你的互动。';
}

export function applyPetRuntimeEvent(current: PetStats, event: PetRuntimeEvent, themeId: string): PetStats {
  const now = event.payload?.now ?? Date.now();
  const theme = getTheme(themeId);

  if (event.type === 'attention-enter') {
    if (!theme?.capabilities.attention || current.visualState === 'dragging' || current.visualState === 'sleeping') {
      return current;
    }

    return withIntent(
      current,
      {
        behavior: 'attention',
        variant: 'cursorNear',
        intensity: 'low',
        ttlMs: 1600,
        message: ''
      },
      {
        attentionActive: true,
        attentionPoint: {
          x: event.payload?.x ?? 0.5,
          y: event.payload?.y ?? 0.5
        }
      },
      themeId
    );
  }

  if (event.type === 'attention-move') {
    if (!current.attentionActive) {
      return current;
    }

    return {
      ...current,
      attentionPoint: {
        x: event.payload?.x ?? current.attentionPoint?.x ?? 0.5,
        y: event.payload?.y ?? current.attentionPoint?.y ?? 0.5
      }
    };
  }

  if (event.type === 'attention-leave') {
    if (!current.attentionActive) {
      return current;
    }

    return withIntent(
      current,
      {
        behavior: 'idleMotion',
        variant: current.energy < 24 ? 'sleepy' : 'default',
        message: ''
      },
      {
        attentionActive: false,
        attentionPoint: undefined
      },
      themeId
    );
  }

  if (event.type === 'routine-trigger') {
    const segmentId = event.payload?.segmentId;
    const segment = theme?.routine?.segments.find((entry) => entry.id === segmentId);
    const parsed = parseBehaviorRef(segment?.behavior ?? (segmentId ? `lifeRoutine.${segmentId}` : 'lifeRoutine.idleLong'));

    return withIntent(
      current,
      {
        behavior: parsed.behavior,
        variant: parsed.variant,
        mood: segment?.mood,
        intensity: 'low',
        ttlMs: 4200,
        message: segment?.message ?? ''
      },
      {
        attentionActive: false,
        attentionPoint: undefined,
        routineSegment: segmentId,
        lastRoutineAt: now
      },
      themeId
    );
  }

  if (event.type === 'interaction-trigger') {
    const behaviorRef = event.payload?.behaviorRef;
    if (behaviorRef === 'optionalCare.feed') {
      return applyPetRuntimeEvent(current, { type: 'feed', payload: { now } }, themeId);
    }
    if (behaviorRef === 'optionalCare.play') {
      return applyPetRuntimeEvent(current, { type: 'play', payload: { now } }, themeId);
    }
    if (behaviorRef === 'lifeRoutine.sleep') {
      return applyPetRuntimeEvent(current, { type: 'sleep-toggle', payload: { now } }, themeId);
    }
    if (behaviorRef === 'lifeRoutine.wake') {
      return applyPetRuntimeEvent(current, { type: 'wake', payload: { now } }, themeId);
    }
    if (!behaviorRef || behaviorRef.startsWith('touchReaction')) {
      return applyPetRuntimeEvent(current, { type: 'pet', payload: { now } }, themeId);
    }

    const parsed = parseBehaviorRef(behaviorRef);
    return withIntent(
      current,
      {
        behavior: parsed.behavior,
        variant: parsed.variant,
        mood: parsed.behavior === 'lifeRoutine' && parsed.variant !== 'wake' ? 'sleepy' : 'happy',
        ttlMs: 2600,
        message: event.payload?.message ? interactionMessage(event.payload.message) : '它回应了你的互动。'
      },
      markInteraction(
        {
          mood: parsed.behavior === 'optionalCare' ? clamp(current.mood + 6) : current.mood,
          intimacy: clamp(current.intimacy + 3)
        },
        now
      ),
      themeId
    );
  }

  if (event.type === 'drag-start') {
    return withIntent(
      current,
      {
        behavior: 'dragReaction',
        variant: 'start',
        intensity: 'normal',
        message: '哎呀，被拎起来了。'
      },
      markInteraction({}, now),
      themeId
    );
  }

  if (event.type === 'drag-end') {
    return withIntent(
      current,
      {
        behavior: 'dropReaction',
        variant: 'default',
        message: current.energy < 28 ? '有点困，想眯一会儿。' : '位置不错，我待这里。'
      },
      markInteraction({}, now),
      themeId
    );
  }

  if (event.type === 'pet') {
    return withIntent(
      current,
      {
        behavior: 'touchReaction',
        variant: 'head',
        mood: 'happy',
        intensity: 'normal',
        ttlMs: 2400,
        message: current.intimacy >= 70 ? '你一靠近，它就很开心。' : '摸摸收到，心情变好了。'
      },
      {
        ...markInteraction({}, now),
        mood: clamp(current.mood + 8),
        intimacy: clamp(current.intimacy + 4)
      },
      themeId
    );
  }

  if (event.type === 'feed') {
    return withIntent(
      current,
      {
        behavior: 'optionalCare',
        variant: 'feed',
        mood: 'happy',
        ttlMs: 2400,
        message: '它接受了这次轻互动。'
      },
      {
        ...markInteraction({}, now),
        hunger: clamp(current.hunger - 22),
        mood: clamp(current.mood + 6),
        intimacy: clamp(current.intimacy + 2)
      },
      themeId
    );
  }

  if (event.type === 'play') {
    const tired = current.energy < 24;
    return withIntent(
      current,
      {
        behavior: tired ? 'lifeRoutine' : 'optionalCare',
        variant: tired ? 'rest' : 'play',
        mood: tired ? 'sleepy' : 'happy',
        ttlMs: 2400,
        message: tired ? '它有点累，但还是回应了你。' : '它和你玩了一小会儿。'
      },
      {
        ...markInteraction({}, now),
        mood: clamp(current.mood + 12),
        energy: clamp(current.energy - 16),
        intimacy: clamp(current.intimacy + 7)
      },
      themeId
    );
  }

  if (event.type === 'sleep-toggle') {
    if (current.visualState === 'sleeping' || current.behavior.variant === 'sleep') {
      return withIntent(
        current,
        {
          behavior: 'lifeRoutine',
          variant: 'wake',
          message: '醒啦，精神恢复了一点。'
        },
        {
          ...markInteraction({ routineSegment: 'wake' }, now),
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
        message: '它先安静休息一会儿。'
      },
      {
        ...markInteraction({ routineSegment: 'sleep' }, now),
        energy: clamp(current.energy + 20),
        mood: clamp(current.mood + 2)
      },
      themeId
    );
  }

  if (event.type === 'wake') {
    return withIntent(
      current,
      {
        behavior: 'lifeRoutine',
        variant: 'wake',
        message: '它回来了。'
      },
      markInteraction({ routineSegment: 'wake' }, now),
      themeId
    );
  }

  return current;
}

export function applyPetAction(current: PetStats, action: PetAction, themeId: string): PetStats {
  return applyPetRuntimeEvent(current, { type: action }, themeId);
}
