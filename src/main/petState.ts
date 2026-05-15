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

const initialBehavior = {
  behavior: 'idleMotion' as const,
  variant: 'default',
  message: '今天也在桌面陪你。'
};

export const initialStats: PetStats = {
  mood: 72,
  energy: 78,
  hunger: 28,
  intimacy: 35,
  behavior: initialBehavior,
  resolvedBehavior: resolveBehavior(DEFAULT_THEME_ID, initialBehavior),
  visualState: 'idle',
  message: '今天也在桌面陪你。',
  attentionActive: false,
  lastInteractionAt: Date.now(),
  lastRoutineAt: 0,
  statusText: '它今天也在桌面陪你。',
  relationshipLevel: 'new'
};

export const initialSettings: PetSettings = {
  size: 100,
  opacity: 100,
  pet: DEFAULT_THEME_ID,
  routineEnabled: true,
  routineIntensity: 'standard',
  quietHoursEnabled: true,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  bubbleEnabled: true,
  launchAtLogin: false,
  clickThrough: false,
  edgeSnapEnabled: true,
  edgeSnapThreshold: 24,
  displayMode: 'remembered',
  globalShortcutEnabled: true,
  globalShortcut: 'CommandOrControl+Alt+B',
  globalShortcutAction: 'quickMenu',
  diagnosticsEnabled: true
};

function normalizeClock(value: unknown, fallback: string) {
  if (typeof value !== 'string') {
    return fallback;
  }
  return /^\d{2}:\d{2}$/.test(value) ? value : fallback;
}

export function normalizePetSettings(settings: Partial<PetSettings> | undefined): PetSettings {
  const legacyTheme = (settings as Partial<PetSettings> & { theme?: string } | undefined)?.theme;
  const requestedPet = settings?.pet ?? legacyTheme;
  const intensity = settings?.routineIntensity;
  const displayMode = settings?.displayMode;
  const globalShortcutAction = settings?.globalShortcutAction;

  return {
    size: Math.max(28, Math.min(170, Math.round(settings?.size ?? initialSettings.size))),
    opacity: Math.max(35, Math.min(100, Math.round(settings?.opacity ?? initialSettings.opacity))),
    pet: normalizeThemeId(requestedPet),
    routineEnabled: typeof settings?.routineEnabled === 'boolean' ? settings.routineEnabled : initialSettings.routineEnabled,
    routineIntensity:
      intensity === 'quiet' || intensity === 'standard' || intensity === 'active' ? intensity : initialSettings.routineIntensity,
    quietHoursEnabled:
      typeof settings?.quietHoursEnabled === 'boolean' ? settings.quietHoursEnabled : initialSettings.quietHoursEnabled,
    quietHoursStart: normalizeClock(settings?.quietHoursStart, initialSettings.quietHoursStart),
    quietHoursEnd: normalizeClock(settings?.quietHoursEnd, initialSettings.quietHoursEnd),
    bubbleEnabled: typeof settings?.bubbleEnabled === 'boolean' ? settings.bubbleEnabled : initialSettings.bubbleEnabled,
    launchAtLogin: typeof settings?.launchAtLogin === 'boolean' ? settings.launchAtLogin : initialSettings.launchAtLogin,
    clickThrough: typeof settings?.clickThrough === 'boolean' ? settings.clickThrough : initialSettings.clickThrough,
    edgeSnapEnabled:
      typeof settings?.edgeSnapEnabled === 'boolean' ? settings.edgeSnapEnabled : initialSettings.edgeSnapEnabled,
    edgeSnapThreshold: Math.max(
      0,
      Math.min(80, Math.round(settings?.edgeSnapThreshold ?? initialSettings.edgeSnapThreshold))
    ),
    displayMode:
      displayMode === 'primary' || displayMode === 'current' || displayMode === 'remembered'
        ? displayMode
        : initialSettings.displayMode,
    globalShortcutEnabled:
      typeof settings?.globalShortcutEnabled === 'boolean'
        ? settings.globalShortcutEnabled
        : initialSettings.globalShortcutEnabled,
    globalShortcut:
      typeof settings?.globalShortcut === 'string' && settings.globalShortcut.trim()
        ? settings.globalShortcut.trim()
        : initialSettings.globalShortcut,
    globalShortcutAction:
      globalShortcutAction === 'quickMenu' || globalShortcutAction === 'aiChat' || globalShortcutAction === 'togglePet'
        ? globalShortcutAction
        : initialSettings.globalShortcutAction,
    diagnosticsEnabled:
      typeof settings?.diagnosticsEnabled === 'boolean' ? settings.diagnosticsEnabled : initialSettings.diagnosticsEnabled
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
    message: stats?.message ?? behavior.message ?? initialStats.message,
    attentionActive: Boolean(stats?.attentionActive),
    attentionPoint: stats?.attentionPoint,
    routineSegment: stats?.routineSegment,
    lastInteractionAt: typeof stats?.lastInteractionAt === 'number' ? stats.lastInteractionAt : Date.now(),
    lastRoutineAt: typeof stats?.lastRoutineAt === 'number' ? stats.lastRoutineAt : 0,
    statusText: stats?.statusText ?? initialStats.statusText,
    relationshipLevel:
      stats?.relationshipLevel === 'familiar' || stats?.relationshipLevel === 'close' ? stats.relationshipLevel : 'new'
  };
}
