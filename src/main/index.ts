import { app, BrowserWindow, ipcMain, Menu, type MenuItemConstructorOptions } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import type { PetAction, PetSettings, PetStats } from '../shared/types';
import { applyPetAction } from './behaviorEngine';
import { initialSettings, initialStats, normalizePetSettings } from './petState';
import { createPetTray } from './tray';
import { defaultBounds, keepWindowInWorkArea, loadStoredState, saveStoredState } from './store';
import { getTheme, getThemeRuntimeAssets, listThemes, resolveBehavior, validateTheme } from './themeRegistry';
import { assetUrlFromPath, registerAssetProtocol } from './assetProtocol';

const PET_WIDTH = 380;
const PET_HEIGHT = 500;
const SETTINGS_WIDTH = 360;
const SETTINGS_HEIGHT = 590;
const SPIKE_WIDTH = 760;
const SPIKE_HEIGHT = 620;

let mainWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let live2DSpikeWindow: BrowserWindow | null = null;
let stats: PetStats = initialStats;
let settings: PetSettings = initialSettings;
let isQuitting = false;

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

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

function broadcastStats() {
  mainWindow?.webContents.send('pet:stats', stats);
}

function broadcastSettings() {
  mainWindow?.webContents.send('pet:settings', settings);
  settingsWindow?.webContents.send('pet:settings', settings);
}

function applyWindowSettings() {
  if (!mainWindow) {
    return;
  }

  const nextOpacity = Math.max(45, Math.min(100, settings.opacity)) / 100;
  mainWindow.setOpacity(nextOpacity);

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
  applyWindowSettings();
  broadcastStats();
  broadcastSettings();
  persist();
  return settings;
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
  mainWindow.setBounds(defaultBounds(PET_WIDTH, PET_HEIGHT));
  persist();
}

function buildPetMenu() {
  const theme = getTheme(settings.pet);
  const optionalCare = theme?.capabilities.optionalCare ?? [];
  const template: MenuItemConstructorOptions[] = [
    { label: `主题：${theme?.displayName ?? settings.pet}`, enabled: false },
    { type: 'separator' }
  ];

  if (optionalCare.includes('feed')) {
    template.push({
      label: '喂食',
      click: () => updateStats('feed')
    });
  }

  if (optionalCare.includes('play')) {
    template.push({
      label: '玩耍',
      click: () => updateStats('play')
    });
  }

  if (theme?.capabilities.lifeRoutine) {
    template.push({
      label: stats.visualState === 'sleeping' ? '叫醒' : '睡觉',
      click: () => updateStats('sleep-toggle')
    });
  }

  if (template.length > 2) {
    template.push({ type: 'separator' });
  }

  template.push(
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
  window.webContents.on('console-message', (event) => {
    if (!isDev || event.level !== 'error') {
      return;
    }
    console.log(`[${label}:console:${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})`);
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
      sandbox: false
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
      sandbox: false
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

async function createWindow() {
  const stored = loadStoredState();
  settings = stored.settings;
  stats = {
    ...stored.stats,
    resolvedBehavior: resolveBehavior(settings.pet, stored.stats.behavior)
  };
  const initialWidth = Math.round(PET_WIDTH * (settings.size / 100));
  const initialHeight = Math.round(PET_HEIGHT * (settings.size / 100));

  mainWindow = new BrowserWindow({
    ...defaultBounds(initialWidth, initialHeight),
    ...(stored.bounds ?? {}),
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
      sandbox: false
    }
  });

  attachRendererDiagnostics(mainWindow, 'pet');

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, 'floating');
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
    keepWindowInWorkArea(mainWindow);
    persist();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  createPetTray(mainWindow, resetPosition, openSettingsWindow, getIconPath());
}

ipcMain.handle('pet:get-stats', () => stats);
ipcMain.handle('pet:action', (_event, action: PetAction) => updateStats(action));
ipcMain.handle('theme:list', () => listThemes());
ipcMain.handle('theme:validate', (_event, themeId: string) => validateTheme(themeId));
ipcMain.handle('theme:get-runtime-assets', (_event, themeId: string) => getThemeRuntimeAssets(themeId));
ipcMain.handle('live2d-spike:get-assets', () => getLive2DSpikeAssets());
ipcMain.handle('live2d-spike:open-window', () => openLive2DSpikeWindow());
ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:update', (_event, next: Partial<PetSettings>) => updateSettings(next));
ipcMain.handle('settings:open-window', () => openSettingsWindow());
ipcMain.handle('settings:close-window', () => settingsWindow?.close());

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
  buildPetMenu().popup({ window: mainWindow ?? undefined });
});

ipcMain.handle('window:hide', () => mainWindow?.hide());

app.whenReady().then(() => {
  registerAssetProtocol();
  return createWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  persist();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
