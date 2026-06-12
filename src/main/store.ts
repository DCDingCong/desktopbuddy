import { app, BrowserWindow, Rectangle, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PetSettings, PetStats } from '../shared/types';
import { initialStats, normalizePetSettings, normalizePetStats } from './petState';

interface StoredState {
  schemaVersion?: number;
  stats: PetStats;
  settings: PetSettings;
  bounds?: Pick<Rectangle, 'x' | 'y' | 'width' | 'height'>;
}

const stateFile = () => path.join(app.getPath('userData'), 'desktop-buddy-state.json');

export function loadStoredState(): StoredState {
  try {
    const raw = fs.readFileSync(stateFile(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      stats: normalizePetStats(parsed.stats),
      settings: normalizePetSettings(parsed.settings),
      bounds: parsed.bounds
    };
  } catch {
    return { stats: initialStats, settings: normalizePetSettings(undefined) };
  }
}

export function saveStoredState(state: StoredState) {
  fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
  fs.writeFileSync(stateFile(), JSON.stringify({ ...state, schemaVersion: 2 }, null, 2), 'utf8');
}

export function defaultBounds(width: number, height: number) {
  const area = screen.getPrimaryDisplay().workArea;
  return {
    width,
    height,
    x: area.x + area.width - width - 28,
    y: area.y + area.height - height - 28
  };
}

export function keepWindowInWorkArea(window: BrowserWindow) {
  const bounds = window.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const next = {
    ...bounds,
    x: Math.min(Math.max(bounds.x, area.x), area.x + area.width - bounds.width),
    y: Math.min(Math.max(bounds.y, area.y), area.y + area.height - bounds.height)
  };

  if (next.x !== bounds.x || next.y !== bounds.y) {
    window.setBounds(next);
  }
}

export function snapWindowToWorkAreaEdges(window: BrowserWindow, threshold: number) {
  const bounds = window.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const right = area.x + area.width - bounds.width;
  const bottom = area.y + area.height - bounds.height;
  const next = { ...bounds };

  if (Math.abs(bounds.x - area.x) <= threshold) {
    next.x = area.x;
  } else if (Math.abs(bounds.x - right) <= threshold) {
    next.x = right;
  }

  if (Math.abs(bounds.y - area.y) <= threshold) {
    next.y = area.y;
  } else if (Math.abs(bounds.y - bottom) <= threshold) {
    next.y = bottom;
  }

  if (next.x !== bounds.x || next.y !== bounds.y) {
    window.setBounds(next);
  }
}
