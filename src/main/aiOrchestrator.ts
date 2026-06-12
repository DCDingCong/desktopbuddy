import type {
  AiConversationMessage,
  AiProviderConfig,
  AiRequestContext,
  AiRuntimeState,
  AiSendMessageInput,
  AiToolPlan,
  PetBehaviorIntent,
  PetSettings,
  PetStats,
  PetThemeManifest
} from '../shared/types';
import { describeProviderError, getAiProvider } from './aiProviderRegistry';
import { getAiApiKey } from './aiConfigStore';

interface AiOrchestratorOptions {
  getConfig: () => AiProviderConfig;
  getStats: () => PetStats;
  getSettings: () => PetSettings;
  getTheme: () => PetThemeManifest | undefined;
  getMemorySummary: () => string | undefined;
  getActiveWindow: () => AiRequestContext['activeWindow'];
  emitStatus: (status: AiRuntimeState) => void;
  emitConversation: (messages: AiConversationMessage[]) => void;
  dispatchBehavior: (intent: PetBehaviorIntent) => void;
  executeToolPlan: (plan: AiToolPlan) => Promise<string>;
}

const appVersion = '0.1.0';

function createId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function configured(config: AiProviderConfig) {
  if (!config.enabled || config.provider === 'disabled') {
    return false;
  }
  if (config.provider === 'mockEcho') {
    return true;
  }
  if (config.provider === 'ollama') {
    return Boolean(config.baseUrl.trim() && config.model.trim());
  }
  return Boolean(getAiApiKey(config).trim() && config.baseUrl.trim() && config.model.trim());
}

function parseChineseNumber(value: string) {
  const numeric = Number(value);
  if (!Number.isNaN(numeric)) {
    return numeric;
  }
  const map: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10
  };
  if (value === '半') {
    return 0.5;
  }
  if (value.length === 1) {
    return map[value] ?? 0;
  }
  if (value.startsWith('十')) {
    return 10 + (map[value.slice(1)] ?? 0);
  }
  if (value.includes('十')) {
    const [left, right] = value.split('十');
    return (map[left] ?? 1) * 10 + (map[right] ?? 0);
  }
  return 0;
}

function trailingTitle(content: string) {
  return (
    content
      .replace(/请|帮我|麻烦|记得/g, '')
      .replace(/(后|之后|的时候)?(提醒我|提醒一下我|叫我|通知我|提醒|闹钟|计时器|倒计时)/g, '')
      .replace(/\d+|[一二两三四五六七八九十半]+/g, '')
      .replace(/分钟|小时|个小时|明天|今天|上午|下午|晚上|早上|中午|点|:|：/g, '')
      .trim() || '提醒'
  ).slice(0, 80);
}

