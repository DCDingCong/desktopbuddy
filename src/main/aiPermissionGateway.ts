import { app, dialog, type BrowserWindow, type MessageBoxOptions } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AiDecision,
  AiPermissionRecord,
  AiPermissionRequest,
  AiToolCallRecord,
  AiToolCallRequest
} from '../shared/types';

const MAX_RECORDS = 120;

interface AuditStore {
  permissions: AiPermissionRecord[];
  tools: AiToolCallRecord[];
}

function auditFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-audit.json');
}

function createId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function readStore(): AuditStore {
  try {
    const parsed = JSON.parse(fs.readFileSync(auditFile(), 'utf8')) as Partial<AuditStore>;
    return {
      permissions: Array.isArray(parsed.permissions) ? parsed.permissions.slice(0, MAX_RECORDS) : [],
      tools: Array.isArray(parsed.tools) ? parsed.tools.slice(0, MAX_RECORDS) : []
    };
  } catch {
    return { permissions: [], tools: [] };
  }
}

function writeStore(store: AuditStore) {
  fs.mkdirSync(path.dirname(auditFile()), { recursive: true });
  fs.writeFileSync(
    auditFile(),
    JSON.stringify(
      {
        permissions: store.permissions.slice(0, MAX_RECORDS),
        tools: store.tools.slice(0, MAX_RECORDS)
      },
      null,
      2
    ),
    'utf8'
  );
}

function recordPermission(request: AiPermissionRequest, decision: AiDecision) {
  const store = readStore();
  const record: AiPermissionRecord = {
    id: createId('perm'),
    kind: request.kind,
    title: request.title,
    reason: request.reason,
    decision,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    scopeAlias: request.kind,
    dataKind: request.kind.startsWith('screen') ? 'screen' : request.kind.startsWith('files') ? 'file' : 'tool'
  };
  writeStore({ ...store, permissions: [record, ...store.permissions] });
  return record;
}

function recordToolCall(request: AiToolCallRequest, decision: AiDecision) {
  const store = readStore();
  const record: AiToolCallRecord = {
    id: request.id || createId('tool'),
    tool: request.tool,
    risk: request.risk,
    reason: request.reason,
    decision,
    argsPreview: request.argsPreview,
    createdAt: nowIso()
  };
  writeStore({ ...store, tools: [record, ...store.tools] });
  return record;
}

function clipped(value: string, max = 520) {
  return value.length > max ? `${value.slice(0, max)}...` : value;
}

export async function requestAiPermission(request: AiPermissionRequest, parentWindow?: BrowserWindow | null) {
  const detail = [request.reason, request.dataPreview ? `\n数据预览：\n${clipped(request.dataPreview)}` : ''].join('');
  const options: MessageBoxOptions = {
    type: 'question',
    title: request.title,
    message: request.title,
    detail,
    buttons: ['允许一次', '拒绝'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  };
  const result = parentWindow ? await dialog.showMessageBox(parentWindow, options) : await dialog.showMessageBox(options);
  return recordPermission(request, result.response === 0 ? 'approved' : 'denied');
}

export async function confirmAiToolCall(request: AiToolCallRequest, parentWindow?: BrowserWindow | null) {
  if (request.risk === 'blocked') {
    return recordToolCall(request, 'denied');
  }

  const detail = [
    `工具：${request.tool}`,
    `风险：${request.risk}`,
    `原因：${request.reason}`,
    `参数预览：\n${clipped(JSON.stringify(request.argsPreview, null, 2))}`
  ].join('\n\n');
  const options: MessageBoxOptions = {
    type: request.risk === 'high' ? 'warning' : 'question',
    title: '确认 AI 工具调用',
    message: '允许这次工具调用吗？',
    detail,
    buttons: ['允许一次', '拒绝'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  };
  const result = parentWindow ? await dialog.showMessageBox(parentWindow, options) : await dialog.showMessageBox(options);
  return recordToolCall(request, result.response === 0 ? 'approved' : 'denied');
}

export function listAiPermissionRecords() {
  return readStore().permissions;
}

export function listAiToolCallRecords() {
  return readStore().tools;
}

export function clearAiAuditRecords() {
  writeStore({ permissions: [], tools: [] });
}

export function revokeAiPermissionRecord(id: string) {
  const store = readStore();
  let revoked: AiPermissionRecord | undefined;
  const permissions = store.permissions.map((record) => {
    if (record.id !== id || record.revokedAt) {
      return record;
    }
    revoked = { ...record, revokedAt: nowIso() };
    return revoked;
  });
  writeStore({ ...store, permissions });
  return revoked;
}
