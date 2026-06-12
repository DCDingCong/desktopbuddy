import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, EyeOff, FileText, MessageCircle, MousePointer2, RefreshCw, Send, Settings, Square, Trash2, X } from 'lucide-react';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type {
  AiConversationMessage,
  AiMemoryItem,
  AiRuntimeState,
  NotificationHistoryEntry,
  SafeAiProviderConfig,
  PetAction,
  PetSettings,
  PetStats,
  PetThemeImportResult,
  PetThemeSummary
} from './types';
import { desktopPet } from './desktopPetApi';
import { Live2DSpike } from './live2d/Live2DSpike';
import { Live2DPetRenderer } from './live2d/Live2DPetRenderer';
import { StaticImagePetRenderer } from './StaticImagePetRenderer';
import { generateFramesFromImage } from './canvasTransformer';

const DEFAULT_THEME_ID = 'hiyori-live2d';

const themeDisplayNames: Record<string, string> = {
  'hiyori-live2d': '晴日',
  'wanko-live2d': '暖犬',
  'rice-live2d': '米粒',
  'mark-live2d': '小灵',
  'haru-live2d': '春日'
};

function displayThemeName(theme: PetThemeSummary) {
  return themeDisplayNames[theme.id] ?? theme.displayName;
}

const aiProviderLabels: Record<string, string> = {
  mockEcho: '本地试用',
  openaiCompatible: '自定义服务',
  ollama: '本地 Ollama',
  disabled: '已关闭'
};

const aiStatusLabels: Record<string, string> = {
  idle: '待命',
  needsConfig: '待设置',
  thinking: '思考中',
  speaking: '回复中',
  success: '已回复',
  error: '出错',
  cancelled: '已停止'
};

const aiMessageStatusLabels: Record<string, string> = {
  sending: '发送中',
  streaming: '回复中',
  done: '完成',
  error: '失败',
  cancelled: '已停止'
};

const personaLabels: Record<string, string> = {
  gentle: '温柔',
  witty: '轻吐槽',
  quiet: '安静',
  efficient: '效率'
};

const fallbackStats: PetStats = {
  mood: 72,
  energy: 78,
  hunger: 28,
  intimacy: 35,
  behavior: {
    behavior: 'idleMotion',
    variant: 'default',
    message: '今天也在桌面陪你。'
  },
  resolvedBehavior: {
    themeId: DEFAULT_THEME_ID,
    renderer: 'live2d',
    motion: 'Idle',
    missingMotion: false
  },
  visualState: 'idle',
  message: '今天也在桌面陪你。',
  attentionActive: false,
  lastInteractionAt: Date.now(),
  lastRoutineAt: 0,
  statusText: '它今天也在桌面陪你。',
  relationshipLevel: 'new'
};

