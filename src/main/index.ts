import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  type Event,
  type MenuItemConstructorOptions,
  type OpenDialogOptions,
  type WebContentsConsoleMessageEventParams
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import type {
  AiConversationMessage,
  AiMemoryDraft,
  AiPermissionRequest,
  AiProviderConfig,
  AiReminderDraft,
  AiSendMessageInput,
  AiToolPlan,
  AiToolCallRequest,
  DiagnosticsSnapshot,
  LocalEventKind,
  LocalEventRequest,
  LocalEventResponse,
  PetAction,
  PetBehaviorIntent,
  PetNotificationKind,
  PetNotificationPriority,
  PetRuntimeEvent,
  PetSettings,
  PetStats
} from '../shared/types';
import { getActiveWindowMetadata } from './activeWindowService';
import { applyPetAction, applyPetBehaviorIntent, applyPetRuntimeEvent } from './behaviorEngine';
import { animateBreathingFloat, springSnapTo, startPhysicsLoop } from './physicsAnimator';
import { appendNotification, clearNotificationHistory, listNotificationHistory, notificationHistoryStats } from './notificationHistory';
import { analyzeImage, saveGeneratedTheme, selectImageForAnalysis } from './themeGenerator';
import { checkForUpdates, getLastCheck, openReleasePage, startAutoCheck, type UpdateInfo } from './versionChecker';
import { loadAiConfig, normalizeAiConfig, saveAiConfig, setAiApiKey, toSafeAiConfig } from './aiConfigStore';
import { addAiMemory, clearAiMemories, deleteAiMemory, listAiMemories, summarizeAiMemories } from './aiMemoryStore';
import { AiOrchestrator } from './aiOrchestrator';
import { askVisionProvider, validateAiProvider } from './aiProviderRegistry';
import {
  clearAiAuditRecords,
  confirmAiToolCall,
  listAiPermissionRecords,
  listAiToolCallRecords,
  requestAiPermission,
  revokeAiPermissionRecord
} from './aiPermissionGateway';
import { AiReminderRuntime } from './aiReminderRuntime';
import { createAiTodoDraft, listAiTodoDrafts } from './aiTodoDraftStore';
import { addAiValidationRecord, listAiValidationRecords } from './aiValidationStore';
import { createLifeRoutineScheduler } from './lifeRoutineScheduler';
import { LocalEventServer } from './localEventServer';
import { PetNotificationQueue } from './petNotificationQueue';
import { initialSettings, initialStats, normalizePetSettings } from './petState';
import { createPetTray } from './tray';
import {
  defaultBounds,
  keepWindowInWorkArea,
  loadStoredState,
  saveStoredState,
  snapWindowToWorkAreaEdges
} from './store';
import {
  deleteUserTheme,
  DEFAULT_THEME_ID,
  getTheme,
  getThemeRuntimeAssets,
  importThemeZip,
  listThemes,
  reloadThemes,
  resolveBehavior,
  setUserThemeEnabled,
  userThemesPath,
  validateTheme
} from './themeRegistry';
import { assetUrlFromPath, registerAssetProtocol } from './assetProtocol';

const PET_WIDTH = 380;
const PET_HEIGHT = 500;
const SETTINGS_WIDTH = 360;
const SETTINGS_HEIGHT = 720;
const AI_CHAT_WIDTH = 460;
const AI_CHAT_HEIGHT = 640;
const QUICK_MENU_WIDTH = 260;
const QUICK_MENU_HEIGHT = 220;
const SCREEN_REGION_WIDTH = 720;
const SCREEN_REGION_HEIGHT = 520;
const SPIKE_WIDTH = 760;
const SPIKE_HEIGHT = 620;

let mainWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let aiChatWindow: BrowserWindow | null = null;
let quickMenuWindow: BrowserWindow | null = null;
let screenRegionWindow: BrowserWindow | null = null;
let live2DSpikeWindow: BrowserWindow | null = null;
let pendingScreenRegionResolve:
  | ((rect: { x: number; y: number; width: number; height: number } | null) => void)
  | null = null;
let stats: PetStats = initialStats;
let settings: PetSettings = initialSettings;
let aiConfig: AiProviderConfig = normalizeAiConfig(undefined);
let isQuitting = false;
let globalShortcutRegistered = false;
let stopCurrentAnimation: (() => void) | undefined;
const recentRendererErrors: string[] = [];
const interactionCooldowns = new Map<string, number>();
function isQuietNow() {
  if (!settings.quietHoursEnabled) {
    return false;
  }
  const [startHour, startMinute] = settings.quietHoursStart.split(':').map(Number);
  const [endHour, endMinute] = settings.quietHoursEnd.split(':').map(Number);
  if ([startHour, startMinute, endHour, endMinute].some((value) => Number.isNaN(value))) {
    return false;
  }
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  return start <= end ? current >= start && current < end : current >= start || current < end;
}

const notificationQueue = new PetNotificationQueue({
  dispatch: (intent) => dispatchAiBehavior(intent),
  isQuiet: isQuietNow,
  onFired: (item, firedAt) => appendNotification(item, firedAt)
});
const lifeRoutineScheduler = createLifeRoutineScheduler({
  getStats: () => stats,
  getTheme: () => getTheme(settings.pet),
  getSettings: () => settings,
  trigger: (segmentId, now) => {
    dispatchRuntimeEvent({ type: 'routine-trigger', payload: { segmentId, now } });
    maybeRunIdleMicroMove(segmentId);
  }
});
const aiReminderRuntime = new AiReminderRuntime({
  onFire: (reminder) => {
    enqueueNotification({
      kind: 'reminder',
      priority: 'high',
      message: `提醒：${reminder.title}`,
      ttlMs: 4200,
      behavior: {
        behavior: 'aiSuccess',
        variant: 'reminder',
        mood: 'happy'
      },
      dedupeKey: `reminder:${reminder.id}`
    });
    broadcastAiStatus();
  }
});
const aiOrchestrator = new AiOrchestrator({
  getConfig: () => aiConfig,
  getStats: () => stats,
  getSettings: () => settings,
  getTheme: () => getTheme(settings.pet),
  getMemorySummary: () => summarizeAiMemories(),
  getActiveWindow: () => getActiveWindowMetadata(),
  emitStatus: (status) => broadcastAiStatus(status),
  emitConversation: (messages) => broadcastAiConversation(messages),
  dispatchBehavior: (intent) =>
    enqueueNotification({
      kind: 'ai',
      priority: intent.behavior === 'aiError' || intent.behavior === 'aiNeedConfirm' ? 'high' : 'normal',
      message: intent.message ?? '',
      ttlMs: intent.ttlMs ?? 2600,
      behavior: intent,
      dedupeKey: `ai:${intent.behavior}`
    }),
  executeToolPlan: (plan) => executeAiToolPlan(plan)
});
const localEventServer = new LocalEventServer({
  onEvent: (event) => handleLocalEvent(event)
});

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.setAppUserModelId('com.desktopbuddy.app');

