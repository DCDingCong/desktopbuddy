import type {
  AiConversationMessage,
  AiProviderConfig,
  AiProviderKind,
  AiRequestContext,
  AiValidationRecord
} from '../shared/types';
import { getAiApiKey } from './aiConfigStore';

export interface AiProviderInput {
  config: AiProviderConfig;
  context: AiRequestContext;
  messages: AiConversationMessage[];
  signal: AbortSignal;
}

export interface AiProviderResult {
  content: string;
}

export interface AiProvider {
  generate(input: AiProviderInput): Promise<AiProviderResult>;
  stream?(input: AiProviderInput, onChunk: (chunk: string) => void): Promise<AiProviderResult>;
}

function sanitizeError(error: unknown) {
  if (error instanceof Error) {
    return error.message.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, 'Bearer [redacted]');
  }
  return 'AI 请求失败。';
}

function normalizeChatCompletionsUrl(baseUrl: string) {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  if (trimmed.endsWith('/v1')) {
    return `${trimmed}/chat/completions`;
  }
  return `${trimmed}/v1/chat/completions`;
}

export function systemPrompt(context: AiRequestContext) {
  const persona = {
    gentle: '人格风格：温柔、稳定、少打扰，像轻声陪在桌面的伙伴。',
    witty: '人格风格：轻微吐槽、机灵，但不要刻薄或喧宾夺主。',
    quiet: '人格风格：安静克制，尽量用一两句话回答。',
    efficient: '人格风格：效率助手，优先给清晰步骤和下一步行动。'
  }[context.personaPreset ?? 'gentle'];
  return [
    '你是 Desktop Buddy 的桌面陪伴 AI。',
    '回答要简短、温和、低打扰，优先给出能立刻使用的帮助。',
    '不要声称自己看到了屏幕、文件或剪贴板，除非上下文明确提供了用户授权内容。',
    '无论人格如何，都不能覆盖权限、安全和隐私规则。',
    persona,
    `当前宠物主题：${context.pet.themeId}，行为：${context.pet.currentBehavior}${
      context.pet.currentVariant ? `.${context.pet.currentVariant}` : ''
    }。`,
    context.activeWindow?.friendlyName
      ? (() => {
          const app = context.activeWindow.friendlyName;
          const file = context.activeWindow.fileName;
          const title = context.activeWindow.title;
          if (file) {
            return `用户当前正在使用 ${app}，正在查看"${file}"。这只是窗口标题信息，不代表你看到了窗口内容。`;
          }
          if (title && title !== app) {
            return `用户当前正在使用 ${app}，窗口标题是"${title}"。这只是窗口标题信息，不代表你看到了窗口内容。`;
          }
          return `用户当前正在使用 ${app}。这只是窗口标题信息，不代表你看到了窗口内容。`;
        })()
      : '',
    context.memory.enabled && context.memory.summary ? `用户手动确认的长期记忆摘要：\n${context.memory.summary}` : '',
    `当前时间：${context.time}。`
  ]
    .filter(Boolean)
    .join('\n');
}

function openAiHeaders(config: AiProviderConfig): Record<string, string> {
  if (config.provider === 'ollama') {
    return { 'Content-Type': 'application/json' };
  }
  const apiKey = getAiApiKey(config);
  if (!apiKey.trim()) {
    throw new Error('OpenAI-compatible Provider 需要 API key。');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  };
}

function textMessages(context: AiRequestContext, messages: AiConversationMessage[], maxHistory = 10) {
  return [
    { role: 'system', content: systemPrompt(context) },
    ...messages
      .filter((message) => message.role === 'user' || message.role === 'assistant')
      .slice(-maxHistory)
      .map((message) => ({ role: message.role, content: message.content }))
  ];
}

async function readSse(response: Response, signal: AbortSignal, onChunk: (chunk: string) => void) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Provider 没有返回可读取的流。');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';

  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const event of events) {
      const dataLines = event
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());
      for (const data of dataLines) {
        if (!data || data === '[DONE]') {
          continue;
        }
        try {
          const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
          const chunk = parsed.choices?.[0]?.delta?.content ?? '';
          if (chunk) {
            content += chunk;
            onChunk(chunk);
          }
        } catch {
          // Ignore malformed SSE keepalive chunks.
        }
      }
    }
  }

  return content;
}