const fallbackSettings: PetSettings = {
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

const fallbackThemes: PetThemeSummary[] = [
  {
    id: DEFAULT_THEME_ID,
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
    interactions: []
  }
];

const fallbackAiConfig: SafeAiProviderConfig = {
  enabled: false,
  provider: 'mockEcho',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  supportsVision: false,
  credentialState: 'none',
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

const fallbackAiStatus: AiRuntimeState = {
  enabled: false,
  provider: 'mockEcho',
  configured: false,
  status: 'idle',
  conversationCount: 0,
  memoryEnabled: false,
  permissions: fallbackAiConfig.permissions
};

function usePetSettings() {
  const [settings, setSettings] = useState<PetSettings>(fallbackSettings);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    desktopPet.getSettings().then(setSettings);
    cleanups.push(desktopPet.onSettings(setSettings));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  const updateSetting = async (next: Partial<PetSettings>) => {
    const updated = await desktopPet.updateSettings(next);
    setSettings(updated);
  };

  return { settings, updateSetting };
}

function usePetStats() {
  const [stats, setStats] = useState<PetStats>(fallbackStats);

  useEffect(() => {
    let cleanup: () => void = () => undefined;
    desktopPet.getStats().then(setStats);
    cleanup = desktopPet.onStats(setStats);
    return cleanup;
  }, []);

  return { stats, setStats };
}

function usePetThemes() {
  const [themes, setThemes] = useState<PetThemeSummary[]>(fallbackThemes);

  const refreshThemes = async () => {
    const nextThemes = await desktopPet.reloadThemes();
      if (nextThemes.length > 0) {
        setThemes(nextThemes);
      }
    return nextThemes;
  };

  useEffect(() => {
    desktopPet.listThemes().then((nextThemes) => {
      if (nextThemes.length > 0) {
        setThemes(nextThemes);
      }
    });
  }, []);

  return { themes, refreshThemes, setThemes };
}

function useAiConfig() {
  const [config, setConfig] = useState<SafeAiProviderConfig>(fallbackAiConfig);

  useEffect(() => {
    desktopPet.ai.getConfig().then(setConfig);
    desktopPet.ai.getStatus().then((status) => {
      setConfig((current) => ({
        ...current,
        enabled: status.enabled,
        provider: status.provider,
        memoryEnabled: status.memoryEnabled,
        permissions: status.permissions
      }));
    });
  }, []);

  const updateConfig = async (next: Parameters<typeof desktopPet.ai.updateConfig>[0]) => {
    const updated = await desktopPet.ai.updateConfig(next);
    setConfig(updated);
    return updated;
  };

  return { config, updateConfig };
}

function useAiStatus() {
  const [status, setStatus] = useState<AiRuntimeState>(fallbackAiStatus);

  useEffect(() => {
    desktopPet.ai.getStatus().then(setStatus);
    const cleanup = desktopPet.ai.onStatus(setStatus);
    return cleanup;
  }, []);

  return status;
}

function useAiConversation() {
  const [messages, setMessages] = useState<AiConversationMessage[]>([]);

  useEffect(() => {
    desktopPet.ai.getConversation().then(setMessages);
    const cleanup = desktopPet.ai.onConversation(setMessages);
    return cleanup;
  }, []);

  return { messages, setMessages };
}

function useAiMemories() {
  const [memories, setMemories] = useState<AiMemoryItem[]>([]);

  const refresh = async () => {
    const next = await desktopPet.ai.listMemories();
    setMemories(next);
    return next;
  };

  useEffect(() => {
    refresh();
  }, []);

  return { memories, refresh, setMemories };
}

function useNotificationHistory() {
  const [history, setHistory] = useState<NotificationHistoryEntry[]>([]);

  const refresh = async () => {
    const next = await desktopPet.listNotificationHistory(50);
    setHistory(next);
    return next;
  };

  useEffect(() => {
    refresh();
  }, []);

  return { history, refresh, setHistory };
}

function AiSettingsPanel() {
  const { config, updateConfig } = useAiConfig();
  const status = useAiStatus();
  const { memories, refresh: refreshMemories, setMemories } = useAiMemories();
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [memoryDraft, setMemoryDraft] = useState('');
  const [notice, setNotice] = useState('');

  const saveApiKey = async () => {
    try {
      await updateConfig({ apiKey: apiKeyDraft });
      setApiKeyDraft('');
      setNotice(apiKeyDraft ? '密钥已保存。' : '密钥已清空。');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '密钥保存失败。');
    }
  };

  const addMemory = async () => {
    const content = memoryDraft.trim();
    if (!content) {
      setNotice('请先输入要记住的偏好。');
      return;
    }
    await desktopPet.ai.addMemory({ type: 'preference', content });
    setMemoryDraft('');
    await refreshMemories();
    setNotice('已记住这条偏好。');
  };

  const deleteMemory = async (id: string) => {
    await desktopPet.ai.deleteMemory(id);
    setMemories((current) => current.filter((item) => item.id !== id));
    setNotice('偏好已删除。');
  };

  const clearMemories = async () => {
    await desktopPet.ai.clearMemories();
    setMemories([]);
    setNotice('已清空保存的偏好。');
  };

  return (
    <section className="settings-section ai-settings-panel" aria-label="智能陪伴设置">
      <div className="settings-section-title">智能陪伴</div>
      <label className="setting-toggle">
        <span>
          <strong>开启智能对话</strong>
          <small>关闭后，桌宠只保留动作和陪伴反馈。</small>
        </span>
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(event) => updateConfig({ enabled: event.currentTarget.checked })}
        />
      </label>

      <label className="setting-field">
        <span>服务模式</span>
        <select value={config.provider} onChange={(event) => updateConfig({ provider: event.currentTarget.value as never })}>
          <option value="mockEcho">本地试用</option>
          <option value="ollama">本地 Ollama</option>
          <option value="openaiCompatible">自定义智能服务</option>
          <option value="disabled">关闭</option>
        </select>
      </label>

      <label className="setting-field">
        <span>人格风格</span>
        <select value={config.personaPreset} onChange={(event) => updateConfig({ personaPreset: event.currentTarget.value as never })}>
          <option value="gentle">温柔陪伴</option>
          <option value="witty">轻吐槽</option>
          <option value="quiet">安静克制</option>
          <option value="efficient">效率助手</option>
        </select>
      </label>

      {config.provider === 'openaiCompatible' ? (
        <>
          <label className="setting-field">
            <span>服务地址</span>
            <input value={config.baseUrl} onChange={(event) => updateConfig({ baseUrl: event.currentTarget.value })} />
          </label>

          <label className="setting-field">
            <span>模型名称</span>
            <input value={config.model} onChange={(event) => updateConfig({ model: event.currentTarget.value })} />
          </label>

          <label className="setting-field">
            <span>访问密钥</span>
            <input
              type="password"
              value={apiKeyDraft}
              placeholder={config.hasApiKey ? '已保存，输入新值可替换' : '仅保存在本机'}
              onChange={(event) => setApiKeyDraft(event.currentTarget.value)}
            />
          </label>
        </>
      ) : config.provider === 'ollama' ? (
        <>
          <label className="setting-field">
            <span>服务地址</span>
            <input
              value={config.baseUrl || 'http://localhost:11434/v1'}
              placeholder="http://localhost:11434/v1"
              onChange={(event) => updateConfig({ baseUrl: event.currentTarget.value })}
            />
          </label>

          <label className="setting-field">
            <span>模型名称</span>
            <input
              value={config.model}
              placeholder="llama3"
              onChange={(event) => updateConfig({ model: event.currentTarget.value })}
            />
          </label>

          <div className="settings-muted-panel">Ollama 本地运行，不需要 API key。请确保 Ollama 已启动。</div>
        </>
      ) : (
        <div className="settings-muted-panel">本地试用模式不需要密钥，适合先体验对话流程。</div>
      )}

      <div className="setting-actions">
        {config.provider === 'openaiCompatible' ? (
          <button type="button" onClick={saveApiKey}>
            保存密钥
          </button>
        ) : null}
        <button type="button" onClick={() => desktopPet.openAiChat()}>
          打开对话
        </button>
      </div>

      <label className="setting-row">
        <span>对话记忆轮数</span>
        <strong>{config.maxHistoryMessages ?? 10}</strong>
        <input
          type="range"
          min="4"
          max="50"
          step="2"
          value={config.maxHistoryMessages ?? 10}
          onChange={(event) => updateConfig({ maxHistoryMessages: Number(event.currentTarget.value) })}
        />
      </label>

      <label className="setting-toggle">
        <span>
          <strong>记住偏好</strong>
          <small>只保存你手动添加的内容，可随时删除。</small>
        </span>
        <input
          type="checkbox"
          checked={config.memoryEnabled}
          onChange={(event) => updateConfig({ memoryEnabled: event.currentTarget.checked })}
        />
      </label>

      <div className="ai-memory-editor" aria-label="长期记忆管理">
        <div className="ai-memory-editor-head">
          <strong>偏好</strong>
          <button type="button" onClick={clearMemories} disabled={memories.length === 0}>
            清空
          </button>
        </div>
        <label className="setting-field">
          <span>内容</span>
          <textarea
            value={memoryDraft}
            maxLength={240}
            rows={3}
            placeholder="例如：工作时少打扰我，提醒尽量简短。"
            onChange={(event) => setMemoryDraft(event.currentTarget.value)}
          />
        </label>
        <div className="setting-actions">
          <button type="button" onClick={addMemory}>
            保存偏好
          </button>
        </div>
        <div className="ai-memory-list">
          {memories.length === 0 ? (
            <span className="ai-memory-empty">还没有保存偏好。</span>
          ) : (
            memories.map((memory) => (
              <article key={memory.id} className="ai-memory-item">
                <div>
                  <strong>偏好</strong>
                  <span>{memory.content}</span>
                </div>
                <button type="button" onClick={() => deleteMemory(memory.id)}>
                  删除
                </button>
              </article>
            ))
          )}
        </div>
      </div>

      <div className="settings-muted-panel">
        当前状态：{status.configured ? '可对话' : '未配置'}。{personaLabels[config.personaPreset]}风格不会覆盖权限和隐私规则。
      </div>
      {notice ? <div className="theme-debug-notice">{notice}</div> : null}
    </section>
  );
}