function getIconPath() {
  return path.join(app.getAppPath(), 'assets', 'desktop-buddy.ico');
}

function getLive2DSpikeAssets() {
  const assetDir = path.join(app.getAppPath(), 'assets', 'live2d-spike');
  const corePath = path.join(assetDir, 'live2dcubismcore.min.js');
  const modelPath = path.join(assetDir, 'model', 'model.model3.json');

  return {
    assetDir,
    coreUrl: assetUrlFromPath(corePath),
    modelUrl: assetUrlFromPath(modelPath),
    coreExists: fs.existsSync(corePath),
    modelExists: fs.existsSync(modelPath)
  };
}

function persist() {
  if (!mainWindow) {
    return;
  }
  const bounds = mainWindow.getBounds();

  saveStoredState({
    stats,
    settings,
    bounds: {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height
    }
  });
}

function activeParentWindow() {
  return settingsWindow ?? aiChatWindow ?? mainWindow ?? undefined;
}

function broadcastStats() {
  mainWindow?.webContents.send('pet:stats', stats);
  settingsWindow?.webContents.send('pet:stats', stats);
}

function broadcastSettings() {
  mainWindow?.webContents.send('pet:settings', settings);
  settingsWindow?.webContents.send('pet:settings', settings);
  aiChatWindow?.webContents.send('pet:settings', settings);
}

function broadcastAiStatus(status = aiOrchestrator.getStatus()) {
  settingsWindow?.webContents.send('ai:status', status);
  aiChatWindow?.webContents.send('ai:status', status);
}

function broadcastAiConversation(messages: AiConversationMessage[] = aiOrchestrator.getConversation()) {
  aiChatWindow?.webContents.send('ai:conversation', messages);
}

function enqueueNotification(options: {
  kind: PetNotificationKind;
  priority: PetNotificationPriority;
  message: string;
  ttlMs: number;
  behavior: PetBehaviorIntent;
  dedupeKey?: string;
}) {
  const item = notificationQueue.enqueue(options);
  stats = {
    ...stats,
    notificationQueueLength: notificationQueue.length()
  };
  broadcastStats();
  return item;
}

function dispatchAiBehavior(intent: PetBehaviorIntent) {
  stats = applyPetBehaviorIntent(stats, intent, settings.pet);
  stats = {
    ...stats,
    notificationQueueLength: notificationQueue.length()
  };
  broadcastStats();
  persist();
}

function applyDesktopSettings() {
  app.setLoginItemSettings({
    openAtLogin: settings.launchAtLogin,
    path: process.execPath
  });

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIgnoreMouseEvents(settings.clickThrough, { forward: true });
  }

  globalShortcut.unregisterAll();
  globalShortcutRegistered = false;
  if (settings.globalShortcutEnabled && settings.globalShortcut) {
    globalShortcutRegistered = globalShortcut.register(settings.globalShortcut, () => {
      if (settings.globalShortcutAction === 'aiChat') {
        openAiChatWindow();
        return;
      }
      if (settings.globalShortcutAction === 'togglePet') {
        togglePetWindow();
        return;
      }
      openQuickMenuWindow();
    });
  }
}

function togglePetWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.showInactive();
  }
}

function currentDisplayBounds() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return screen.getDisplayMatching(mainWindow.getBounds()).workArea;
  }
  return screen.getPrimaryDisplay().workArea;
}

async function executeAiToolPlan(plan: AiToolPlan) {
  const record = await confirmAiToolCall(
    {
      id: `tool_${Date.now()}`,
      tool: plan.tool,
      risk: 'low',
      reason: plan.reason,
      argsPreview: plan.args,
      requiresConfirm: true
    },
    aiChatWindow ?? settingsWindow ?? mainWindow
  );
  if (record.decision !== 'approved') {
    throw new Error('工具调用已取消。');
  }

  if (plan.tool === 'createReminder' || plan.tool === 'startTimer') {
    const reminder = aiReminderRuntime.create(
      {
        title: String(plan.args.title ?? (plan.tool === 'startTimer' ? '计时器' : '提醒')).slice(0, 80),
        afterMinutes: Number(plan.args.afterMinutes ?? 1)
      },
      'aiTool'
    );
    return `${plan.tool === 'startTimer' ? '计时器' : '提醒'}已创建：${new Date(reminder.dueAt).toLocaleString('zh-CN')}`;
  }

  if (plan.tool === 'createTodoDraft') {
    const todo = createAiTodoDraft(String(plan.args.title ?? '待办'));
    return `待办草稿已记录：${todo.title}`;
  }

  throw new Error('不支持的工具调用。');
}

function applyWindowSettings() {
  if (!mainWindow) {
    return;
  }

  const nextOpacity = Math.max(35, Math.min(100, settings.opacity)) / 100;
  mainWindow.setOpacity(nextOpacity);
  mainWindow.setIgnoreMouseEvents(settings.clickThrough, { forward: true });

  const nextWidth = Math.round(PET_WIDTH * (settings.size / 100));
  const nextHeight = Math.round(PET_HEIGHT * (settings.size / 100));
  const bounds = mainWindow.getBounds();
  if (bounds.width !== nextWidth || bounds.height !== nextHeight) {
    mainWindow.setBounds({
      x: bounds.x + bounds.width - nextWidth,
      y: bounds.y + bounds.height - nextHeight,
      width: nextWidth,
      height: nextHeight
    });
    keepWindowInWorkArea(mainWindow);
  }
}

