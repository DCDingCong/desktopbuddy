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
} from './types';

export interface DesktopPetApi {
  getStats: () => Promise<PetStats>;
  action: (action: PetAction, payload?: unknown) => Promise<PetStats>;
  dispatchEvent: (event: PetRuntimeEvent) => Promise<PetStats>;
  listThemes: () => Promise<PetThemeSummary[]>;
  reloadThemes: () => Promise<PetThemeSummary[]>;
  validateTheme: (themeId: string) => Promise<PetThemeValidationResult>;
  getThemeRuntimeAssets: (themeId: string) => Promise<PetThemeRuntimeAssets>;
  importThemeZip: () => Promise<PetThemeImportResult>;
  deleteUserTheme: (themeId: string) => Promise<boolean>;
  enableUserTheme: (themeId: string, enabled: boolean) => Promise<PetThemeSummary | undefined>;
  previewThemeBehavior: (themeId: string, behaviorRef: string) => Promise<PetStats>;
  getLive2DSpikeAssets: () => Promise<Live2DSpikeAssets>;
  getSettings: () => Promise<PetSettings>;
  updateSettings: (settings: Partial<PetSettings>) => Promise<PetSettings>;
  exportConfig: () => Promise<string>;
  importConfig: () => Promise<PetSettings>;
  openUserDataDir: () => Promise<void>;
  getDiagnostics: () => Promise<DiagnosticsSnapshot>;
  openSettings: () => Promise<void>;
  openLive2DSpike: () => Promise<void>;
  openThemeAssets: (themeId: string) => Promise<void>;
  closeSettings: () => Promise<void>;
  openAiChat: () => Promise<void>;
  closeAiChat: () => Promise<void>;
  closeQuickMenu: () => Promise<void>;
  ai: {
    getStatus: () => Promise<AiRuntimeState>;
    getConfig: () => Promise<SafeAiProviderConfig>;
    updateConfig: (config: Partial<AiProviderConfig>) => Promise<SafeAiProviderConfig>;
    getConversation: () => Promise<AiConversationMessage[]>;
    sendMessage: (input: AiSendMessageInput) => Promise<AiConversationMessage>;
    cancel: () => Promise<void>;
    clearConversation: () => Promise<void>;
    listMemories: () => Promise<AiMemoryItem[]>;
    addMemory: (draft: AiMemoryDraft) => Promise<AiMemoryItem>;
    deleteMemory: (id: string) => Promise<boolean>;
    clearMemories: () => Promise<void>;
    requestPermission: (request: AiPermissionRequest) => Promise<AiPermissionRecord>;
    confirmToolCall: (request: AiToolCallRequest) => Promise<AiToolCallRecord>;
    listPermissionRecords: () => Promise<AiPermissionRecord[]>;
    listToolCallRecords: () => Promise<AiToolCallRecord[]>;
    clearAuditRecords: () => Promise<void>;
    listReminders: () => Promise<AiReminderItem[]>;
    createReminder: (draft: AiReminderDraft) => Promise<AiReminderItem>;
    cancelReminder: (id: string) => Promise<AiReminderItem | undefined>;
    listTodoDrafts: () => Promise<AiTodoDraft[]>;
    validateProvider: () => Promise<AiValidationRecord>;
    validateVisionProvider: () => Promise<AiValidationRecord>;
    listValidationRecords: () => Promise<AiValidationRecord[]>;
    revokePermissionRecord: (id: string) => Promise<AiPermissionRecord | undefined>;
    selectScreenRegionForQuestion: (prompt: string) => Promise<AiConversationMessage>;
    summarizeSelectedFile: () => Promise<AiConversationMessage>;
    finishScreenRegionSelection: (rect: { x: number; y: number; width: number; height: number } | null) => Promise<void>;
    onStatus: (callback: (status: AiRuntimeState) => void) => () => void;
    onConversation: (callback: (messages: AiConversationMessage[]) => void) => () => void;
  };
  moveBy: (delta: { x: number; y: number }) => Promise<void>;
  showContextMenu: () => Promise<void>;
  hide: () => Promise<void>;
  togglePet: () => Promise<void>;
  listNotificationHistory: (limit?: number) => Promise<NotificationHistoryEntry[]>;
  clearNotificationHistory: () => Promise<void>;
  selectImage: () => Promise<{ imageDataUrl: string } | null>;
  analyzeImage: (imageDataUrl: string) => Promise<{ subject: string; type: string; characteristics: string; dominantColor: string; secondaryColor: string }>;
  saveGeneratedTheme: (frames: Record<string, string>, analysis: { subject: string; type: string; characteristics: string; dominantColor: string; secondaryColor: string }) => Promise<PetThemeSummary>;
  checkForUpdates: () => Promise<{ currentVersion: string; latestVersion: string; hasUpdate: boolean; releaseUrl: string; checkedAt: string }>;
  getLastUpdateInfo: () => Promise<{ currentVersion: string; latestVersion: string; hasUpdate: boolean; releaseUrl: string; checkedAt: string } | null>;
  openReleasePage: (url?: string) => Promise<void>;
  onStats: (callback: (stats: PetStats) => void) => () => void;
  onSettings: (callback: (settings: PetSettings) => void) => () => void;
}