function UpdateCheckSection() {
  const [updateInfo, setUpdateInfo] = useState<{ currentVersion: string; latestVersion: string; hasUpdate: boolean; releaseUrl: string; checkedAt: string } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    desktopPet.getLastUpdateInfo().then(setUpdateInfo).catch(() => undefined);
  }, []);

  const check = async () => {
    setChecking(true);
    try {
      const info = await desktopPet.checkForUpdates();
      setUpdateInfo(info);
    } catch {
      // ignore
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="settings-section" aria-label="版本更新">
      <div className="settings-section-title">版本更新</div>
      <div className="setting-row">
        <span>当前版本</span>
        <strong>{updateInfo?.currentVersion ?? '...'}</strong>
      </div>
      {updateInfo?.hasUpdate ? (
        <div className="update-available">
          <span>发现新版本 {updateInfo.latestVersion}</span>
          <button type="button" onClick={() => desktopPet.openReleasePage(updateInfo.releaseUrl)}>
            前往下载
          </button>
        </div>
      ) : updateInfo ? (
        <div className="settings-muted-panel">已是最新版本。</div>
      ) : null}
      <div className="setting-actions">
        <button type="button" onClick={check} disabled={checking}>
          <RefreshCw size={14} strokeWidth={2.3} className={checking ? 'spin' : ''} />
          {checking ? '检查中...' : '检查更新'}
        </button>
      </div>
    </section>
  );
}