function updateSettings(next: Partial<PetSettings>) {
  settings = normalizePetSettings({ ...settings, ...next });
  stats = {
    ...stats,
    resolvedBehavior: resolveBehavior(settings.pet, stats.behavior)
  };
  applyDesktopSettings();
  applyWindowSettings();
  broadcastStats();
  broadcastSettings();
  persist();
  return settings;
}

function dispatchRuntimeEvent(event: PetRuntimeEvent) {
  stats = applyPetRuntimeEvent(stats, event, settings.pet);
  broadcastStats();
  if (event.type !== 'attention-move') {
    persist();
  }
  return stats;
}

function updateStats(action: PetAction) {
  stats = applyPetAction(stats, action, settings.pet);
  broadcastStats();
  persist();
  return stats;
}

function resetPosition() {
  if (!mainWindow) {
    return;
  }
  const width = Math.round(PET_WIDTH * (settings.size / 100));
  const height = Math.round(PET_HEIGHT * (settings.size / 100));
  const area = currentDisplayBounds();
  mainWindow.setBounds({
    width,
    height,
    x: area.x + area.width - width - 28,
    y: area.y + area.height - height - 28
  });
  persist();
}

function animateWindowTo(next: { x: number; y: number; width?: number; height?: number }, steps = 6) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  const start = mainWindow.getBounds();
  const target = { ...start, ...next };
  let frame = 0;
  const tick = () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    frame += 1;
    const t = frame / steps;
    const ease = 1 - Math.pow(1 - t, 2);
    mainWindow.setBounds({
      width: target.width,
      height: target.height,
      x: Math.round(start.x + (target.x - start.x) * ease),
      y: Math.round(start.y + (target.y - start.y) * ease)
    });
    if (frame < steps) {
      setTimeout(tick, 16);
    } else {
      keepWindowInWorkArea(mainWindow);
      persist();
    }
  };
  tick();
}

function finishDragRelease(vx = 0, vy = 0) {
  stopCurrentAnimation?.();
  stopCurrentAnimation = undefined;
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  const bounds = mainWindow.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const right = area.x + area.width - bounds.width;
  const bottom = area.y + area.height - bounds.height;
  const threshold = settings.edgeSnapEnabled ? Math.max(settings.edgeSnapThreshold, 28) : 0;
  const target = { ...bounds };
  let snapped = false;

  if (threshold && Math.abs(bounds.x - area.x) <= threshold) {
    target.x = area.x;
    snapped = true;
  } else if (threshold && Math.abs(bounds.x - right) <= threshold) {
    target.x = right;
    snapped = true;
  }

  if (threshold && Math.abs(bounds.y - area.y) <= threshold) {
    target.y = area.y;
    snapped = true;
  } else if (threshold && Math.abs(bounds.y - bottom) <= threshold) {
    target.y = bottom;
    snapped = true;
  }

  if (snapped) {
    stopCurrentAnimation = springSnapTo(mainWindow, target.x, target.y, bounds.width, bounds.height, area, 3, () => persist());
  } else {
    const speed = Math.sqrt(vx * vx + vy * vy);
    if (speed > 50) {
      stopCurrentAnimation = startPhysicsLoop(
        mainWindow,
        { x: bounds.x, y: bounds.y, vx, vy },
        area,
        bounds.width,
        bounds.height,
        {},
        () => persist()
      );
    } else {
      stopCurrentAnimation = startPhysicsLoop(
        mainWindow,
        { x: bounds.x, y: bounds.y, vx: 0, vy: 20 },
        area,
        bounds.width,
        bounds.height,
        { gravity: 600, restitution: 0.2, maxBounces: 1 },
        () => persist()
      );
    }
  }
}

function maybeRunIdleMicroMove(segmentId: string) {
  stopCurrentAnimation?.();
  stopCurrentAnimation = undefined;
  if (!mainWindow || mainWindow.isDestroyed() || settings.clickThrough || isQuietNow()) {
    return;
  }
  if (stats.behavior.behavior === 'aiThinking' || stats.behavior.behavior === 'aiSpeaking' || stats.behavior.behavior === 'dragReaction') {
    return;
  }
  if (segmentId !== 'idleLong' && segmentId !== 'focusTime') {
    return;
  }
  const bounds = mainWindow.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  stopCurrentAnimation = animateBreathingFloat(mainWindow, bounds.x, bounds.y, bounds.width, bounds.height, area, () => persist());
}

function buildPetMenu() {
  const theme = getTheme(settings.pet);
  const now = Date.now();
  const template: MenuItemConstructorOptions[] = [
    { label: `主题：${theme?.displayName ?? settings.pet}`, enabled: false },
    { type: 'separator' }
  ];

  for (const interaction of theme?.interactions ?? []) {
    const label = interaction.behavior === 'lifeRoutine.rest' && stats.visualState === 'sleeping' ? '叫醒' : interaction.label;
    const cooldownKey = `${settings.pet}:${interaction.id}`;
    const availableAt = interactionCooldowns.get(cooldownKey) ?? 0;
    const coolingDown = now < availableAt;

    template.push({
      label: coolingDown ? `${label}（稍等）` : label,
      enabled: !coolingDown,
      click: () => {
        if (interaction.cooldownMs) {
          interactionCooldowns.set(cooldownKey, Date.now() + interaction.cooldownMs);
        }
        dispatchRuntimeEvent({
          type: 'interaction-trigger',
          payload: {
            behaviorRef:
              interaction.behavior === 'lifeRoutine.rest' && stats.visualState === 'sleeping'
                ? 'lifeRoutine.wake'
                : interaction.behavior,
            message: label
          }
        });
      }
    });
  }

  if (template.length > 2) {
    template.push({ type: 'separator' });
  }

  template.push(
    {
      label: '问问它',
      click: openAiChatWindow
    },
    {
      label: '设置',
      click: openSettingsWindow
    },
    {
      label: '刷新状态',
      click: () => broadcastStats()
    },
    {
      label: '重置位置',
      click: resetPosition
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => app.quit()
    }
  );

  return Menu.buildFromTemplate(template);
}

