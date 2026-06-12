import { contextBridge, ipcRenderer } from 'electron';
import type {
  AiConversationMessage,
  AiMemoryDraft,
  AiMemoryItem,
  AiPermissionRecord,
  AiPermissionRequest,
  AiProviderConfig,
  AiReminderDraft,
  AiReminderItem,
  AiRuntimeState,
  AiSendMessageInput,
  AiTodoDraft,
  AiToolCallRecord,
  AiToolCallRequest,
  AiValidationRecord,
  DiagnosticsSnapshot,
  NotificationHistoryEntry,
  SafeAiProviderConfig,
  Live2DSpikeAssets,
  PetAction,
  PetRuntimeEvent,
  PetSettings,
  PetStats,
  PetThemeImportResult,
  PetThemeRuntimeAssets,
  PetThemeSummary,
  PetThemeValidationResult
} from '../shared/types';

const api = {
  getStats: () => ipcRenderer.invoke('pet:get-stats') as Promise<PetStats>,
  action: (action: PetAction, payload?: unknown) => ipcRenderer.invoke('pet:action', action, payload) as Promise<PetStats>,
  dispatchEvent: (event: PetRuntimeEvent) => ipcRenderer.invoke('pet:dispatch-event', event) as Promise<PetStats>,
  listThemes: () => ipcRenderer.invoke('theme:list') as Promise<PetThemeSummary[]>,
  reloadThemes: () => ipcRenderer.invoke('theme:reload') as Promise<PetThemeSummary[]>,
  validateTheme: (themeId: string) => ipcRenderer.invoke('theme:validate', themeId) as Promise<PetThemeValidationResult>,
  getThemeRuntimeAssets: (themeId: string) =>
    ipcRenderer.invoke('theme:get-runtime-assets', themeId) as Promise<PetThemeRuntimeAssets>,
  importThemeZip: () => ipcRenderer.invoke('theme:import-zip') as Promise<PetThemeImportResult>,
  deleteUserTheme: (themeId: string) => ipcRenderer.invoke('theme:delete-user-theme', themeId) as Promise<boolean>,
  enableUserTheme: (themeId: string, enabled: boolean) =>
    ipcRenderer.invoke('theme:enable-user-theme', themeId, enabled) as Promise<PetThemeSummary | undefined>,
  previewThemeBehavior: (themeId: string, behaviorRef: string) =>
    ipcRenderer.invoke('theme:preview-behavior', themeId, behaviorRef) as Promise<PetStats>,
  getLive2DSpikeAssets: () => ipcRenderer.invoke('live2d-spike:get-assets') as Promise<Live2DSpikeAssets>,
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<PetSettings>,
  updateSettings: (settings: Partial<PetSettings>) =>
    ipcRenderer.invoke('settings:update', settings) as Promise<PetSettings>,
  exportConfig: () => ipcRenderer.invoke('settings:export-config') as Promise<string>,
  importConfig: () => ipcRenderer.invoke('settings:import-config') as Promise<PetSettings>,
  openUserDataDir: () => ipcRenderer.invoke('settings:open-user-data-dir') as Promise<void>,
  getDiagnostics: () => ipcRenderer.invoke('settings:get-diagnostics') as Promise<DiagnosticsSnapshot>,
  openSettings: () => ipcRenderer.invoke('settings:open-window'),
  openLive2DSpike: () => ipcRenderer.invoke('live2d-spike:open-window'),
  openThemeAssets: (themeId: string) => ipcRenderer.invoke('theme:open-assets', themeId),
  closeSettings: () => ipcRenderer.invoke('settings:close-window'),
  openAiChat: () => ipcRenderer.invoke('ai:open-window'),
  closeAiChat: () => ipcRenderer.invoke('ai:close-window'),
  closeQuickMenu: () => ipcRenderer.invoke('quick-menu:close-window'),
  ai: {
    getStatus: () => ipcRenderer.invoke('ai:get-status') as Promise<AiRuntimeState>,
    getConfig: () => ipcRenderer.invoke('ai:get-config') as Promise<SafeAiProviderConfig>,
    updateConfig: (config: Partial<AiProviderConfig>) =>
      ipcRenderer.invoke('ai:update-config', config) as Promise<SafeAiProviderConfig>,
    getConversation: () => ipcRenderer.invoke('ai:get-conversation') as Promise<AiConversationMessage[]>,
    sendMessage: (input: AiSendMessageInput) =>
      ipcRenderer.invoke('ai:send-message', input) as Promise<AiConversationMessage>,
    cancel: () => ipcRenderer.invoke('ai:cancel') as Promise<void>,
    clearConversation: () => ipcRenderer.invoke('ai:clear-conversation') as Promise<void>,
    listMemories: () => ipcRenderer.invoke('ai:list-memories') as Promise<AiMemoryItem[]>,
    addMemory: (draft: AiMemoryDraft) => ipcRenderer.invoke('ai:add-memory', draft) as Promise<AiMemoryItem>,
    deleteMemory: (id: string) => ipcRenderer.invoke('ai:delete-memory', id) as Promise<boolean>,
    clearMemories: () => ipcRenderer.invoke('ai:clear-memories') as Promise<void>,
    requestPermission: (request: AiPermissionRequest) =>
      ipcRenderer.invoke('ai:request-permission', request) as Promise<AiPermissionRecord>,
    confirmToolCall: (request: AiToolCallRequest) =>
      ipcRenderer.invoke('ai:confirm-tool-call', request) as Promise<AiToolCallRecord>,
    listPermissionRecords: () => ipcRenderer.invoke('ai:list-permission-records') as Promise<AiPermissionRecord[]>,
    listToolCallRecords: () => ipcRenderer.invoke('ai:list-tool-call-records') as Promise<AiToolCallRecord[]>,
    clearAuditRecords: () => ipcRenderer.invoke('ai:clear-audit-records') as Promise<void>,
    listReminders: () => ipcRenderer.invoke('ai:list-reminders') as Promise<AiReminderItem[]>,
    createReminder: (draft: AiReminderDraft) => ipcRenderer.invoke('ai:create-reminder', draft) as Promise<AiReminderItem>,
    cancelReminder: (id: string) => ipcRenderer.invoke('ai:cancel-reminder', id) as Promise<AiReminderItem | undefined>,
    listTodoDrafts: () => ipcRenderer.invoke('ai:list-todo-drafts') as Promise<AiTodoDraft[]>,
    validateProvider: () => ipcRenderer.invoke('ai:validate-provider') as Promise<AiValidationRecord>,
    validateVisionProvider: () => ipcRenderer.invoke('ai:validate-vision-provider') as Promise<AiValidationRecord>,
    listValidationRecords: () => ipcRenderer.invoke('ai:list-validation-records') as Promise<AiValidationRecord[]>,
    revokePermissionRecord: (id: string) =>
      ipcRenderer.invoke('ai:revoke-permission-record', id) as Promise<AiPermissionRecord | undefined>,
    selectScreenRegionForQuestion: (prompt: string) =>
      ipcRenderer.invoke('ai:select-screen-region-for-question', prompt) as Promise<AiConversationMessage>,
    summarizeSelectedFile: () => ipcRenderer.invoke('ai:summarize-selected-file') as Promise<AiConversationMessage>,
    finishScreenRegionSelection: (rect: { x: number; y: number; width: number; height: number } | null) =>
      ipcRenderer.invoke('ai:finish-screen-region-selection', rect) as Promise<void>,
    onStatus: (callback: (status: AiRuntimeState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: AiRuntimeState) => callback(status);
      ipcRenderer.on('ai:status', listener);
      return () => ipcRenderer.removeListener('ai:status', listener);
    },
    onConversation: (callback: (messages: AiConversationMessage[]) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, messages: AiConversationMessage[]) => callback(messages);
      ipcRenderer.on('ai:conversation', listener);
      return () => ipcRenderer.removeListener('ai:conversation', listener);
    }
  },
  moveBy: (delta: { x: number; y: number }) => ipcRenderer.invoke('window:move-by', delta),
  showContextMenu: () => ipcRenderer.invoke('window:show-context-menu'),
  hide: () => ipcRenderer.invoke('window:hide'),
  togglePet: () => ipcRenderer.invoke('window:toggle-pet'),
  listNotificationHistory: (limit?: number) =>
    ipcRenderer.invoke('notification:list-history', limit) as Promise<NotificationHistoryEntry[]>,
  clearNotificationHistory: () => ipcRenderer.invoke('notification:clear-history') as Promise<void>,
  selectImage: () => ipcRenderer.invoke('theme:select-image') as Promise<{ imageDataUrl: string } | null>,
  analyzeImage: (imageDataUrl: string) => ipcRenderer.invoke('theme:analyze-image', imageDataUrl) as Promise<{ subject: string; type: string; characteristics: string; dominantColor: string; secondaryColor: string }>,
  saveGeneratedTheme: (frames: Record<string, string>, analysis: { subject: string; type: string; characteristics: string; dominantColor: string; secondaryColor: string }) =>
    ipcRenderer.invoke('theme:save-generated', frames, analysis) as Promise<PetThemeSummary>,
  checkForUpdates: () => ipcRenderer.invoke('update:check') as Promise<{ currentVersion: string; latestVersion: string; hasUpdate: boolean; releaseUrl: string; checkedAt: string }>,
  getLastUpdateInfo: () => ipcRenderer.invoke('update:get-last') as Promise<{ currentVersion: string; latestVersion: string; hasUpdate: boolean; releaseUrl: string; checkedAt: string } | null>,
  openReleasePage: (url?: string) => ipcRenderer.invoke('update:open-release', url),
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