function SettingsControls({
  settings,
  updateSetting,
  themes,
  currentTheme,
  refreshThemes,
  setThemes,
  notificationHistory,
  refreshNotificationHistory
}: {
  settings: PetSettings;
  updateSetting: (next: Partial<PetSettings>) => Promise<void>;
  themes: PetThemeSummary[];
  currentTheme: PetThemeSummary | undefined;
  refreshThemes: () => Promise<PetThemeSummary[]>;
  setThemes: Dispatch<SetStateAction<PetThemeSummary[]>>;
  notificationHistory: NotificationHistoryEntry[];
  refreshNotificationHistory: () => Promise<NotificationHistoryEntry[]>;
}) {
  const isLive2D = currentTheme?.renderer === 'live2d';
  const intensityText = {
    quiet: '安静',
    standard: '标准',
    active: '活跃'
  }[settings.routineIntensity];
  const [themeNotice, setThemeNotice] = useState('');

  const importTheme = async () => {
    const result: PetThemeImportResult = await desktopPet.importThemeZip();
    const nextThemes = await refreshThemes();
    setThemes(nextThemes);
    const issueSummary = result.issues
      .slice(0, 4)
      .map((issue) => `${issue.code}: ${issue.message}`)
      .join(' / ');
    setThemeNotice(result.ok ? `主题已导入：${result.themeId}` : issueSummary || '主题导入失败。');
  };

  const toggleTheme = async (theme: PetThemeSummary) => {
    if (theme.origin !== 'user') {
      return;
    }
    await desktopPet.enableUserTheme(theme.id, !theme.enabled);
    await refreshThemes();
    setThemeNotice(`${theme.displayName} 已${theme.enabled ? '禁用' : '启用'}`);
  };

  const deleteTheme = async (theme: PetThemeSummary) => {
    if (theme.origin !== 'user') {
      return;
    }
    const deleted = await desktopPet.deleteUserTheme(theme.id);
    await refreshThemes();
    setThemeNotice(deleted ? `${theme.displayName} 已删除` : '内置主题不能删除。');
  };

  const importConfig = async () => {
    await desktopPet.importConfig();
    setThemeNotice('配置已导入。');
  };

  return (
    <div className="settings-controls">
      <section className="settings-section" aria-label="显示设置">
        <div className="settings-section-title">显示</div>
        <label className="setting-row">
          <span>桌宠大小</span>
          <strong>{settings.size}%</strong>
          <input
            type="range"
            min="28"
            max="170"
            step="5"
            value={settings.size}
            onChange={(event) => updateSetting({ size: Number(event.currentTarget.value) })}
          />
        </label>

        <label className="setting-row">
          <span>透明度</span>
          <strong>{settings.opacity}%</strong>
          <input
            type="range"
            min="35"
            max="100"
            step="5"
            value={settings.opacity}
            onChange={(event) => updateSetting({ opacity: Number(event.currentTarget.value) })}
          />
        </label>

        <div className="setting-actions">
          {isLive2D ? (
            <button type="button" onClick={() => updateSetting({ opacity: 100, size: Math.max(settings.size, 75) })}>
              推荐显示
            </button>
          ) : null}
          <button type="button" onClick={() => updateSetting({ size: 100, opacity: 100 })}>
            重置显示
          </button>
        </div>
      </section>

      <section className="settings-section" aria-label="桌面体验">
        <div className="settings-section-title">桌面体验</div>
        <label className="setting-toggle">
          <span>
            <strong>开机自启</strong>
            <small>登录系统后自动显示桌宠。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.launchAtLogin}
            onChange={(event) => updateSetting({ launchAtLogin: event.currentTarget.checked })}
          />
        </label>
        <label className="setting-toggle">
          <span>
            <strong>点击穿透</strong>
            <small>鼠标可以点到桌宠后面的窗口。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.clickThrough}
            onChange={(event) => updateSetting({ clickThrough: event.currentTarget.checked })}
          />
        </label>
        <label className="setting-toggle">
          <span>
            <strong>边缘吸附</strong>
            <small>拖到屏幕边缘时自动贴齐。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.edgeSnapEnabled}
            onChange={(event) => updateSetting({ edgeSnapEnabled: event.currentTarget.checked })}
          />
        </label>
        <label className="setting-field">
          <span>显示位置</span>
          <select value={settings.displayMode} onChange={(event) => updateSetting({ displayMode: event.currentTarget.value as PetSettings['displayMode'] })}>
            <option value="remembered">记住上次位置</option>
            <option value="primary">固定在主屏幕</option>
            <option value="current">跟随当前屏幕</option>
          </select>
        </label>
        <label className="setting-toggle">
          <span>
            <strong>全局快捷键</strong>
            <small>默认打开轻量菜单。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.globalShortcutEnabled}
            onChange={(event) => updateSetting({ globalShortcutEnabled: event.currentTarget.checked })}
          />
        </label>
        <label className="setting-field">
          <span>快捷键动作</span>
          <select
            value={settings.globalShortcutAction}
            onChange={(event) => updateSetting({ globalShortcutAction: event.currentTarget.value as PetSettings['globalShortcutAction'] })}
          >
            <option value="quickMenu">打开快捷菜单</option>
            <option value="aiChat">打开 AI 问答</option>
            <option value="togglePet">显示或隐藏桌宠</option>
          </select>
        </label>
      </section>

      <AiSettingsPanel />

      <section className="settings-section" aria-label="陪伴设置">
        <div className="settings-section-title">陪伴</div>
        <label className="setting-toggle">
          <span>
            <strong>主动陪伴</strong>
            <small>桌宠会偶尔主动反馈状态。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.routineEnabled}
            onChange={(event) => updateSetting({ routineEnabled: event.currentTarget.checked })}
          />
        </label>
        <div className="segmented-control" aria-label="陪伴节奏">
          {(['quiet', 'standard', 'active'] as const).map((value) => (
            <button
              type="button"
              key={value}
              className={settings.routineIntensity === value ? 'segmented-control-active' : ''}
              onClick={() => updateSetting({ routineIntensity: value })}
            >
              {{ quiet: '安静', standard: '标准', active: '活跃' }[value]}
            </button>
          ))}
        </div>
        <div className="setting-note">当前：{intensityText}</div>
        <label className="setting-toggle">
          <span>
            <strong>夜间安静</strong>
            <small>
              {settings.quietHoursStart} - {settings.quietHoursEnd}
            </small>
          </span>
          <input
            type="checkbox"
            checked={settings.quietHoursEnabled}
            onChange={(event) => updateSetting({ quietHoursEnabled: event.currentTarget.checked })}
          />
        </label>
        <div className="quiet-hours-grid">
          <label>
            <span>开始</span>
            <input
              type="time"
              value={settings.quietHoursStart}
              onChange={(event) => updateSetting({ quietHoursStart: event.currentTarget.value })}
            />
          </label>
          <label>
            <span>结束</span>
            <input
              type="time"
              value={settings.quietHoursEnd}
              onChange={(event) => updateSetting({ quietHoursEnd: event.currentTarget.value })}
            />
          </label>
        </div>
        <label className="setting-toggle">
          <span>
            <strong>气泡反馈</strong>
            <small>关闭后仍会动作，但不显示气泡文字。</small>
          </span>
          <input
            type="checkbox"
            checked={settings.bubbleEnabled}
            onChange={(event) => updateSetting({ bubbleEnabled: event.currentTarget.checked })}
          />
        </label>
      </section>

      <div className="pet-preset-section" aria-label="主题管理">
        <div className="pet-preset-title">角色</div>
        <div className="pet-preset-picker">
          {themes.map((theme) => (
            <button
              type="button"
              key={theme.id}
              className={`pet-preset-option ${settings.pet === theme.id ? 'pet-preset-option-active' : ''}`}
              onClick={() => updateSetting({ pet: theme.id })}
              aria-pressed={settings.pet === theme.id}
              title={`切换为 ${displayThemeName(theme)}`}
            >
              <span className="pet-preset-swatches" aria-hidden="true">
                {theme.colors.swatches.map((color) => (
                  <i key={color} style={{ background: color }} />
                ))}
              </span>
              <span>{displayThemeName(theme)}</span>
              <span className="pet-preset-meta">
                {theme.origin === 'user' ? '用户主题' : '内置'} · {theme.renderer} · {theme.interactions.length} 互动 ·{' '}
                {theme.routine?.segments.length ?? 0} 作息
              </span>
              {theme.source?.license ? <span className="pet-preset-meta">{theme.source.license}</span> : null}
              <em className={`pet-preset-health pet-preset-health-${theme.health?.status ?? 'not-required'}`}>
                {theme.health?.ready === false ? '需检查' : '可用'}
              </em>
              <span className="pet-preset-actions">
                <i
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.stopPropagation();
                    desktopPet.previewThemeBehavior(theme.id, theme.interactions[0]?.behavior ?? 'idleMotion.default');
                  }}
                >
                  预览
                </i>
                <i
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.stopPropagation();
                    desktopPet.openThemeAssets(theme.id);
                  }}
                >
                  资源
                </i>
              </span>
              {theme.origin === 'user' ? (
                <span className="pet-preset-actions">
                  <i
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleTheme(theme);
                    }}
                  >
                    {theme.enabled === false ? '启用' : '禁用'}
                  </i>
                  <i
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteTheme(theme);
                    }}
                  >
                    删除
                  </i>
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <button type="button" className="import-theme-placeholder" onClick={importTheme}>
          导入角色包
        </button>
        <button
          type="button"
          className="import-theme-placeholder import-theme-placeholder-accent"
          onClick={async () => {
            try {
              setThemeNotice('正在选择图片...');
              const selected = await desktopPet.selectImage();
              if (!selected) { setThemeNotice(''); return; }

              setThemeNotice('AI 正在分析图片...');
              const analysis = await desktopPet.analyzeImage(selected.imageDataUrl);

              setThemeNotice('正在生成动画帧...');
              const frames = await generateFramesFromImage(selected.imageDataUrl);

              setThemeNotice('正在打包主题...');
              const summary = await desktopPet.saveGeneratedTheme(frames, analysis);

              await refreshThemes();
              setThemeNotice(`已生成主题：${summary.displayName}`);
            } catch (error) {
              setThemeNotice(error instanceof Error ? error.message : '生成失败。');
            }
          }}
        >
          AI 一键生成主题
        </button>
        {themeNotice ? <div className="theme-debug-notice">{themeNotice}</div> : null}
      </div>

      <UpdateCheckSection />

      <section className="settings-section" aria-label="数据管理">
        <div className="settings-section-title">数据</div>
        <div className="setting-actions">
          <button type="button" onClick={importConfig}>
            导入配置
          </button>
          <button type="button" onClick={() => desktopPet.openUserDataDir()}>
            打开数据目录
          </button>
        </div>
      </section>

      <section className="settings-section" aria-label="通知历史">
        <div className="settings-section-title">通知历史</div>
        <div className="setting-actions">
          <button type="button" onClick={async () => {
            await desktopPet.clearNotificationHistory();
            await refreshNotificationHistory();
          }}>
            清空历史
          </button>
          <button type="button" onClick={() => refreshNotificationHistory()}>
            刷新
          </button>
        </div>
        <div className="ai-memory-list">
          {notificationHistory.length === 0 ? (
            <span className="ai-memory-empty">还没有通知记录。</span>
          ) : (
            notificationHistory.slice(0, 20).map((entry) => (
              <article key={entry.id} className="ai-memory-item">
                <div>
                  <strong>{entry.kind}</strong>
                  <span>{entry.message}</span>
                  <small>{new Date(entry.firedAt).toLocaleString('zh-CN')}</small>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function SettingsWindow() {
  const { settings, updateSetting } = usePetSettings();
  const { themes, refreshThemes, setThemes } = usePetThemes();
  const { history: notificationHistory, refresh: refreshNotificationHistory } = useNotificationHistory();
  const currentTheme = useMemo(() => themes.find((theme) => theme.id === settings.pet), [settings.pet, themes]);

  return (
    <main className={`settings-window pet-${settings.pet}`}>
      <header className="settings-window-head">
        <div>
          <span>桌面伙伴</span>
          <strong>设置</strong>
        </div>
        <button type="button" onClick={() => desktopPet.closeSettings()} aria-label="关闭设置">
          <X size={17} strokeWidth={2.4} />
        </button>
      </header>

      <SettingsControls
        settings={settings}
        updateSetting={updateSetting}
        themes={themes}
        currentTheme={currentTheme}
        refreshThemes={refreshThemes}
        setThemes={setThemes}
        notificationHistory={notificationHistory}
        refreshNotificationHistory={refreshNotificationHistory}
      />
    </main>
  );
}

function AiChatWindow() {
  const status = useAiStatus();
  const { messages, setMessages } = useAiConversation();
  const [input, setInput] = useState('');
  const [screenPrompt, setScreenPrompt] = useState('请简要说明这个区域，并指出我下一步可以做什么。');
  const [sending, setSending] = useState(false);
  const [localError, setLocalError] = useState('');

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const content = input.trim();
    if (!content || sending) {
      return;
    }
    setInput('');
    setLocalError('');
    setSending(true);
    const optimistic: AiConversationMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
      status: 'sending'
    };
    setMessages((current) => [...current, optimistic]);
    try {
      await desktopPet.ai.sendMessage({ content });
      await desktopPet.ai.getConversation().then(setMessages);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : '发送失败。');
      await desktopPet.ai.getConversation().then(setMessages);
    } finally {
      setSending(false);
    }
  };

  const clearConversation = async () => {
    await desktopPet.ai.clearConversation();
    setMessages([]);
    setLocalError('');
  };

  const copyMessage = async (message: AiConversationMessage) => {
    await navigator.clipboard?.writeText(message.content);
  };

  const runExternalAction = async (task: () => Promise<AiConversationMessage>) => {
    if (sending) {
      return;
    }
    setSending(true);
    setLocalError('');
    try {
      await task();
      await desktopPet.ai.getConversation().then(setMessages);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : '请求失败。');
      await desktopPet.ai.getConversation().then(setMessages);
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="ai-chat-window">
      <header className="ai-chat-head">
        <div>
          <span>
            <MessageCircle size={15} strokeWidth={2.4} />
            桌面伙伴
          </span>
          <strong>{status.configured ? '问问它' : '先完成设置'}</strong>
        </div>
        <button type="button" onClick={() => desktopPet.closeAiChat()} aria-label="关闭对话">
          <X size={17} strokeWidth={2.4} />
        </button>
      </header>

      <section className={`ai-status-strip ai-status-${status.status}`}>
        <span>{aiProviderLabels[status.provider] ?? '智能服务'}</span>
        <strong>{aiStatusLabels[status.status] ?? '待命'}</strong>
        <em>{status.memoryEnabled ? '已记住偏好' : '不记偏好'}</em>
      </section>

      <section className="ai-context-actions" aria-label="上下文工具">
        <label>
          <span>选区问题</span>
          <input value={screenPrompt} onChange={(event) => setScreenPrompt(event.currentTarget.value)} />
        </label>
        <div>
          <button
            type="button"
            disabled={!status.configured || sending}
            onClick={() => runExternalAction(() => desktopPet.ai.selectScreenRegionForQuestion(screenPrompt))}
          >
            <MousePointer2 size={14} strokeWidth={2.3} />
            选区提问
          </button>
          <button
            type="button"
            disabled={!status.configured || sending}
            onClick={() => runExternalAction(() => desktopPet.ai.summarizeSelectedFile())}
          >
            <FileText size={14} strokeWidth={2.3} />
            总结文件
          </button>
        </div>
      </section>

      {!status.configured ? (
        <section className="ai-config-empty">
          <strong>还不能对话</strong>
          <span>请先在设置里开启智能对话，或选择本地试用模式。</span>
          <button type="button" onClick={() => desktopPet.openSettings()}>
            打开设置
          </button>
        </section>
      ) : null}

      <section className="ai-message-list" aria-label="智能对话记录">
        {messages.length === 0 ? (
          <div className="ai-empty-message">这里会显示你和桌宠的轻量对话。它不会自动读取屏幕、文件或剪贴板。</div>
        ) : (
          messages.map((message) => (
            <article key={message.id} className={`ai-message ai-message-${message.role}`}>
              <p>{message.content || (message.status === 'streaming' ? '...' : '')}</p>
              <footer>
                <span>{new Date(message.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
                {message.status ? <em>{aiMessageStatusLabels[message.status] ?? message.status}</em> : null}
                {message.toolCall ? <em>{message.toolCall.tool}</em> : null}
                <button type="button" onClick={() => copyMessage(message)} title="复制">
                  <Copy size={13} strokeWidth={2.3} />
                </button>
              </footer>
            </article>
          ))
        )}
      </section>

      {localError || status.lastError ? <div className="ai-error-line">{localError || status.lastError}</div> : null}

      <form className="ai-chat-input" onSubmit={send}>
        <textarea
          value={input}
          rows={3}
          placeholder={status.configured ? '输入一个简短问题...' : '先在设置中开启对话'}
          disabled={!status.configured || sending}
          onChange={(event) => setInput(event.currentTarget.value)}
        />
        <div>
          <button
            type="button"
            onClick={() => desktopPet.ai.cancel()}
            disabled={!sending && status.status !== 'thinking' && status.status !== 'speaking'}
          >
            <Square size={14} strokeWidth={2.4} />
            停止
          </button>
          <button type="button" onClick={clearConversation} disabled={messages.length === 0}>
            <Trash2 size={14} strokeWidth={2.4} />
            清空
          </button>
          <button type="submit" disabled={!status.configured || sending || !input.trim()}>
            <Send size={14} strokeWidth={2.4} />
            发送
          </button>
        </div>
      </form>
    </main>
  );
}

function PetWindow() {
  const { stats, setStats } = usePetStats();
  const { settings } = usePetSettings();
  const { themes } = usePetThemes();
  const [burst, setBurst] = useState('');
  const dragRef = useRef({
    pointerId: -1,
    x: 0,
    y: 0,
    dragging: false,
    moved: false,
    velocityX: 0,
    velocityY: 0,
    samples: [] as Array<{ x: number; y: number; t: number }>
  });

  useEffect(() => {
    if (!settings.bubbleEnabled || !stats.message) {
      return;
    }
    setBurst(stats.message);
    const timer = window.setTimeout(() => setBurst(''), 2400);
    return () => window.clearTimeout(timer);
  }, [stats.message]);

  const runAction = async (action: PetAction) => {
    const next = await desktopPet.action(action);
    setStats(next);
  };

  const dispatchPointerAttention = async (
    type: 'attention-enter' | 'attention-move' | 'attention-leave',
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(rect.width, 1)));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(rect.height, 1)));
    const next = await desktopPet.dispatchEvent({ type, payload: { x, y } });
    setStats(next);
  };

  const currentTheme = useMemo(() => themes.find((theme) => theme.id === settings.pet), [settings.pet, themes]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.screenX,
      y: event.screenY,
      dragging: false,
      moved: false,
      velocityX: 0,
      velocityY: 0,
      samples: []
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = async (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) {
      if (stats.attentionActive) {
        await dispatchPointerAttention('attention-move', event);
      }
      return;
    }

    const dx = event.screenX - drag.x;
    const dy = event.screenY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) < 2) {
      return;
    }

    if (!drag.dragging) {
      drag.dragging = true;
      drag.moved = true;
      drag.samples = [];
      await runAction('drag-start');
    }

    drag.samples.push({ x: event.screenX, y: event.screenY, t: performance.now() });
    if (drag.samples.length > 5) {
      drag.samples = drag.samples.slice(-5);
    }

    drag.x = event.screenX;
    drag.y = event.screenY;
    await desktopPet.moveBy({ x: dx, y: dy });
  };

  const onPointerUp = async (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) {
      return;
    }

    event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current.pointerId = -1;

    if (drag.dragging || drag.moved) {
      let vx = 0;
      let vy = 0;
      const samples = drag.samples;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = (last.t - first.t) / 1000;
        if (dt > 0.001) {
          vx = (last.x - first.x) / dt;
          vy = (last.y - first.y) / dt;
        }
      }
      drag.samples = [];
      await desktopPet.action('drag-end', { vx, vy });
      return;
    }

    await runAction('pet');
  };

  const onPointerEnter = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId !== -1) {
      return;
    }
    await dispatchPointerAttention('attention-enter', event);
  };

  const onPointerLeave = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId !== -1) {
      return;
    }
    await dispatchPointerAttention('attention-leave', event);
  };

  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    desktopPet.showContextMenu();
  };

  return (
    <main
      className={`pet-stage mode-${stats.visualState} pet-${settings.pet}`}
      style={{ '--pet-size': settings.size / 100 } as CSSProperties & Record<'--pet-size', number>}
      onContextMenu={onContextMenu}
    >
      <section className={`speech ${burst ? 'speech-visible' : ''}`}>{burst}</section>
      <section className="companion-status" aria-label="宠物状态">
        {stats.statusText ?? '它今天也在桌面陪你。'}
      </section>

      <div
        className="pet-hit-area"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {stats.resolvedBehavior.renderer === 'staticImage' ? (
          <StaticImagePetRenderer
            settings={settings}
            resolvedBehavior={stats.resolvedBehavior}
            visualState={stats.visualState}
            attentionPoint={stats.attentionPoint}
            behaviorKey={stats.behavior.behavior}
            motionEventKey={`${stats.behavior.behavior}.${stats.behavior.variant ?? 'default'}:${
              stats.lastInteractionAt ?? 0
            }:${stats.lastRoutineAt ?? 0}`}
          />
        ) : (
          <Live2DPetRenderer
            settings={settings}
            resolvedBehavior={stats.resolvedBehavior}
            visualState={stats.visualState}
            attentionPoint={stats.attentionPoint}
            motionEventKey={`${stats.behavior.behavior}.${stats.behavior.variant ?? 'default'}:${
              stats.lastInteractionAt ?? 0
            }:${stats.lastRoutineAt ?? 0}`}
          />
        )}
      </div>

      <nav className="quick-actions" aria-label="桌宠操作">
        <button type="button" title="设置" onClick={() => desktopPet.openSettings()}>
          <Settings size={16} strokeWidth={2.25} />
        </button>
        <button type="button" title="隐藏" onClick={() => desktopPet.hide()}>
          <EyeOff size={16} strokeWidth={2.25} />
        </button>
      </nav>
    </main>
  );
}

