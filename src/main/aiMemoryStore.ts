import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiMemoryDraft, AiMemoryItem } from '../shared/types';

const MAX_MEMORY_ITEMS = 80;
const MAX_MEMORY_LENGTH = 240;

function memoryFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-memory.json');
}

function createId() {
  return `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeMemoryType(value: unknown): AiMemoryItem['type'] {
  return value === 'routine' || value === 'relationship' || value === 'task' || value === 'preference' ? value : 'preference';
}

function normalizeMemoryItem(value: Partial<AiMemoryItem> | undefined): AiMemoryItem | null {
  const content = typeof value?.content === 'string' ? value.content.trim().slice(0, MAX_MEMORY_LENGTH) : '';
  if (!content) {
    return null;
  }

  const now = new Date().toISOString();
  const confidence = typeof value?.confidence === 'number' ? Math.max(0, Math.min(1, value.confidence)) : 1;

  return {
    id: typeof value?.id === 'string' && value.id ? value.id : createId(),
    type: normalizeMemoryType(value?.type),
    content,
    source: value?.source === 'explicit_user' ? 'explicit_user' : 'manual',
    confidence,
    createdAt: typeof value?.createdAt === 'string' ? value.createdAt : now,
    updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : now
  };
}

function readMemoryItems(): AiMemoryItem[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(memoryFile(), 'utf8')) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((entry) => normalizeMemoryItem(entry as Partial<AiMemoryItem>))
      .filter((entry): entry is AiMemoryItem => Boolean(entry))
      .slice(0, MAX_MEMORY_ITEMS);
  } catch {
    return [];
  }
}

function writeMemoryItems(items: AiMemoryItem[]) {
  fs.mkdirSync(path.dirname(memoryFile()), { recursive: true });
  fs.writeFileSync(memoryFile(), JSON.stringify(items.slice(0, MAX_MEMORY_ITEMS), null, 2), 'utf8');
}

export function listAiMemories() {
  return readMemoryItems();
}

export function addAiMemory(draft: AiMemoryDraft) {
  const item = normalizeMemoryItem({
    ...draft,
    id: createId(),
    source: 'manual',
    confidence: 1
  });
  if (!item) {
    throw new Error('记忆内容不能为空。');
  }

  const items = [item, ...readMemoryItems()].slice(0, MAX_MEMORY_ITEMS);
  writeMemoryItems(items);
  return item;
}

export function deleteAiMemory(id: string) {
  const before = readMemoryItems();
  const after = before.filter((item) => item.id !== id);
  writeMemoryItems(after);
  return after.length !== before.length;
}

export function clearAiMemories() {
  writeMemoryItems([]);
}

export function summarizeAiMemories(limit = 8) {
  const items = readMemoryItems().slice(0, limit);
  if (items.length === 0) {
    return undefined;
  }

  return items.map((item) => `${item.type}: ${item.content}`).join('\n');
}