const mockEchoProvider: AiProvider = {
  async generate({ messages, context }) {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    await new Promise((resolve) => setTimeout(resolve, 320));
    return {
      content: `我在。刚刚收到你说：“${lastUser?.content ?? '你好'}”。现在我只能使用文本上下文，宠物状态是 ${
        context.pet.currentBehavior
      }，不会读取屏幕或文件。`
    };
  },
  async stream(input, onChunk) {
    const result = await this.generate(input);
    const pieces = result.content.match(/.{1,8}/g) ?? [result.content];
    let content = '';
    for (const piece of pieces) {
      if (input.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      await new Promise((resolve) => setTimeout(resolve, 80));
      content += piece;
      onChunk(piece);
    }
    return { content };
  }
};

const openAiCompatibleProvider: AiProvider = {
  async generate({ config, context, messages, signal }) {
    const response = await fetch(normalizeChatCompletionsUrl(config.baseUrl), {
      method: 'POST',
      signal,
      headers: openAiHeaders(config),
      body: JSON.stringify({
        model: config.model,
        messages: textMessages(context, messages, config.maxHistoryMessages),
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Provider 返回 ${response.status}：${detail.slice(0, 180) || response.statusText}`);
    }

    const parsed = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = parsed.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Provider 没有返回可显示的文本。');
    }
    return { content };
  },
  async stream({ config, context, messages, signal }, onChunk) {
    const response = await fetch(normalizeChatCompletionsUrl(config.baseUrl), {
      method: 'POST',
      signal,
      headers: openAiHeaders(config),
      body: JSON.stringify({
        model: config.model,
        messages: textMessages(context, messages, config.maxHistoryMessages),
        temperature: 0.7,
        stream: true
      })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Provider 返回 ${response.status}：${detail.slice(0, 180) || response.statusText}`);
    }

    const content = await readSse(response, signal, onChunk);
    if (!content.trim()) {
      throw new Error('Provider 没有返回可显示的文本。');
    }
    return { content };
  }
};

export function getAiProvider(config: AiProviderConfig): AiProvider {
  if (!config.enabled || config.provider === 'disabled') {
    return {
      async generate() {
        throw new Error('AI 当前未启用。');
      }
    };
  }

  if (config.provider === 'openaiCompatible' || config.provider === 'ollama') {
    return openAiCompatibleProvider;
  }

  return mockEchoProvider;
}

export function describeProviderError(error: unknown) {
  return sanitizeError(error);
}

export async function validateAiProvider(config: AiProviderConfig): Promise<AiValidationRecord> {
  const createdAt = new Date().toISOString();
  try {
    const provider = getAiProvider(config);
    const result = await provider.generate({
      config,
      context: {
        time: createdAt,
        locale: 'zh-CN',
        platform: process.platform,
        appVersion: '0.1.0',
        pet: {
          themeId: 'validation',
          currentBehavior: 'idleMotion',
          mood: 50,
          energy: 50,
          intimacy: 50
        },
        recentInteractions: [],
        permissions: config.permissions,
        personaPreset: config.personaPreset,
        memory: { enabled: false }
      },
      messages: [{ id: 'validate', role: 'user', content: '请回复 OK', createdAt, status: 'done' }],
      signal: new AbortController().signal
    });
    return {
      id: `val_${Date.now().toString(36)}`,
      provider: config.provider,
      model: config.model,
      kind: 'text',
      ok: true,
      message: result.content.slice(0, 120),
      createdAt
    };
  } catch (error) {
    return {
      id: `val_${Date.now().toString(36)}`,
      provider: config.provider,
      model: config.model,
      kind: 'text',
      ok: false,
      message: describeProviderError(error),
      createdAt
    };
  }
}

export async function askVisionProvider(
  config: AiProviderConfig,
  imageDataUrl: string,
  prompt: string,
  signal?: AbortSignal
): Promise<string> {
  if (config.provider !== 'openaiCompatible') {
    throw new Error('当前 Provider 不支持视觉。');
  }
  if (!config.supportsVision) {
    throw new Error('当前 Provider 未启用视觉能力。');
  }
  const response = await fetch(normalizeChatCompletionsUrl(config.baseUrl), {
    method: 'POST',
    signal,
    headers: openAiHeaders(config),
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } }
          ]
        }
      ],
      temperature: 0.2
    })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Provider 返回 ${response.status}：${detail.slice(0, 180) || response.statusText}`);
  }
  const parsed = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return parsed.choices?.[0]?.message?.content?.trim() || '没有获得可显示的视觉回答。';
}

export function providerSupportsVision(provider: AiProviderKind, supportsVision?: boolean) {
  return provider === 'openaiCompatible' && Boolean(supportsVision);
}
