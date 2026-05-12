import type { PetSettings, PetStats, PetVisualState } from '../shared/types';
import { DEFAULT_THEME_ID, normalizeThemeId, resolveBehavior } from './themeRegistry';

const clampStat = (value: unknown, fallback: number) => {
  const numeric = typeof value === 'number' ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(numeric)));
};

const legacyModeToVisualState: Record<string, PetVisualState> = {
  idle: 'idle',
  happy: 'happy',
  sleepy: 'sleepy',
  dragging: 'dragging',
  sleeping: 'sleeping'
};

export const initialStats: PetStats = {
  mood: 72,
  energy: 78,
  hunger: 28,
  intimacy: 35,
  behavior: {
    behavior: 'idleMotion',
    variant: 'default',
    message: '今天也在桌面陪你。'
  },
  resolvedBehavior: resolveBehavior(DEFAULT_THEME_ID, {
    behavior: 'idleMotion',
    variant: 'default',
    message: '今天也在桌面陪你。'
  }),
  visualState: 'idle',
  message: '今天也在桌面陪你。'
};

export const initialSettings: PetSettings = {
  size: 100,
  opacity: 100,
  pet: DEFAULT_THEME_ID
};

export function normalizePetSettings(settings: Partial<PetSettings> | undefined): PetSettings {
  const legacyTheme = (settings as Partial<PetSettings> & { theme?: string } | undefined)?.theme;
  const requestedPet = settings?.pet ?? legacyTheme;

  return {
    size: Math.max(45, Math.min(140, Math.round(settings?.size ?? initialSettings.size))),
    opacity: Math.max(45, Math.min(100, Math.round(settings?.opacity ?? initialSettings.opacity))),
    pet: normalizeThemeId(requestedPet)
  };
}

export function normalizePetStats(stats: Partial<PetStats> | undefined): PetStats {
  const legacyMode = (stats as Partial<PetStats> & { mode?: string } | undefined)?.mode;
  const behavior = stats?.behavior ?? initialStats.behavior;
  const resolvedBehavior = stats?.resolvedBehavior ?? resolveBehavior(DEFAULT_THEME_ID, behavior);
  const visualState = stats?.visualState ?? (legacyMode ? legacyModeToVisualState[legacyMode] : undefined) ?? initialStats.visualState;

  return {
    mood: clampStat(stats?.mood, initialStats.mood),
    energy: clampStat(stats?.energy, initialStats.energy),
    hunger: clampStat(stats?.hunger, initialStats.hunger),
    intimacy: clampStat(stats?.intimacy, initialStats.intimacy),
    behavior,
    resolvedBehavior,
    visualState,
    message: stats?.message ?? behavior.message ?? initialStats.message
  };
}
