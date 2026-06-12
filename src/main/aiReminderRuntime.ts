import { app, Notification } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiReminderDraft, AiReminderItem } from '../shared/types';

const MAX_REMINDERS = 80;
const MAX_TIMEOUT_MS = 2_147_000_000;

interface ReminderRuntimeOptions {
  onFire: (reminder: AiReminderItem) => void;
}

function reminderFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-reminders.json');
}

function createId() {
  return `rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeReminder(value: Partial<AiReminderItem> | undefined): AiReminderItem | null {
  const title = typeof value?.title === 'string' ? value.title.trim().slice(0, 80) : '';
  const dueTime = typeof value?.dueAt === 'string' ? Date.parse(value.dueAt) : Number.NaN;
  if (!title || Number.isNaN(dueTime)) {
    return null;
  }

  return {
    id: typeof value?.id === 'string' && value.id ? value.id : createId(),
    title,
    dueAt: new Date(dueTime).toISOString(),
    createdAt: typeof value?.createdAt === 'string' ? value.createdAt : nowIso(),
    status: value?.status === 'fired' || value?.status === 'cancelled' ? value.status : 'pending',
    source: value?.source === 'aiTool' ? 'aiTool' : 'manual'
  };
}

function readReminders() {
  try {
    const parsed = JSON.parse(fs.readFileSync(reminderFile(), 'utf8')) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((entry) => normalizeReminder(entry as Partial<AiReminderItem>))
      .filter((entry): entry is AiReminderItem => Boolean(entry))
      .slice(0, MAX_REMINDERS);
  } catch {
    return [];
  }
}

function writeReminders(reminders: AiReminderItem[]) {
  fs.mkdirSync(path.dirname(reminderFile()), { recursive: true });
  fs.writeFileSync(reminderFile(), JSON.stringify(reminders.slice(0, MAX_REMINDERS), null, 2), 'utf8');
}

function normalizeDraft(draft: AiReminderDraft) {
  const title = draft.title.trim().slice(0, 80);
  const afterMinutes = Math.max(1, Math.min(24 * 60, Math.round(draft.afterMinutes)));
  if (!title) {
    throw new Error('提醒标题不能为空。');
  }
  return { title, afterMinutes };
}

export class AiReminderRuntime {
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly options: ReminderRuntimeOptions) {}

  start() {
    this.rescheduleAll();
  }

  stop() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  list() {
    return readReminders().sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt));
  }

  create(draft: AiReminderDraft, source: AiReminderItem['source'] = 'manual') {
    const normalized = normalizeDraft(draft);
    const reminder: AiReminderItem = {
      id: createId(),
      title: normalized.title,
      dueAt: new Date(Date.now() + normalized.afterMinutes * 60_000).toISOString(),
      createdAt: nowIso(),
      status: 'pending',
      source
    };
    writeReminders([reminder, ...readReminders()]);
    this.schedule(reminder);
    return reminder;
  }

  cancel(id: string) {
    const reminders = readReminders();
    let cancelled: AiReminderItem | undefined;
    const next = reminders.map((reminder) => {
      if (reminder.id !== id || reminder.status !== 'pending') {
        return reminder;
      }
      cancelled = { ...reminder, status: 'cancelled' };
      return cancelled;
    });
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    writeReminders(next);
    return cancelled;
  }

  private rescheduleAll() {
    this.stop();
    for (const reminder of readReminders()) {
      if (reminder.status === 'pending') {
        this.schedule(reminder);
      }
    }
  }

  private schedule(reminder: AiReminderItem) {
    const delay = Date.parse(reminder.dueAt) - Date.now();
    if (delay <= 0) {
      this.fire(reminder.id);
      return;
    }
    const timer = setTimeout(() => this.fire(reminder.id), Math.min(delay, MAX_TIMEOUT_MS));
    this.timers.set(reminder.id, timer);
  }

  private fire(id: string) {
    this.timers.delete(id);
    const reminders = readReminders();
    const reminder = reminders.find((entry) => entry.id === id);
    if (!reminder || reminder.status !== 'pending') {
      return;
    }

    const fired: AiReminderItem = { ...reminder, status: 'fired' };
    writeReminders(reminders.map((entry) => (entry.id === id ? fired : entry)));

    if (Notification.isSupported()) {
      new Notification({
        title: 'Desktop Buddy 提醒',
        body: fired.title
      }).show();
    }

    this.options.onFire(fired);
  }
}