async function loadWindowContent(window: BrowserWindow, query = '') {
  if (isDev) {
    await window.loadURL(`${process.env.VITE_DEV_SERVER_URL as string}${query}`);
    return;
  }

  if (query) {
    await window.loadFile(path.join(__dirname, '../renderer/index.html'), {
      query: Object.fromEntries(new URLSearchParams(query.slice(1)))
    });
    return;
  }

  await window.loadFile(path.join(__dirname, '../renderer/index.html'));
}

function attachRendererDiagnostics(window: BrowserWindow, label: string) {
  window.webContents.on('console-message', (details: Event<WebContentsConsoleMessageEventParams>) => {
    if (details.level === 'error') {
      recentRendererErrors.unshift(
        `[${label}] ${details.message} (${details.sourceId}:${details.lineNumber})`
      );
      recentRendererErrors.splice(20);
    }
    if (!isDev || details.level !== 'error') {
      return;
    }
    console.log(`[${label}:console:${details.level}] ${details.message} (${details.sourceId}:${details.lineNumber})`);
  });

  window.webContents.on('render-process-gone', (_event, details) => {
    console.log(`[${label}:gone] ${details.reason}`);
  });

  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl) => {
    console.log(`[${label}:load-failed] ${errorCode} ${errorDescription} ${validatedUrl}`);
  });
}

async function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    broadcastSettings();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: SETTINGS_WIDTH,
    height: SETTINGS_HEIGHT,
    minWidth: SETTINGS_WIDTH,
    minHeight: SETTINGS_HEIGHT,
    resizable: false,
    maximizable: false,
    minimizable: true,
    title: 'Desktop Buddy 设置',
    backgroundColor: '#fff8fb',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachRendererDiagnostics(settingsWindow, 'settings');

  settingsWindow.once('ready-to-show', () => {
    settingsWindow?.show();
    broadcastSettings();
  });

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  await loadWindowContent(settingsWindow, '?view=settings');
}

function aiChatBounds() {
  const area = screen.getPrimaryDisplay().workArea;
  const petBounds = mainWindow?.getBounds();
  if (!petBounds) {
    return {
      width: AI_CHAT_WIDTH,
      height: AI_CHAT_HEIGHT,
      x: area.x + area.width - AI_CHAT_WIDTH - 32,
      y: area.y + Math.round((area.height - AI_CHAT_HEIGHT) / 2)
    };
  }

  const leftOfPet = petBounds.x - AI_CHAT_WIDTH - 24;
  const rightOfPet = petBounds.x + petBounds.width + 24;
  const x = leftOfPet >= area.x + 12 ? leftOfPet : Math.min(rightOfPet, area.x + area.width - AI_CHAT_WIDTH - 12);
  const y = Math.min(Math.max(petBounds.y, area.y + 12), area.y + area.height - AI_CHAT_HEIGHT - 12);
  return {
    width: AI_CHAT_WIDTH,
    height: AI_CHAT_HEIGHT,
    x,
    y
  };
}