function ScreenRegionSelector() {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [current, setCurrent] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.querySelector<HTMLElement>('.screen-region-overlay')?.focus();
  }, []);

  const rect = useMemo(() => {
    if (!start || !current) {
      return null;
    }
    return {
      x: Math.min(start.x, current.x),
      y: Math.min(start.y, current.y),
      width: Math.abs(start.x - current.x),
      height: Math.abs(start.y - current.y)
    };
  }, [current, start]);

  const finish = async () => {
    if (!rect || rect.width < 24 || rect.height < 24) {
      await desktopPet.ai.finishScreenRegionSelection(null);
      return;
    }
    await desktopPet.ai.finishScreenRegionSelection(rect);
  };

  return (
    <main
      className="screen-region-overlay"
      tabIndex={0}
      onPointerDown={(event) => {
        setStart({ x: event.clientX, y: event.clientY });
        setCurrent({ x: event.clientX, y: event.clientY });
      }}
      onPointerMove={(event) => {
        if (start) {
          setCurrent({ x: event.clientX, y: event.clientY });
        }
      }}
      onPointerUp={finish}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          desktopPet.ai.finishScreenRegionSelection(null);
        }
      }}
    >
      <div className="screen-region-hint">拖拽选择一次性屏幕区域，Esc 取消</div>
      {rect ? (
        <div
          className="screen-region-box"
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height
          }}
        />
      ) : null}
    </main>
  );
}

