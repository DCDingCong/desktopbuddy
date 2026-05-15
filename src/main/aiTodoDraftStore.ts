import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiTodoDraft } from '../shared/types';

function todoFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-todo-drafts.json');
}

function readTodos(): AiTodoDraft[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(todoFile(), 'utf8')) as unknown;
    return Array.isArray(parsed) ? (parsed as AiTodoDraft[]).slice(0, 120) : [];
  } catch {
    return [];
  }
}

function writeTodos(todos: AiTodoDraft[]) {
  fs.mkdirSync(path.dirname(todoFile()), { recursive: true });
  fs.writeFileSync(todoFile(), JSON.stringify(todos.slice(0, 120), null, 2), 'utf8');
}

export function listAiTodoDrafts() {
  return readTodos();
}

export function createAiTodoDraft(title: string) {
  const normalized = title.trim().slice(0, 100);
  if (!normalized) {
    throw new Error('待办内容不能为空。');
  }
  const todo: AiTodoDraft = {
    id: `todo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    title: normalized,
    createdAt: new Date().toISOString(),
    source: 'aiTool'
  };
  writeTodos([todo, ...readTodos()]);
  return todo;
}
