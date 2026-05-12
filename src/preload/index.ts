import { contextBridge, ipcRenderer } from 'electron';
import type {
  Live2DSpikeAssets,
  PetAction,
  PetSettings,
  PetStats,
  PetThemeRuntimeAssets,
  PetThemeSummary,
  PetThemeValidationResult
} from '../shared/types';

const api = {
  getStats: () => ipcRenderer.invoke('pet:get-stats') as Promise<PetStats>,
  action: (action: PetAction) => ipcRenderer.invoke('pet:action', action) as Promise<PetStats>,
  listThemes: () => ipcRenderer.invoke('theme:list') as Promise<PetThemeSummary[]>,
  validateTheme: (themeId: string) => ipcRenderer.invoke('theme:validate', themeId) as Promise<PetThemeValidationResult>,
  getThemeRuntimeAssets: (themeId: string) =>
    ipcRenderer.invoke('theme:get-runtime-assets', themeId) as Promise<PetThemeRuntimeAssets>,
  getLive2DSpikeAssets: () => ipcRenderer.invoke('live2d-spike:get-assets') as Promise<Live2DSpikeAssets>,
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<PetSettings>,
  updateSettings: (settings: Partial<PetSettings>) =>
    ipcRenderer.invoke('settings:update', settings) as Promise<PetSettings>,
  openSettings: () => ipcRenderer.invoke('settings:open-window'),
  openLive2DSpike: () => ipcRenderer.invoke('live2d-spike:open-window'),
  closeSettings: () => ipcRenderer.invoke('settings:close-window'),
  moveBy: (delta: { x: number; y: number }) => ipcRenderer.invoke('window:move-by', delta),
  showContextMenu: () => ipcRenderer.invoke('window:show-context-menu'),
  hide: () => ipcRenderer.invoke('window:hide'),
  onStats: (callback: (stats: PetStats) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, stats: PetStats) => callback(stats);
    ipcRenderer.on('pet:stats', listener);
    return () => ipcRenderer.removeListener('pet:stats', listener);
  },
  onSettings: (callback: (settings: PetSettings) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: PetSettings) => callback(settings);
    ipcRenderer.on('pet:settings', listener);
    return () => ipcRenderer.removeListener('pet:settings', listener);
  }
};

contextBridge.exposeInMainWorld('desktopPet', api);

export type DesktopPetApi = typeof api;
