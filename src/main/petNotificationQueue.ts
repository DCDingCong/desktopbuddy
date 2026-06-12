import type { PetBehaviorIntent, PetNotificationItem, PetNotificationKind, PetNotificationPriority } from '../shared/types';

const priorityRank: Record<PetNotificationPriority, number> = {
  low: 10,
  normal: 20,
  high: 30,
  urgent: 40
};

export interface PetNotificationQueueOptions {
  dispatch: (intent: PetBehaviorIntent) => void;
  isQuiet: () => boolean;
  onFired?: (item: PetNotificationItem, firedAt: number) => void;
}

export class PetNotificationQueue {
  private queue: PetNotificationItem[] = [];
  private current: PetNotificationItem | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly options: PetNotificationQueueOptions) {}

  enqueue(draft: Omit<PetNotificationItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) {
    const now = Date.now();
    const item: PetNotificationItem = {
      ...draft,
      id: draft.id ?? `note_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: draft.createdAt ?? now
    };

    if (item.dedupeKey) {
      this.queue = this.queue.filter((entry) => entry.dedupeKey !== item.dedupeKey);
      if (this.current?.dedupeKey === item.dedupeKey) {
        this.current = undefined;
      }
    }

    this.queue.push(item);
    this.queue.sort((left, right) => priorityRank[right.priority] - priorityRank[left.priority] || left.createdAt - right.createdAt);
    this.pump();
    return item;
  }

  length() {
    return this.queue.length + (this.current ? 1 : 0);
  }

  private pump() {
    if (this.current || this.timer) {
      return;
    }

    const next = this.queue.shift();
    if (!next) {
      return;
    }

    this.current = next;
    const quiet = this.options.isQuiet();
    const message = quiet && next.kind === 'routine' ? '' : next.message;
    this.options.dispatch({
      ...next.behavior,
      message,
      ttlMs: next.ttlMs
    });
    this.timer = setTimeout(() => {
      if (this.current) {
        this.options.onFired?.(this.current, Date.now());
      }
      this.current = undefined;
      if (this.timer) {
        clearTimeout(this.timer);
      }
      this.timer = undefined;
      this.pump();
    }, Math.max(900, Math.min(next.ttlMs, 6000)));
  }
}

export function notificationBehavior(kind: PetNotificationKind, message: string): PetBehaviorIntent {
  if (kind === 'plugin') {
    return { behavior: 'pluginNotify', variant: 'notify', mood: 'focused', message };
  }
  if (kind === 'reminder' || kind === 'tool') {
    return { behavior: 'aiSuccess', variant: kind, mood: 'happy', message };
  }
  if (kind === 'routine') {
    return { behavior: 'lifeRoutine', variant: 'idleLong', mood: 'sleepy', message };
  }
  return { behavior: 'aiSpeaking', variant: kind, mood: 'focused', message };
}