function QuickMenuWindow() {
  const [prompt, setPrompt] = useState('请简要说明这个区域，并指出我下一步可以做什么。');
  const [notice, setNotice] = useState('');

  const run = async (task: () => Promise<unknown>) => {
    try {
      await task();
      await desktopPet.closeQuickMenu();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '操作失败。');
    }
  };

  return (
    <main className="quick-menu-window">
      <header>
        <span>快捷菜单</span>
        <button type="button" onClick={() => desktopPet.closeQuickMenu()} aria-label="关闭快捷菜单">
          <X size={15} strokeWidth={2.4} />
        </button>
      </header>
      <button type="button" onClick={() => run(() => desktopPet.openAiChat())}>
        <MessageCircle size={16} strokeWidth={2.3} />
        AI 问答
      </button>
      <label>
        <span>选区问题</span>
        <input value={prompt} onChange={(event) => setPrompt(event.currentTarget.value)} />
      </label>
      <button type="button" onClick={() => run(() => desktopPet.ai.selectScreenRegionForQuestion(prompt))}>
        <MousePointer2 size={16} strokeWidth={2.3} />
        屏幕选区提问
      </button>
      <button type="button" onClick={() => run(() => desktopPet.togglePet())}>
        <EyeOff size={16} strokeWidth={2.3} />
        显示或隐藏桌宠
      </button>
      {notice ? <div className="quick-menu-notice">{notice}</div> : null}
    </main>
  );
}

export function App() {
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'settings') {
    return <SettingsWindow />;
  }
  if (view === 'live2d-spike') {
    return <Live2DSpike />;
  }
  if (view === 'ai-chat') {
    return <AiChatWindow />;
  }
  if (view === 'screen-region') {
    return <ScreenRegionSelector />;
  }
  if (view === 'quick-menu') {
    return <QuickMenuWindow />;
  }
  return <PetWindow />;
}

