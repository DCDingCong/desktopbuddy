import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiValidationRecord } from '../shared/types';

function validationFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-validation.json');
}

function readRecords(): AiValidationRecord[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(validationFile(), 'utf8')) as unknown;
    return Array.isArray(parsed) ? (parsed as AiValidationRecord[]).slice(0, 80) : [];
  } catch {
    return [];
  }
}

function writeRecords(records: AiValidationRecord[]) {
  fs.mkdirSync(path.dirname(validationFile()), { recursive: true });
  fs.writeFileSync(validationFile(), JSON.stringify(records.slice(0, 80), null, 2), 'utf8');
}

export function addAiValidationRecord(record: AiValidationRecord) {
  writeRecords([record, ...readRecords()]);
  return record;
}

export function listAiValidationRecords() {
  return readRecords();
}
