import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { NotificationHistoryEntry, PetNotificationItem } from '../shared/types';

const MAX_HISTORY = 200;

function historyFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-notification-history.json');
}

function normalizeEntry(value: Partial<NotificationHistoryEntry> | undefined): NotificationHistoryEntry | null {
  if (!value || typeof value.id !== 'string' || typeof value.message !== 'string') {
    return null;
  }
  return {
    id: value.id,
    kind: value.kind === 'ai' || value.kind === 'routine' || value.kind === 'reminder' || value.kind === 'plugin' || value.kind === 'tool' || value.kind === 'system' ? value.kind : 'system',
    priority: value.priority === 'low' || value.priority === 'normal' || value.priority === 'high' || value.priority === 'urgent' ? value.priority : 'normal',
    message: value.message.slice(0, 200),
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    firedAt: typeof value.firedAt === 'string' ? value.firedAt : new Date().toISOString()
  };
}

function readHistory(): NotificationHistoryEntry[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(historyFile(), 'utf8'));
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((entry) => normalizeEntry(entry as Partial<NotificationHistoryEntry>))
      .filter((entry): entry is NotificationHistoryEntry => Boolean(entry))
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function writeHistory(items: NotificationHistoryEntry[]) {
  fs.mkdirSync(path.dirname(historyFile()), { recursive: true });
  fs.writeFileSync(historyFile(), JSON.stringify(items.slice(0, MAX_HISTORY), null, 2), 'utf8');
}

export function appendNotification(item: PetNotificationItem, firedAt: number) {
  const history = readHistory();
  history.unshift({
    id: item.id,
    kind: item.kind,
    priority: item.priority,
    message: item.message,
    createdAt: new Date(item.createdAt).toISOString(),
    firedAt: new Date(firedAt).toISOString()
  });
  writeHistory(history);
}

export function listNotificationHistory(limit = 50): NotificationHistoryEntry[] {
  return readHistory().slice(0, Math.min(limit, MAX_HISTORY));
}

export function clearNotificationHistory() {
  writeHistory([]);
}

export function notificationHistoryStats() {
  const history = readHistory();
  return {
    count: history.length,
    oldestAt: history.length > 0 ? history[history.length - 1].createdAt : undefined,
    newestAt: history.length > 0 ? history[0].createdAt : undefined
  };
}