async function openAiChatWindow() {
  if (aiChatWindow && !aiChatWindow.isDestroyed()) {
    aiChatWindow.show();
    aiChatWindow.focus();
    broadcastAiStatus();
    broadcastAiConversation();
    return;
  }

  aiChatWindow = new BrowserWindow({
    ...aiChatBounds(),
    minWidth: 400,
    minHeight: 520,
    title: 'Desktop Buddy AI',
    backgroundColor: '#fff8fb',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachRendererDiagnostics(aiChatWindow, 'ai-chat');

  aiChatWindow.once('ready-to-show', () => {
    aiChatWindow?.show();
    broadcastAiStatus();
    broadcastAiConversation();
  });

  aiChatWindow.on('closed', () => {
    aiChatWindow = null;
  });

  await loadWindowContent(aiChatWindow, '?view=ai-chat');
}

function quickMenuBounds() {
  const area = screen.getPrimaryDisplay().workArea;
  const petBounds = mainWindow?.getBounds();
  if (!petBounds) {
    return {
      width: QUICK_MENU_WIDTH,
      height: QUICK_MENU_HEIGHT,
      x: area.x + area.width - QUICK_MENU_WIDTH - 32,
      y: area.y + area.height - QUICK_MENU_HEIGHT - 32
    };
  }
  const x = Math.min(Math.max(petBounds.x + Math.round((petBounds.width - QUICK_MENU_WIDTH) / 2), area.x + 8), area.x + area.width - QUICK_MENU_WIDTH - 8);
  const y =
    petBounds.y - QUICK_MENU_HEIGHT - 14 > area.y
      ? petBounds.y - QUICK_MENU_HEIGHT - 14
      : Math.min(petBounds.y + petBounds.height + 14, area.y + area.height - QUICK_MENU_HEIGHT - 8);
  return { width: QUICK_MENU_WIDTH, height: QUICK_MENU_HEIGHT, x, y };
}

async function openQuickMenuWindow() {
  if (quickMenuWindow && !quickMenuWindow.isDestroyed()) {
    quickMenuWindow.setBounds(quickMenuBounds());
    quickMenuWindow.show();
    quickMenuWindow.focus();
    return;
  }

  quickMenuWindow = new BrowserWindow({
    ...quickMenuBounds(),
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: 'Desktop Buddy Quick Menu',
    backgroundColor: '#fff8fb',
    icon: getIconPath(),
    show: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachRendererDiagnostics(quickMenuWindow, 'quick-menu');
  quickMenuWindow.once('ready-to-show', () => quickMenuWindow?.show());
  quickMenuWindow.on('blur', () => quickMenuWindow?.hide());
  quickMenuWindow.on('closed', () => {
    quickMenuWindow = null;
  });
  await loadWindowContent(quickMenuWindow, '?view=quick-menu');
}

async function openLive2DSpikeWindow() {
  if (live2DSpikeWindow && !live2DSpikeWindow.isDestroyed()) {
    live2DSpikeWindow.show();
    live2DSpikeWindow.focus();
    return;
  }

  live2DSpikeWindow = new BrowserWindow({
    width: SPIKE_WIDTH,
    height: SPIKE_HEIGHT,
    minWidth: 520,
    minHeight: 420,
    title: 'Desktop Buddy Live2D Spike',
    backgroundColor: '#111116',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachRendererDiagnostics(live2DSpikeWindow, 'live2d-spike');

  live2DSpikeWindow.once('ready-to-show', () => {
    live2DSpikeWindow?.show();
  });

  live2DSpikeWindow.on('closed', () => {
    live2DSpikeWindow = null;
  });

  await loadWindowContent(live2DSpikeWindow, '?view=live2d-spike');
}

async function selectScreenRegion() {
  if (screenRegionWindow && !screenRegionWindow.isDestroyed()) {
    screenRegionWindow.close();
  }

  const display = screen.getPrimaryDisplay();
  const bounds = display.bounds;
  screenRegionWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  screenRegionWindow.setAlwaysOnTop(true, 'screen-saver');
  attachRendererDiagnostics(screenRegionWindow, 'screen-region');

  const selection = new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    pendingScreenRegionResolve = resolve;
  });

  screenRegionWindow.once('ready-to-show', () => {
    screenRegionWindow?.show();
    screenRegionWindow?.focus();
  });

  screenRegionWindow.on('closed', () => {
    screenRegionWindow = null;
    if (pendingScreenRegionResolve) {
      pendingScreenRegionResolve(null);
      pendingScreenRegionResolve = null;
    }
  });

  await loadWindowContent(screenRegionWindow, '?view=screen-region');
  return selection;
}

async function capturePrimaryScreenRegion(rect: { x: number; y: number; width: number; height: number }) {
  const display = screen.getPrimaryDisplay();
  const scaleFactor = display.scaleFactor || 1;
  const thumbnailSize = {
    width: Math.round(display.bounds.width * scaleFactor),
    height: Math.round(display.bounds.height * scaleFactor)
  };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const source =
    sources.find((item) => item.display_id && String(item.display_id) === String(display.id)) ?? sources[0];
  if (!source || source.thumbnail.isEmpty()) {
    throw new Error('没有获取到可用的屏幕截图。');
  }
  const cropRect = {
    x: Math.max(0, Math.round(rect.x * scaleFactor)),
    y: Math.max(0, Math.round(rect.y * scaleFactor)),
    width: Math.max(1, Math.round(rect.width * scaleFactor)),
    height: Math.max(1, Math.round(rect.height * scaleFactor))
  };
  return nativeImage.createFromBuffer(source.thumbnail.crop(cropRect).toPNG()).toDataURL();
}

function providerValidationRecord(kind: 'text' | 'vision', ok: boolean, message: string) {
  return addAiValidationRecord({
    id: `val_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    provider: aiConfig.provider,
    model: aiConfig.model,
    kind,
    ok,
    message: message.slice(0, 240),
    createdAt: new Date().toISOString()
  });
}

async function validateVisionProviderWithRegion(prompt = '请只回复 OK，用于验证视觉能力。') {
  if (!aiConfig.supportsVision || aiConfig.provider !== 'openaiCompatible') {
    return providerValidationRecord('vision', false, '当前 Provider 未启用视觉能力。');
  }
  try {
    const rect = await selectScreenRegion();
    if (!rect) {
      return providerValidationRecord('vision', false, '用户取消了屏幕选区。');
    }
    const permission = await requestAiPermission(
      {
        kind: 'screen.selectedRegionOnce',
        title: '允许一次屏幕选区验证？',
        reason: '只会把你刚才框选的区域发送给当前视觉 Provider 做一次验证，不会保存截图。',
        dataPreview: `${Math.round(rect.width)} x ${Math.round(rect.height)}`
      },
      aiChatWindow ?? settingsWindow ?? mainWindow
    );
    if (permission.decision !== 'approved') {
      return providerValidationRecord('vision', false, '用户拒绝了屏幕选区授权。');
    }
    const imageDataUrl = await capturePrimaryScreenRegion(rect);
    const result = await askVisionProvider(aiConfig, imageDataUrl, prompt);
    return providerValidationRecord('vision', true, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : '视觉 Provider 验证失败。';
    return providerValidationRecord('vision', false, message);
  }
}

async function answerSelectedScreenRegion(prompt: string) {
  const question = prompt.trim() || '请简要说明这个区域，并指出我下一步可以做什么。';
  const rect = await selectScreenRegion();
  if (!rect) {
    throw new Error('已取消屏幕选区。');
  }
  const permission = await requestAiPermission(
    {
      kind: 'screen.selectedRegionOnce',
      title: '允许一次屏幕选区问答？',
      reason: '只会把你刚才框选的区域用于本次问题，不会写入长期记忆。',
      dataPreview: `${Math.round(rect.width)} x ${Math.round(rect.height)} · ${question.slice(0, 80)}`
    },
    aiChatWindow ?? settingsWindow ?? mainWindow
  );
  if (permission.decision !== 'approved') {
    throw new Error('屏幕选区授权已拒绝。');
  }
  const imageDataUrl = await capturePrimaryScreenRegion(rect);
  await openAiChatWindow();
  return aiOrchestrator.runExternalAnswer(`屏幕选区问答：${question}`, (signal) =>
    askVisionProvider(aiConfig, imageDataUrl, question, signal)
  );
}

async function summarizeSelectedFile() {
  const parentWindow = settingsWindow ?? aiChatWindow ?? mainWindow;
  const openDialogOptions: OpenDialogOptions = {
    title: '选择要总结的文本文件',
    properties: ['openFile'],
    filters: [
      {
        name: '安全文本文件',
        extensions: ['txt', 'md', 'json', 'log', 'csv']
      }
    ]
  };
  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, openDialogOptions)
    : await dialog.showOpenDialog(openDialogOptions);
  if (result.canceled || result.filePaths.length === 0) {
    throw new Error('已取消文件选择。');
  }
  const filePath = result.filePaths[0];
  const extension = path.extname(filePath).toLowerCase();
  const allowed = new Set(['.txt', '.md', '.json', '.log', '.csv']);
  if (!allowed.has(extension)) {
    throw new Error('当前只支持 .txt、.md、.json、.log、.csv 文本文件。');
  }
  const stat = fs.statSync(filePath);
  if (stat.size > 1024 * 1024) {
    throw new Error('文件超过 1MB，第一版暂不读取。');
  }
  const alias = path.basename(filePath);
  const permission = await requestAiPermission(
    {
      kind: 'files.selectedFileOnce',
      title: '允许一次文件摘要？',
      reason: '只会读取你主动选择的这个文本文件，并把文件别名、类型和内容片段发送给当前 Provider。',
      dataPreview: `${alias} · ${extension} · ${Math.round(stat.size / 1024)}KB`
    },
    aiChatWindow ?? settingsWindow ?? mainWindow
  );
  if (permission.decision !== 'approved') {
    throw new Error('文件摘要授权已拒绝。');
  }
  const content = fs.readFileSync(filePath, 'utf8').slice(0, 24_000);
  await openAiChatWindow();
  return aiOrchestrator.sendMessage({
    content: [
      '请总结这个由我主动选择并一次性授权的文本文件。',
      `文件别名：${alias}`,
      `文件类型：${extension}`,
      `文件大小：${stat.size} bytes`,
      '内容片段：',
      content
    ].join('\n')
  });
}

function behaviorForLocalEvent(kind: LocalEventKind, message: string): { priority: PetNotificationPriority; behavior: PetBehaviorIntent } {
  if (kind === 'taskError') {
    return { priority: 'high', behavior: { behavior: 'aiError', variant: 'pluginTaskError', mood: 'sleepy', message } };
  }
  if (kind === 'waitingUser') {
    return { priority: 'urgent', behavior: { behavior: 'aiNeedConfirm', variant: 'pluginWaitingUser', mood: 'focused', message } };
  }
  if (kind === 'taskSuccess') {
    return { priority: 'normal', behavior: { behavior: 'aiSuccess', variant: 'pluginTaskSuccess', mood: 'happy', message } };
  }
  if (kind === 'taskStart') {
    return { priority: 'normal', behavior: { behavior: 'aiThinking', variant: 'pluginTaskStart', mood: 'thinking', message } };
  }
  return { priority: 'normal', behavior: { behavior: 'pluginNotify', variant: 'notify', mood: 'focused', message } };
}

function handleLocalEvent(event: LocalEventRequest): LocalEventResponse {
  const allowed = new Set<LocalEventKind>(['notify', 'taskStart', 'taskSuccess', 'taskError', 'waitingUser']);
  if (!allowed.has(event.kind)) {
    return { ok: false, message: 'Unsupported event kind.' };
  }
  const text = String(event.message || event.title || '').trim().slice(0, 180);
  if (!text) {
    return { ok: false, message: 'Event message is required.' };
  }
  const display = event.title ? `${String(event.title).slice(0, 60)}：${text}` : text;
  const mapped = behaviorForLocalEvent(event.kind, display);
  const item = enqueueNotification({
    kind: 'plugin',
    priority: mapped.priority,
    message: display,
    ttlMs: event.kind === 'waitingUser' ? 5200 : 3200,
    behavior: mapped.behavior,
    dedupeKey: `plugin:${event.kind}:${event.source ?? 'local'}`
  });
  return { ok: true, id: item.id, message: 'Event accepted.' };
}

function diagnosticsSnapshot(): DiagnosticsSnapshot {
  const displays = screen.getAllDisplays().map((display) => ({
    id: display.id,
    scaleFactor: display.scaleFactor,
    bounds: display.bounds,
    workArea: display.workArea
  }));
  const currentTheme = listThemes().find((theme) => theme.id === settings.pet);
  return {
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    platform: process.platform,
    userDataPath: app.getPath('userData'),
    currentThemeId: settings.pet,
    currentThemeHealth: currentTheme?.health,
    windowBounds: mainWindow?.getBounds(),
    displays,
    settings,
    globalShortcutRegistered,
    eventApi: {
      enabled: Boolean(localEventServer.port()),
      port: localEventServer.port()
    },
    notificationQueueLength: notificationQueue.length(),
    notificationHistoryCount: notificationHistoryStats().count,
    recentRendererErrors,
    checkedAt: new Date().toISOString()
  };
}

async function exportConfig() {
  const parent = activeParentWindow();
  const options = {
    title: '导出 Desktop Buddy 配置',
    defaultPath: 'desktop-buddy-config.json',
    filters: [{ name: 'JSON', extensions: ['json'] }]
  };
  const result = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) {
    return '';
  }
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    themes: listThemes()
      .filter((theme) => theme.origin === 'user')
      .map((theme) => ({
        id: theme.id,
        displayName: theme.displayName,
        enabled: theme.enabled,
        importedAt: theme.importedAt
      }))
  };
  fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
  return result.filePath;
}

async function importConfig() {
  const parent = activeParentWindow();
  const options: OpenDialogOptions = {
    title: '导入 Desktop Buddy 配置',
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }]
  };
  const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) {
    return settings;
  }
  const parsed = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8')) as { settings?: Partial<PetSettings> };
  return updateSettings(parsed.settings ?? {});
}

async function importThemeZipFromDialog() {
  const parent = activeParentWindow();
  const options: OpenDialogOptions = {
    title: '导入 Live2D 主题 Zip',
    properties: ['openFile'],
    filters: [{ name: 'Zip theme package', extensions: ['zip'] }]
  };
  const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) {
    const validation = validateTheme(settings.pet);
    return { ok: false, validation, issues: [{ severity: 'info' as const, code: 'cancelled', message: '已取消导入。' }] };
  }
  const importResult = await importThemeZip(result.filePaths[0]);
  broadcastSettings();
  return importResult;
}

async function createWindow() {
  const stored = loadStoredState();
  settings = stored.settings;
  aiConfig = loadAiConfig();
  stats = {
    ...stored.stats,
    resolvedBehavior: resolveBehavior(settings.pet, stored.stats.behavior)
  };
  const initialWidth = Math.round(PET_WIDTH * (settings.size / 100));
  const initialHeight = Math.round(PET_HEIGHT * (settings.size / 100));
  const rememberedBounds = settings.displayMode === 'remembered' ? stored.bounds : undefined;

  mainWindow = new BrowserWindow({
    ...defaultBounds(initialWidth, initialHeight),
    ...(rememberedBounds ?? {}),
    width: initialWidth,
    height: initialHeight,
    transparent: true,
    frame: false,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachRendererDiagnostics(mainWindow, 'pet');

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, 'floating');
  applyDesktopSettings();
  applyWindowSettings();

  await loadWindowContent(mainWindow);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.showInactive();
    broadcastStats();
    broadcastSettings();
  });

  mainWindow.on('moved', () => {
    if (!mainWindow) {
      return;
    }
    if (settings.edgeSnapEnabled) {
      snapWindowToWorkAreaEdges(mainWindow, settings.edgeSnapThreshold);
    }
    keepWindowInWorkArea(mainWindow);
    persist();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  createPetTray(
    mainWindow,
    resetPosition,
    openSettingsWindow,
    openAiChatWindow,
    getIconPath(),
    () => settings,
    (next) => updateSettings(next)
  );
}

ipcMain.handle('pet:get-stats', () => stats);
ipcMain.handle('pet:action', (_event, action: PetAction, payload?: unknown) => {
  const next = updateStats(action);
  if (action === 'drag-end') {
    const vel = payload && typeof payload === 'object' ? (payload as { vx?: number; vy?: number }) : undefined;
    finishDragRelease(vel?.vx ?? 0, vel?.vy ?? 0);
  }
  return next;
});
ipcMain.handle('pet:dispatch-event', (_event, event: PetRuntimeEvent) => dispatchRuntimeEvent(event));
ipcMain.handle('theme:list', () => listThemes());
ipcMain.handle('theme:reload', () => reloadThemes());
ipcMain.handle('theme:validate', (_event, themeId: string) => validateTheme(themeId));
ipcMain.handle('theme:get-runtime-assets', (_event, themeId: string) => getThemeRuntimeAssets(themeId));
ipcMain.handle('theme:import-zip', () => importThemeZipFromDialog());
ipcMain.handle('theme:enable-user-theme', (_event, themeId: string, enabled: boolean) => {
  const summary = setUserThemeEnabled(themeId, enabled);
  if (!summary) {
    return undefined;
  }
  if (!enabled && settings.pet === themeId) {
    updateSettings({ pet: DEFAULT_THEME_ID });
  }
  broadcastSettings();
  return summary;
});
ipcMain.handle('theme:delete-user-theme', (_event, themeId: string) => {
  const deleted = deleteUserTheme(themeId);
  if (deleted && settings.pet === themeId) {
    updateSettings({ pet: DEFAULT_THEME_ID });
  }
  broadcastSettings();
  return deleted;
});
ipcMain.handle('theme:preview-behavior', (_event, themeId: string, behaviorRef: string) => {
  const [behavior, variant] = behaviorRef.split('.');
  if (behaviorRef.startsWith('motion:')) {
    stats = {
      ...stats,
      behavior: { behavior: 'idleMotion', variant: 'preview', message: behaviorRef.slice(7) },
      resolvedBehavior: {
        themeId,
        renderer: getTheme(themeId)?.renderer ?? 'live2d',
        motion: behaviorRef.slice(7),
        missingMotion: false
      },
      lastInteractionAt: Date.now(),
      message: behaviorRef.slice(7)
    };
    broadcastStats();
    return stats;
  }
  if (behaviorRef.startsWith('expression:')) {
    stats = {
      ...stats,
      behavior: { behavior: 'idleMotion', variant: 'expression', message: behaviorRef.slice(11) },
      resolvedBehavior: {
        ...stats.resolvedBehavior,
        themeId,
        expression: behaviorRef.slice(11),
        missingMotion: false
      },
      lastInteractionAt: Date.now(),
      message: behaviorRef.slice(11)
    };
    broadcastStats();
    return stats;
  }
  stats = applyPetBehaviorIntent(
    stats,
    {
      behavior: behavior as PetBehaviorIntent['behavior'],
      variant,
      message: behaviorRef,
      ttlMs: 2200
    },
    themeId
  );
  broadcastStats();
  persist();
  return stats;
});
ipcMain.handle('theme:open-assets', async (_event, themeId: string) => {
  const assets = getThemeRuntimeAssets(themeId);
  await shell.openPath(assets.assetDir);
});
ipcMain.handle('live2d-spike:get-assets', () => getLive2DSpikeAssets());
ipcMain.handle('live2d-spike:open-window', () => openLive2DSpikeWindow());
ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:update', (_event, next: Partial<PetSettings>) => updateSettings(next));
ipcMain.handle('settings:open-window', () => openSettingsWindow());
ipcMain.handle('settings:close-window', () => settingsWindow?.close());
ipcMain.handle('settings:export-config', () => exportConfig());
ipcMain.handle('settings:import-config', () => importConfig());
ipcMain.handle('settings:open-user-data-dir', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('settings:get-diagnostics', () => diagnosticsSnapshot());
ipcMain.handle('ai:open-window', () => openAiChatWindow());
ipcMain.handle('ai:close-window', () => aiChatWindow?.close());
ipcMain.handle('quick-menu:close-window', () => quickMenuWindow?.close());
ipcMain.handle('ai:get-status', () => aiOrchestrator.getStatus());
ipcMain.handle('ai:get-config', () => toSafeAiConfig(aiConfig));
ipcMain.handle('ai:update-config', (_event, next: Partial<AiProviderConfig>) => {
  const apiKey = next.apiKey;
  const { apiKey: _apiKey, encryptedApiKey: _encryptedApiKey, credentialState: _credentialState, ...safeNext } = next;
  let merged = normalizeAiConfig({
    ...aiConfig,
    ...safeNext,
    permissions: {
      ...aiConfig.permissions,
      ...next.permissions
    }
  });
  if (typeof apiKey === 'string') {
    merged = setAiApiKey(merged, apiKey);
  }
  aiConfig = merged;
  saveAiConfig(aiConfig);
  broadcastAiStatus();
  return toSafeAiConfig(aiConfig);
});
ipcMain.handle('ai:get-conversation', () => aiOrchestrator.getConversation());
ipcMain.handle('ai:send-message', (_event, input: AiSendMessageInput) => aiOrchestrator.sendMessage(input));
ipcMain.handle('ai:cancel', () => aiOrchestrator.cancel());
ipcMain.handle('ai:clear-conversation', () => aiOrchestrator.clearConversation());
ipcMain.handle('ai:list-memories', () => listAiMemories());
ipcMain.handle('ai:add-memory', (_event, draft: AiMemoryDraft) => addAiMemory(draft));
ipcMain.handle('ai:delete-memory', (_event, id: string) => deleteAiMemory(id));
ipcMain.handle('ai:clear-memories', () => clearAiMemories());
ipcMain.handle('ai:request-permission', (_event, request: AiPermissionRequest) =>
  requestAiPermission(request, aiChatWindow ?? settingsWindow ?? mainWindow)
);
ipcMain.handle('ai:confirm-tool-call', (_event, request: AiToolCallRequest) =>
  confirmAiToolCall(request, aiChatWindow ?? settingsWindow ?? mainWindow)
);
ipcMain.handle('ai:list-permission-records', () => listAiPermissionRecords());
ipcMain.handle('ai:list-tool-call-records', () => listAiToolCallRecords());
ipcMain.handle('ai:clear-audit-records', () => clearAiAuditRecords());
ipcMain.handle('ai:list-reminders', () => aiReminderRuntime.list());
ipcMain.handle('ai:create-reminder', async (_event, draft: AiReminderDraft) => {
  const safeDraft = {
    title: String(draft.title ?? '').trim().slice(0, 80),
    afterMinutes: Math.max(1, Math.min(24 * 60, Math.round(Number(draft.afterMinutes) || 1)))
  };
  const record = await confirmAiToolCall(
    {
      id: `tool_reminder_${Date.now()}`,
      tool: 'createReminder',
      risk: 'low',
      reason: '创建一个本地提醒，到时间后显示系统通知并让桌宠提示。',
      argsPreview: safeDraft,
      requiresConfirm: true
    },
    aiChatWindow ?? settingsWindow ?? mainWindow
  );
  if (record.decision !== 'approved') {
    throw new Error('提醒创建已取消。');
  }
  return aiReminderRuntime.create(safeDraft, 'aiTool');
});
ipcMain.handle('ai:cancel-reminder', (_event, id: string) => aiReminderRuntime.cancel(id));
ipcMain.handle('ai:list-todo-drafts', () => listAiTodoDrafts());
ipcMain.handle('ai:validate-provider', async () => {
  const record = await validateAiProvider(aiConfig);
  addAiValidationRecord(record);
  if (record.ok) {
    aiConfig = normalizeAiConfig({
      ...aiConfig,
      lastValidatedAt: record.createdAt
    });
    saveAiConfig(aiConfig);
    broadcastAiStatus();
  }
  return record;
});
ipcMain.handle('ai:validate-vision-provider', () => validateVisionProviderWithRegion());
ipcMain.handle('ai:list-validation-records', () => listAiValidationRecords());
ipcMain.handle('ai:revoke-permission-record', (_event, id: string) => revokeAiPermissionRecord(id));
ipcMain.handle('ai:select-screen-region-for-question', (_event, prompt: string) => answerSelectedScreenRegion(prompt));
ipcMain.handle('ai:summarize-selected-file', () => summarizeSelectedFile());
ipcMain.handle('ai:finish-screen-region-selection',
  (_event, rect: { x: number; y: number; width: number; height: number } | null) => {
    if (pendingScreenRegionResolve) {
      pendingScreenRegionResolve(rect);
      pendingScreenRegionResolve = null;
    }
    if (screenRegionWindow && !screenRegionWindow.isDestroyed()) {
      screenRegionWindow.close();
    }
  }
);

ipcMain.handle('notification:list-history', (_event, limit?: number) => listNotificationHistory(limit));
ipcMain.handle('notification:clear-history', () => clearNotificationHistory());

ipcMain.handle('theme:select-image', async () => {
  try {
    const parent = activeParentWindow();
    const result = await selectImageForAnalysis(parent);
    if (!result) return null;
    return { imageDataUrl: result.imageDataUrl };
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : '图片选择失败。');
  }
});

ipcMain.handle('theme:analyze-image', async (_event, imageDataUrl: string) => {
  try {
    return await analyzeImage(imageDataUrl, aiConfig);
  } catch {
    return { subject: '自定义角色', type: 'objectSpirit' as const, characteristics: '', dominantColor: '#6d7dfd', secondaryColor: '#1f2440' };
  }
});

ipcMain.handle('theme:save-generated', async (_event, frames: Record<string, string>, analysis: { subject: string; type: string; characteristics: string; dominantColor: string; secondaryColor: string }) => {
  try {
    const typedAnalysis = {
      ...analysis,
      type: (['human', 'animal', 'plant', 'objectSpirit'].includes(analysis.type) ? analysis.type : 'objectSpirit') as 'human' | 'animal' | 'plant' | 'objectSpirit'
    };
    const summary = await saveGeneratedTheme(frames, typedAnalysis);
    broadcastSettings();
    updateSettings({ pet: summary.id });
    return summary;
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : '主题生成失败。');
  }
});

ipcMain.handle('update:check', async () => checkForUpdates());
ipcMain.handle('update:get-last', () => getLastCheck() ?? null);
ipcMain.handle('update:open-release', (_event, url?: string) => openReleasePage(url));

ipcMain.handle('window:move-by', (_event, delta: { x: number; y: number }) => {
  if (!mainWindow) {
    return;
  }
  const bounds = mainWindow.getBounds();
  mainWindow.setBounds({
    ...bounds,
    x: Math.round(bounds.x + delta.x),
    y: Math.round(bounds.y + delta.y)
  });
});

ipcMain.handle('window:show-context-menu', () => {
  stats = {
    ...stats,
    attentionActive: false,
    attentionPoint: undefined,
    routineSegment: undefined,
    lastInteractionAt: Date.now()
  };
  broadcastStats();
  persist();
  buildPetMenu().popup({ window: mainWindow ?? undefined });
});

ipcMain.handle('window:hide', () => mainWindow?.hide());
ipcMain.handle('window:toggle-pet', () => togglePetWindow());

app.whenReady().then(() => {
  registerAssetProtocol();
  return createWindow().then(() => {
    lifeRoutineScheduler.start();
    aiReminderRuntime.start();
    localEventServer.start();
    startAutoCheck();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  lifeRoutineScheduler.stop();
  aiReminderRuntime.stop();
  localEventServer.stop();
  persist();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