function planToolFromText(content: string): AiToolPlan | undefined {
  const text = content.trim();
  const relative = text.match(/([0-9]+|[一二两三四五六七八九十半]+)\s*(分钟|小时|个小时)\s*(后|之后)?.*(提醒|叫我|通知|闹钟|计时|倒计时)/);
  if (relative) {
    const amount = parseChineseNumber(relative[1]);
    const unit = relative[2].includes('小时') ? 60 : 1;
    const afterMinutes = Math.max(1, Math.round(amount * unit));
    const title = trailingTitle(text);
    return {
      tool: text.includes('计时') || text.includes('倒计时') ? 'startTimer' : 'createReminder',
      confidence: 0.92,
      reason: `用户要求在 ${afterMinutes} 分钟后提醒。`,
      args: { title, afterMinutes },
      confirmationText: `${afterMinutes} 分钟后提醒：${title}`
    };
  }

  const tomorrow = text.match(/明天\s*(上午|下午|晚上|早上|中午)?\s*([0-9]{1,2}|[一二两三四五六七八九十]{1,3})\s*点.*(提醒|叫我|通知|闹钟)/);
  if (tomorrow) {
    let hour = parseChineseNumber(tomorrow[2]);
    const period = tomorrow[1] ?? '';
    if ((period === '下午' || period === '晚上') && hour < 12) {
      hour += 12;
    }
    if (period === '中午' && hour < 11) {
      hour += 12;
    }
    const due = new Date();
    due.setDate(due.getDate() + 1);
    due.setHours(hour, 0, 0, 0);
    const afterMinutes = Math.max(1, Math.round((due.getTime() - Date.now()) / 60000));
    const title = trailingTitle(text);
    return {
      tool: 'createReminder',
      confidence: 0.86,
      reason: `用户要求明天 ${hour}:00 提醒。`,
      args: { title, afterMinutes },
      confirmationText: `明天 ${hour}:00 提醒：${title}`
    };
  }

  const todo = text.match(/(待办|todo|记一下|记录一下|任务)(.+)/i);
  if (todo) {
    const title = todo[2].trim().slice(0, 80);
    if (title) {
      return {
        tool: 'createTodoDraft',
        confidence: 0.78,
        reason: '用户要求记录一个本地待办草稿。',
        args: { title },
        confirmationText: `记录待办草稿：${title}`
      };
    }
  }

  return undefined;
}

export class AiOrchestrator {
  private messages: AiConversationMessage[] = [];
  private status: AiRuntimeState;
  private abortController: AbortController | null = null;

  constructor(private readonly options: AiOrchestratorOptions) {
    this.status = this.createStatus('idle');
  }

  getStatus() {
    this.status = {
      ...this.status,
      ...this.createStatus(this.status.status)
    };
    return this.status;
  }

  getConversation() {
    return this.messages;
  }

  clearConversation() {
    this.messages = [];
    this.status = this.createStatus('idle');
    this.options.emitConversation(this.messages);
    this.options.emitStatus(this.status);
  }

