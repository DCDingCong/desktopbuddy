import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiCredentialState, AiPermissionState, AiProviderConfig, SafeAiProviderConfig } from '../shared/types';

const defaultPermissions: AiPermissionState = {
  screen: 'off',
  files: 'off',
  clipboard: 'off',
  tools: 'off'
};

export const defaultAiConfig: AiProviderConfig = {
  enabled: false,
  provider: 'mockEcho',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
  encryptedApiKey: '',
  credentialState: 'none',
  supportsVision: false,
  lastValidatedAt: undefined,
  memoryEnabled: false,
  personaPreset: 'gentle',
  maxHistoryMessages: 10,
  permissions: defaultPermissions
};

function configFile() {
  return path.join(app.getPath('userData'), 'desktop-buddy-ai-config.json');
}

function normalizePermissions(value: Partial<AiPermissionState> | undefined): AiPermissionState {
  return {
    screen: value?.screen === 'selectedRegionOnce' ? 'selectedRegionOnce' : 'off',
    files: value?.files === 'selectedFileOnce' ? 'selectedFileOnce' : 'off',
    clipboard: 'off',
    tools: value?.tools === 'confirmEach' ? 'confirmEach' : 'off'
  };
}

export function normalizeAiConfig(value: Partial<AiProviderConfig> | undefined): AiProviderConfig {
  const provider =
    value?.provider === 'openaiCompatible' || value?.provider === 'mockEcho' || value?.provider === 'disabled' || value?.provider === 'ollama'
      ? value.provider
      : defaultAiConfig.provider;

  const encryptedApiKey = typeof value?.encryptedApiKey === 'string' ? value.encryptedApiKey : '';
  const legacyApiKey = typeof value?.apiKey === 'string' ? value.apiKey : '';
  const credentialState: AiCredentialState =
    value?.credentialState === 'encrypted' ||
    value?.credentialState === 'unsupported' ||
    value?.credentialState === 'legacyPlaintext' ||
    value?.credentialState === 'none'
      ? value.credentialState
      : encryptedApiKey
        ? 'encrypted'
        : legacyApiKey
          ? 'legacyPlaintext'
          : 'none';

  const ollamaBaseUrl = 'http://localhost:11434/v1';
  const ollamaModel = 'llama3';

  return {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : defaultAiConfig.enabled,
    provider,
    baseUrl: typeof value?.baseUrl === 'string' && value.baseUrl.trim()
      ? value.baseUrl.trim()
      : provider === 'ollama' ? ollamaBaseUrl : defaultAiConfig.baseUrl,
    model: typeof value?.model === 'string' && value.model.trim()
      ? value.model.trim()
      : provider === 'ollama' ? ollamaModel : defaultAiConfig.model,
    apiKey: legacyApiKey,
    encryptedApiKey,
    credentialState,
    supportsVision: typeof value?.supportsVision === 'boolean' ? value.supportsVision : defaultAiConfig.supportsVision,
    lastValidatedAt: typeof value?.lastValidatedAt === 'string' ? value.lastValidatedAt : undefined,
    memoryEnabled: typeof value?.memoryEnabled === 'boolean' ? value.memoryEnabled : defaultAiConfig.memoryEnabled,
    personaPreset:
      value?.personaPreset === 'witty' ||
      value?.personaPreset === 'quiet' ||
      value?.personaPreset === 'efficient' ||
      value?.personaPreset === 'gentle'
        ? value.personaPreset
        : defaultAiConfig.personaPreset,
    maxHistoryMessages:
      typeof value?.maxHistoryMessages === 'number'
        ? Math.max(4, Math.min(50, Math.round(value.maxHistoryMessages)))
        : defaultAiConfig.maxHistoryMessages,
    permissions: normalizePermissions(value?.permissions)
  };
}

export function getAiApiKey(config: AiProviderConfig) {
  if (config.encryptedApiKey && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(config.encryptedApiKey, 'base64'));
    } catch {
      return '';
    }
  }

  return config.apiKey ?? '';
}

export function setAiApiKey(config: AiProviderConfig, apiKey: string): AiProviderConfig {
  if (!apiKey.trim()) {
    return {
      ...config,
      apiKey: '',
      encryptedApiKey: '',
      credentialState: 'none'
    };
  }

  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('当前系统不支持安全凭据加密，已拒绝保存 API key。');
  }

  return {
    ...config,
    apiKey: '',
    encryptedApiKey: safeStorage.encryptString(apiKey).toString('base64'),
    credentialState: 'encrypted'
  };
}

export function toSafeAiConfig(config: AiProviderConfig): SafeAiProviderConfig {
  const { apiKey: _apiKey, encryptedApiKey: _encryptedApiKey, ...safeConfig } = config;
  return {
    ...safeConfig,
    hasApiKey: Boolean(getAiApiKey(config).trim())
  };
}

export function loadAiConfig(): AiProviderConfig {
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile(), 'utf8')) as Partial<AiProviderConfig>;
    const config = normalizeAiConfig(parsed);
    if (config.apiKey && !config.encryptedApiKey) {
      try {
        const migrated = setAiApiKey(config, config.apiKey);
        saveAiConfig(migrated);
        return migrated;
      } catch {
        return {
          ...config,
          apiKey: '',
          encryptedApiKey: '',
          credentialState: 'legacyPlaintext'
        };
      }
    }
    return config;
  } catch {
    return normalizeAiConfig(undefined);
  }
}

export function saveAiConfig(config: AiProviderConfig) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  const { apiKey: _apiKey, ...stored } = config;
  fs.writeFileSync(configFile(), JSON.stringify({ ...stored, apiKey: '' }, null, 2), 'utf8');
}