const DEFAULT_THEME_ID = 'hiyori-live2d';

let previewSettings: PetSettings = {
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

let previewStats: PetStats = {
  mood: 72,
  energy: 78,
  hunger: 28,
  intimacy: 35,
  behavior: {
    behavior: 'idleMotion',
    variant: 'default',
    message: '浏览器预览模式。'
  },
  resolvedBehavior: {
    themeId: DEFAULT_THEME_ID,
    renderer: 'live2d',
    motion: 'Idle',
    missingMotion: false
  },
  visualState: 'idle',
  message: '浏览器预览模式。',
  attentionActive: false,
  lastInteractionAt: Date.now(),
  lastRoutineAt: 0,
  statusText: '浏览器预览模式，桌面能力会在 Electron 中启用。',
  relationshipLevel: 'new'
};

const previewThemes: PetThemeSummary[] = [
  {
    id: 'hiyori-live2d',
    displayName: 'Hiyori / 人类陪伴',
    type: 'human',
    renderer: 'live2d',
    colors: { swatches: ['#6d7dfd', '#1f2440', '#f6eefb'], cssClass: 'pet-hiyori-live2d' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['chat', 'rest'],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    interactions: [
      { id: 'touch', label: '打招呼', behavior: 'touchReaction.default', cooldownMs: 800 },
      { id: 'chat', label: '陪我一下', behavior: 'optionalCare.chat', cooldownMs: 5000 },
      { id: 'rest', label: '安静待机', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong' },
        { id: 'night', behavior: 'lifeRoutine.night' }
      ]
    },
    source: {
      type: 'official-sample',
      license: 'Live2D Sample Data Terms'
    },
    health: {
      status: 'ready',
      ready: true,
      issueCount: 0,
      errorCount: 0
    }
  },
  {
    id: 'wanko-live2d',
    displayName: 'Wanko / 动物伙伴',
    type: 'animal',
    renderer: 'live2d',
    colors: { swatches: ['#f2b84b', '#4a3424', '#fff1d5'], cssClass: 'pet-wanko-live2d' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['play', 'rest'],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    interactions: [
      { id: 'touch', label: '摸摸', behavior: 'touchReaction.default', cooldownMs: 800 },
      { id: 'play', label: '逗一下', behavior: 'optionalCare.play', cooldownMs: 4500 },
      { id: 'rest', label: '趴一会儿', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong' },
        { id: 'night', behavior: 'lifeRoutine.night' }
      ]
    },
    source: {
      type: 'official-sample',
      license: 'Live2D Sample Data Terms'
    },
    health: { status: 'ready', ready: true, issueCount: 0, errorCount: 0 }
  },
  {
    id: 'rice-live2d',
    displayName: 'Rice / 自然精灵',
    type: 'plant',
    renderer: 'live2d',
    colors: { swatches: ['#7acb8a', '#244f39', '#f2fff4'], cssClass: 'pet-rice-live2d' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['sunlight', 'rest'],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    interactions: [
      { id: 'touch', label: '轻触叶片', behavior: 'touchReaction.default', cooldownMs: 800 },
      { id: 'sunlight', label: '晒太阳', behavior: 'optionalCare.sunlight', cooldownMs: 6000 },
      { id: 'rest', label: '静静生长', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong' },
        { id: 'night', behavior: 'lifeRoutine.night' }
      ]
    },
    source: { type: 'official-sample', license: 'Live2D Sample Data Terms' },
    health: { status: 'ready', ready: true, issueCount: 0, errorCount: 0 }
  },
  {
    id: 'mark-live2d',
    displayName: 'Mark / 物灵',
    type: 'objectSpirit',
    renderer: 'live2d',
    colors: { swatches: ['#5fd0ff', '#20223a', '#f4fbff'], cssClass: 'pet-mark-live2d' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['spark', 'rest'],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    interactions: [
      { id: 'touch', label: '唤醒灵感', behavior: 'touchReaction.default', cooldownMs: 800 },
      { id: 'spark', label: '闪一下', behavior: 'optionalCare.spark', cooldownMs: 6000 },
      { id: 'rest', label: '悬浮待机', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong' },
        { id: 'night', behavior: 'lifeRoutine.night' }
      ]
    },
    source: { type: 'official-sample', license: 'Live2D Sample Data Terms' },
    health: { status: 'ready', ready: true, issueCount: 0, errorCount: 0 }
  },
  {
    id: 'haru-live2d',
    displayName: 'Haru / 验证主题',
    type: 'human',
    renderer: 'live2d',
    colors: { swatches: ['#ff8fb3', '#3d2b3f', '#fff4f8'], cssClass: 'pet-haru-live2d' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['play', 'rest'],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    interactions: [
      { id: 'touch', label: '打招呼', behavior: 'touchReaction', cooldownMs: 800 },
      { id: 'play', label: '互动', behavior: 'optionalCare.play', cooldownMs: 5000 },
      { id: 'rest', label: '安静', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong' },
        { id: 'night', behavior: 'lifeRoutine.night' }
      ]
    },
    source: { type: 'official-sample', license: 'Live2D Sample Data Terms' },
    health: { status: 'ready', ready: true, issueCount: 0, errorCount: 0 }
  }
];

const statsListeners = new Set<(stats: PetStats) => void>();
const settingsListeners = new Set<(settings: PetSettings) => void>();
const aiStatusListeners = new Set<(status: AiRuntimeState) => void>();
const aiConversationListeners = new Set<(messages: AiConversationMessage[]) => void>();
let previewAiConfig: SafeAiProviderConfig = {
  enabled: true,
  provider: 'mockEcho',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  memoryEnabled: false,
  personaPreset: 'gentle',
  maxHistoryMessages: 10,
  permissions: {
    screen: 'off',
    files: 'off',
    clipboard: 'off',
    tools: 'off'
  },
  hasApiKey: false
};
let previewAiConversation: AiConversationMessage[] = [];
let previewAiMemories: AiMemoryItem[] = [];
let previewAiPermissionRecords: AiPermissionRecord[] = [];
let previewAiToolCallRecords: AiToolCallRecord[] = [];
let previewAiReminders: AiReminderItem[] = [];
let previewAiTodoDrafts: AiTodoDraft[] = [];
let previewAiValidationRecords: AiValidationRecord[] = [];
let previewAiStatus: AiRuntimeState = {
  enabled: true,
  provider: 'mockEcho',
  configured: true,
  status: 'idle',
  conversationCount: 0,
  memoryEnabled: false,
  permissions: previewAiConfig.permissions
};

function emitStats() {
  statsListeners.forEach((listener) => listener(previewStats));
}

function emitSettings() {
  settingsListeners.forEach((listener) => listener(previewSettings));
}

function emitAiStatus() {
  aiStatusListeners.forEach((listener) => listener(previewAiStatus));
}

function emitAiConversation() {
  aiConversationListeners.forEach((listener) => listener(previewAiConversation));
}

function createPreviewDesktopPetApi(): DesktopPetApi {
  return {
    getStats: async () => previewStats,
    action: async (action, _payload?) => {
      previewStats = {
        ...previewStats,
        behavior: { behavior: action === 'drag-start' ? 'dragReaction' : 'touchReaction', variant: 'default' },
        visualState: action === 'drag-start' ? 'dragging' : 'happy',
        message: '浏览器预览互动。',
        lastInteractionAt: Date.now()
      };
      emitStats();
      return previewStats;
    },
    dispatchEvent: async (event) => {
      previewStats = {
        ...previewStats,
        behavior:
          event.type === 'attention-enter'
            ? { behavior: 'attention', variant: 'cursorNear' }
            : event.type === 'routine-trigger'
              ? { behavior: 'lifeRoutine', variant: event.payload?.segmentId ?? 'idleLong' }
              : previewStats.behavior,
        attentionActive: event.type === 'attention-enter',
        routineSegment: event.type === 'routine-trigger' ? event.payload?.segmentId : previewStats.routineSegment,
        lastRoutineAt: event.type === 'routine-trigger' ? Date.now() : previewStats.lastRoutineAt,
        attentionPoint:
          event.payload?.x !== undefined && event.payload?.y !== undefined
            ? { x: event.payload.x, y: event.payload.y }
            : previewStats.attentionPoint
      };
      emitStats();
      return previewStats;
    },
    listThemes: async () => previewThemes,
    reloadThemes: async () => previewThemes,
    validateTheme: async (themeId) => ({
      themeId,
      renderer: 'live2d',
      status: 'ready',
      ready: true,
      issues: [],
      availableMotions: ['Idle', 'TapBody'],
      availableExpressions: [],
      checkedAt: new Date().toISOString()
    }),
    getThemeRuntimeAssets: async (themeId) => ({
      themeId,
      renderer: 'live2d',
      assetDir: 'browser-preview',
      coreExists: false,
      modelExists: false
    }),
    importThemeZip: async () => ({
      ok: false,
      validation: {
        themeId: 'preview',
        renderer: 'live2d',
        status: 'invalid-manifest',
        ready: false,
        issues: [{ severity: 'info', code: 'preview', message: '浏览器预览不支持导入主题 Zip。' }],
        availableMotions: [],
        availableExpressions: [],
        checkedAt: new Date().toISOString()
      },
      issues: [{ severity: 'info', code: 'preview', message: '浏览器预览不支持导入主题 Zip。' }]
    }),
    deleteUserTheme: async () => false,
    enableUserTheme: async (themeId, enabled) => {
      const theme = previewThemes.find((item) => item.id === themeId);
      if (theme) {
        theme.enabled = enabled;
      }
      return theme;
    },
    previewThemeBehavior: async (themeId, behaviorRef) => {
      previewStats = {
        ...previewStats,
        behavior: { behavior: 'idleMotion', variant: 'preview', message: behaviorRef },
        resolvedBehavior: { ...previewStats.resolvedBehavior, themeId, motion: behaviorRef.replace(/^motion:/, '') },
        message: behaviorRef,
        lastInteractionAt: Date.now()
      };
      emitStats();
      return previewStats;
    },
    getLive2DSpikeAssets: async () => ({
      assetDir: 'browser-preview',
      coreUrl: '',
      modelUrl: '',
      coreExists: false,
      modelExists: false
    }),
    getSettings: async () => previewSettings,
    updateSettings: async (settings) => {
      previewSettings = { ...previewSettings, ...settings };
      emitSettings();
      return previewSettings;
    },
    exportConfig: async () => '',
    importConfig: async () => previewSettings,
    openUserDataDir: async () => undefined,
    getDiagnostics: async () => ({
      appVersion: 'preview',
      electronVersion: 'preview',
      platform: 'browser',
      userDataPath: 'browser-preview',
      currentThemeId: previewSettings.pet,
      currentThemeHealth: previewThemes.find((theme) => theme.id === previewSettings.pet)?.health,
      displays: [],
      settings: previewSettings,
      globalShortcutRegistered: false,
      recentRendererErrors: [],
      checkedAt: new Date().toISOString()
    }),
    openSettings: async () => undefined,
    openLive2DSpike: async () => undefined,
    openThemeAssets: async () => undefined,
    closeSettings: async () => undefined,
    openAiChat: async () => undefined,
    closeAiChat: async () => undefined,
    closeQuickMenu: async () => undefined,
    ai: {
      getStatus: async () => previewAiStatus,
      getConfig: async () => previewAiConfig,
      updateConfig: async (config) => {
        previewAiConfig = {
          ...previewAiConfig,
          ...config,
          permissions: {
            ...previewAiConfig.permissions,
            ...config.permissions
          },
          hasApiKey: Boolean(config.apiKey) || previewAiConfig.hasApiKey
        };
        previewAiStatus = {
          ...previewAiStatus,
          enabled: previewAiConfig.enabled,
          provider: previewAiConfig.provider,
          configured: previewAiConfig.provider === 'mockEcho' || previewAiConfig.hasApiKey,
          memoryEnabled: previewAiConfig.memoryEnabled,
          permissions: previewAiConfig.permissions
        };
        emitAiStatus();
        return previewAiConfig;
      },
      getConversation: async () => previewAiConversation,
      sendMessage: async (input) => {
        const userMessage: AiConversationMessage = {
          id: `preview-user-${Date.now()}`,
          role: 'user',
          content: input.content,
          createdAt: new Date().toISOString(),
          status: 'done'
        };
        const assistantMessage: AiConversationMessage = {
          id: `preview-assistant-${Date.now()}`,
          role: 'assistant',
          content: `浏览器预览回复：${input.content}`,
          createdAt: new Date().toISOString(),
          status: 'done'
        };
        previewAiConversation = [...previewAiConversation, userMessage, assistantMessage];
        previewAiStatus = {
          ...previewAiStatus,
          status: 'success',
          conversationCount: previewAiConversation.length,
          lastMessageAt: assistantMessage.createdAt
        };
        emitAiConversation();
        emitAiStatus();
        return assistantMessage;
      },
      cancel: async () => {
        previewAiStatus = { ...previewAiStatus, status: 'cancelled' };
        emitAiStatus();
      },
      clearConversation: async () => {
        previewAiConversation = [];
        previewAiStatus = { ...previewAiStatus, status: 'idle', conversationCount: 0 };
        emitAiConversation();
        emitAiStatus();
      },
      listMemories: async () => previewAiMemories,
      addMemory: async (draft) => {
        const item: AiMemoryItem = {
          id: `preview-memory-${Date.now()}`,
          type: draft.type,
          content: draft.content,
          source: 'manual',
          confidence: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        previewAiMemories = [item, ...previewAiMemories];
        return item;
      },
      deleteMemory: async (id) => {
        const before = previewAiMemories.length;
        previewAiMemories = previewAiMemories.filter((item) => item.id !== id);
        return previewAiMemories.length !== before;
      },
      clearMemories: async () => {
        previewAiMemories = [];
      },
      requestPermission: async (request) => {
        const record: AiPermissionRecord = {
          id: `preview-perm-${Date.now()}`,
          kind: request.kind,
          title: request.title,
          reason: request.reason,
          decision: 'approved',
          createdAt: new Date().toISOString()
        };
        previewAiPermissionRecords = [record, ...previewAiPermissionRecords];
        return record;
      },
      confirmToolCall: async (request) => {
        const record: AiToolCallRecord = {
          id: request.id,
          tool: request.tool,
          risk: request.risk,
          reason: request.reason,
          decision: request.risk === 'blocked' ? 'denied' : 'approved',
          argsPreview: request.argsPreview,
          createdAt: new Date().toISOString()
        };
        previewAiToolCallRecords = [record, ...previewAiToolCallRecords];
        return record;
      },
      listPermissionRecords: async () => previewAiPermissionRecords,
      listToolCallRecords: async () => previewAiToolCallRecords,
      clearAuditRecords: async () => {
        previewAiPermissionRecords = [];
        previewAiToolCallRecords = [];
      },
      listReminders: async () => previewAiReminders,
      createReminder: async (draft) => {
        const reminder: AiReminderItem = {
          id: `preview-reminder-${Date.now()}`,
          title: draft.title,
          dueAt: new Date(Date.now() + draft.afterMinutes * 60_000).toISOString(),
          createdAt: new Date().toISOString(),
          status: 'pending',
          source: 'aiTool'
        };
        previewAiReminders = [reminder, ...previewAiReminders];
        return reminder;
      },
      cancelReminder: async (id) => {
        const reminder = previewAiReminders.find((item) => item.id === id && item.status === 'pending');
        if (!reminder) {
          return undefined;
        }
        const cancelled: AiReminderItem = { ...reminder, status: 'cancelled' };
        previewAiReminders = previewAiReminders.map((item) => (item.id === id ? cancelled : item));
        return cancelled;
      },
      listTodoDrafts: async () => previewAiTodoDrafts,
      validateProvider: async () => {
        const record: AiValidationRecord = {
          id: `preview-validation-${Date.now()}`,
          provider: previewAiConfig.provider,
          model: previewAiConfig.model,
          kind: 'text',
          ok: true,
          message: 'Preview OK',
          createdAt: new Date().toISOString()
        };
        previewAiValidationRecords = [record, ...previewAiValidationRecords];
        return record;
      },
      validateVisionProvider: async () => {
        const record: AiValidationRecord = {
          id: `preview-vision-${Date.now()}`,
          provider: previewAiConfig.provider,
          model: previewAiConfig.model,
          kind: 'vision',
          ok: previewAiConfig.supportsVision ?? false,
          message: previewAiConfig.supportsVision ? 'Preview vision OK' : '当前 Provider 未启用视觉能力',
          createdAt: new Date().toISOString()
        };
        previewAiValidationRecords = [record, ...previewAiValidationRecords];
        return record;
      },
      listValidationRecords: async () => previewAiValidationRecords,
      revokePermissionRecord: async (id) => {
        const record = previewAiPermissionRecords.find((item) => item.id === id);
        if (!record) {
          return undefined;
        }
        const revoked = { ...record, revokedAt: new Date().toISOString() };
        previewAiPermissionRecords = previewAiPermissionRecords.map((item) => (item.id === id ? revoked : item));
        return revoked;
      },
      selectScreenRegionForQuestion: async (prompt) => {
        const assistantMessage: AiConversationMessage = {
          id: `preview-screen-${Date.now()}`,
          role: 'assistant',
          content: `浏览器预览不会截屏。问题：${prompt}`,
          createdAt: new Date().toISOString(),
          status: 'done'
        };
        previewAiConversation = [...previewAiConversation, assistantMessage];
        emitAiConversation();
        return assistantMessage;
      },
      summarizeSelectedFile: async () => {
        const assistantMessage: AiConversationMessage = {
          id: `preview-file-${Date.now()}`,
          role: 'assistant',
          content: '浏览器预览不会读取本地文件，Electron 中会打开系统文件选择器。',
          createdAt: new Date().toISOString(),
          status: 'done'
        };
        previewAiConversation = [...previewAiConversation, assistantMessage];
        emitAiConversation();
        return assistantMessage;
      },
      finishScreenRegionSelection: async () => undefined,
      onStatus: (callback) => {
        aiStatusListeners.add(callback);
        return () => aiStatusListeners.delete(callback);
      },
      onConversation: (callback) => {
        aiConversationListeners.add(callback);
        return () => aiConversationListeners.delete(callback);
      }
    },
    moveBy: async () => undefined,
    showContextMenu: async () => undefined,
    hide: async () => undefined,
    togglePet: async () => undefined,
    listNotificationHistory: async () => [],
    clearNotificationHistory: async () => undefined,
    selectImage: async () => null,
    analyzeImage: async () => ({ subject: '预览角色', type: 'objectSpirit', characteristics: '预览', dominantColor: '#6d7dfd', secondaryColor: '#1f2440' }),
    saveGeneratedTheme: async () => previewThemes[0],
    checkForUpdates: async () => ({ currentVersion: '0.1.0', latestVersion: '0.1.0', hasUpdate: false, releaseUrl: '', checkedAt: new Date().toISOString() }),
    getLastUpdateInfo: async () => null,
    openReleasePage: async () => undefined,
    onStats: (callback) => {
      statsListeners.add(callback);
      return () => statsListeners.delete(callback);
    },
    onSettings: (callback) => {
      settingsListeners.add(callback);
      return () => settingsListeners.delete(callback);
    }
  };
}

export const desktopPet: DesktopPetApi = window.desktopPet ?? createPreviewDesktopPetApi();