  cancel() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.status = this.createStatus('cancelled');
    this.options.dispatchBehavior({
      behavior: 'aiError',
      variant: 'cancelled',
      mood: 'sleepy',
      ttlMs: 1600,
      message: '这次先停下。'
    });
    this.options.emitStatus(this.status);
  }

  async sendMessage(input: AiSendMessageInput) {
    const content = input.content.trim();
    if (!content) {
      throw new Error('请输入要问它的内容。');
    }

    const config = this.options.getConfig();
    if (!configured(config)) {
      this.status = this.createStatus('needsConfig', '请先在设置中启用 AI，并配置可用的 Provider。');
      this.options.emitStatus(this.status);
      throw new Error(this.status.lastError);
    }

    const requestId = createId('airq');
    const userMessage: AiConversationMessage = {
      id: createId('msg'),
      role: 'user',
      content,
      createdAt: nowIso(),
      status: 'done'
    };
    this.messages = [...this.messages, userMessage];
    this.options.emitConversation(this.messages);

    const toolPlan = planToolFromText(content);
    if (toolPlan) {
      return this.handleToolPlan(toolPlan);
    }

    this.abortController?.abort();
    this.abortController = new AbortController();
    this.status = this.createStatus('thinking', undefined, requestId);
    this.options.dispatchBehavior({
      behavior: 'aiThinking',
      variant: 'default',
      mood: 'thinking',
      ttlMs: 3600,
      message: '我想一下。'
    });
    this.options.emitStatus(this.status);

    try {
      const provider = getAiProvider(config);
      const context = this.buildContext(config);
      const assistantMessage: AiConversationMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: '',
        createdAt: nowIso(),
        status: 'streaming'
      };
      this.messages = [...this.messages, assistantMessage];
      this.options.emitConversation(this.messages);

      const input = {
        config,
        context,
        messages: this.messages.filter((message) => message.id !== assistantMessage.id),
        signal: this.abortController.signal
      };

      this.status = this.createStatus('speaking', undefined, requestId);
      this.options.dispatchBehavior({
        behavior: 'aiSpeaking',
        variant: 'default',
        mood: 'focused',
        ttlMs: 3600,
        message: '我整理好了。'
      });
      this.options.emitStatus(this.status);

      const result = provider.stream
        ? await provider.stream(input, (chunk) => {
            this.messages = this.messages.map((message) =>
              message.id === assistantMessage.id ? { ...message, content: message.content + chunk } : message
            );
            this.options.emitConversation(this.messages);
          })
        : await provider.generate(input);

      this.messages = this.messages.map((message) =>
        message.id === assistantMessage.id ? { ...message, content: result.content, status: 'done' } : message
      );
      this.status = this.createStatus('success');
      this.options.dispatchBehavior({
        behavior: 'aiSuccess',
        variant: 'default',
        mood: 'happy',
        ttlMs: 2200,
        message: result.content.length > 28 ? `${result.content.slice(0, 28)}...` : result.content
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return { ...assistantMessage, content: result.content, status: 'done' };
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      const message = aborted ? '这次对话已取消。' : describeProviderError(error);
      const errorMessage: AiConversationMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: message,
        createdAt: nowIso(),
        status: aborted ? 'cancelled' : 'error',
        error: message
      };
      this.messages = [...this.messages, errorMessage];
      this.status = this.createStatus(aborted ? 'cancelled' : 'error', message);
      this.options.dispatchBehavior({
        behavior: 'aiError',
        variant: aborted ? 'cancelled' : 'default',
        mood: 'sleepy',
        ttlMs: 2600,
        message
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return errorMessage;
    } finally {
      this.abortController = null;
    }
  }

  async runExternalAnswer(userContent: string, task: (signal: AbortSignal) => Promise<string>) {
    const content = userContent.trim();
    if (!content) {
      throw new Error('请输入要处理的内容。');
    }

    const config = this.options.getConfig();
    if (!configured(config)) {
      this.status = this.createStatus('needsConfig', '请先在设置中启用 AI，并配置可用的 Provider。');
      this.options.emitStatus(this.status);
      throw new Error(this.status.lastError);
    }

    this.abortController?.abort();
    this.abortController = new AbortController();
    const requestId = createId('airq');
    const userMessage: AiConversationMessage = {
      id: createId('msg'),
      role: 'user',
      content,
      createdAt: nowIso(),
      status: 'done'
    };
    const assistantMessage: AiConversationMessage = {
      id: createId('msg'),
      role: 'assistant',
      content: '',
      createdAt: nowIso(),
      status: 'streaming'
    };
    this.messages = [...this.messages, userMessage, assistantMessage];
    this.status = this.createStatus('thinking', undefined, requestId);
    this.options.dispatchBehavior({
      behavior: 'aiThinking',
      variant: 'external',
      mood: 'thinking',
      ttlMs: 3600,
      message: '我看一下。'
    });
    this.options.emitConversation(this.messages);
    this.options.emitStatus(this.status);

    try {
      const result = await task(this.abortController.signal);
      const done: AiConversationMessage = {
        ...assistantMessage,
        content: result,
        status: 'done'
      };
      this.messages = this.messages.map((message) => (message.id === assistantMessage.id ? done : message));
      this.status = this.createStatus('success');
      this.options.dispatchBehavior({
        behavior: 'aiSuccess',
        variant: 'external',
        mood: 'happy',
        ttlMs: 2600,
        message: result.length > 28 ? `${result.slice(0, 28)}...` : result
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return done;
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      const message = aborted ? '这次请求已取消。' : describeProviderError(error);
      const failed: AiConversationMessage = {
        ...assistantMessage,
        content: message,
        status: aborted ? 'cancelled' : 'error',
        error: message
      };
      this.messages = this.messages.map((entry) => (entry.id === assistantMessage.id ? failed : entry));
      this.status = this.createStatus(aborted ? 'cancelled' : 'error', message);
      this.options.dispatchBehavior({
        behavior: 'aiError',
        variant: aborted ? 'cancelled' : 'external',
        mood: 'sleepy',
        ttlMs: 2600,
        message
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return failed;
    } finally {
      this.abortController = null;
    }
  }

  private async handleToolPlan(plan: AiToolPlan) {
    const toolMessage: AiConversationMessage = {
      id: createId('msg'),
      role: 'assistant',
      content: `需要确认：${plan.confirmationText}`,
      createdAt: nowIso(),
      status: 'sending',
      toolCall: {
        id: createId('tool'),
        tool: plan.tool,
        risk: 'low',
        reason: plan.reason,
        argsPreview: plan.args,
        requiresConfirm: true
      }
    };
    this.messages = [...this.messages, toolMessage];
    this.status = this.createStatus('speaking');
    this.options.dispatchBehavior({
      behavior: 'aiNeedConfirm',
      variant: plan.tool,
      mood: 'focused',
      ttlMs: 3600,
      message: '需要你确认一下。'
    });
    this.options.emitConversation(this.messages);
    this.options.emitStatus(this.status);

    try {
      const result = await this.options.executeToolPlan(plan);
      const done: AiConversationMessage = {
        ...toolMessage,
        content: result,
        status: 'done'
      };
      this.messages = this.messages.map((message) => (message.id === toolMessage.id ? done : message));
      this.status = this.createStatus('success');
      this.options.dispatchBehavior({
        behavior: 'aiSuccess',
        variant: plan.tool,
        mood: 'happy',
        ttlMs: 2600,
        message: result
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return done;
    } catch (error) {
      const message = error instanceof Error ? error.message : '工具调用已取消。';
      const failed: AiConversationMessage = {
        ...toolMessage,
        content: message,
        status: 'cancelled',
        error: message
      };
      this.messages = this.messages.map((entry) => (entry.id === toolMessage.id ? failed : entry));
      this.status = this.createStatus('cancelled', message);
      this.options.dispatchBehavior({
        behavior: 'aiError',
        variant: 'toolCancelled',
        mood: 'sleepy',
        ttlMs: 2200,
        message
      });
      this.options.emitConversation(this.messages);
      this.options.emitStatus(this.status);
      return failed;
    }
  }

  private createStatus(status: AiRuntimeState['status'], lastError?: string, activeRequestId?: string): AiRuntimeState {
    const config = this.options.getConfig();
    return {
      enabled: config.enabled,
      provider: config.provider,
      configured: configured(config),
      status,
      lastError,
      activeRequestId,
      lastMessageAt: this.messages.length > 0 ? this.messages[this.messages.length - 1].createdAt : undefined,
      conversationCount: this.messages.length,
      memoryEnabled: config.memoryEnabled,
      permissions: config.permissions
    };
  }

  private buildContext(config: AiProviderConfig): AiRequestContext {
    const stats = this.options.getStats();
    const settings = this.options.getSettings();
    const theme = this.options.getTheme();

    return {
      time: nowIso(),
      locale: 'zh-CN',
      platform: process.platform,
      appVersion,
      pet: {
        themeId: settings.pet,
        type: theme?.type,
        currentBehavior: stats.behavior.behavior,
        currentVariant: stats.behavior.variant,
        mood: stats.mood,
        energy: stats.energy,
        intimacy: stats.intimacy,
        routineSegment: stats.routineSegment,
        relationshipLevel: stats.relationshipLevel
      },
      recentInteractions: [
        {
          behavior: stats.behavior.behavior,
          variant: stats.behavior.variant,
          at: stats.lastInteractionAt
        }
      ],
      permissions: config.permissions,
      personaPreset: config.personaPreset,
      activeWindow: this.options.getActiveWindow(),
      memory: {
        enabled: config.memoryEnabled,
        summary: config.memoryEnabled ? this.options.getMemorySummary() : undefined
      }
    };
  }
}
