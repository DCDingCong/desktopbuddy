import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  PetBehaviorIntent,
  PetMotionMappingValue,
  PetResolvedBehavior,
  PetThemeManifest,
  PetThemeRuntimeAssets,
  PetThemeSummary
} from '../shared/types';
import { assetUrlFromPath } from './assetProtocol';

export const DEFAULT_THEME_ID = 'silver-tabby-cat';

const legacyThemeToPet: Record<string, string> = {
  sakura: 'silver-tabby-cat',
  mint: 'cream-cat',
  midnight: 'smoke-cat',
  sunny: 'orange-white-cat'
};

let cachedThemes: PetThemeManifest[] | null = null;

function builtinThemesPath() {
  return path.join(app.getAppPath(), 'pets', 'builtin');
}

function live2DSpikeAssetDir() {
  return path.join(app.getAppPath(), 'assets', 'live2d-spike');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isThemeManifest(value: unknown): value is PetThemeManifest {
  if (!isObject(value)) {
    return false;
  }

  return (
    value.schemaVersion === 1 &&
    typeof value.id === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.version === 'string' &&
    typeof value.type === 'string' &&
    typeof value.renderer === 'string' &&
    isObject(value.layout) &&
    isObject(value.colors) &&
    isObject(value.capabilities) &&
    isObject(value.motions) &&
    Array.isArray(value.interactions) &&
    isObject(value.fallback)
  );
}

function loadThemeFromFile(filePath: string): PetThemeManifest | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    return isThemeManifest(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function sortThemes(themes: PetThemeManifest[]) {
  const order = [DEFAULT_THEME_ID, 'cream-cat', 'smoke-cat', 'orange-white-cat'];
  return themes.sort((left, right) => {
    const leftIndex = order.indexOf(left.id);
    const rightIndex = order.indexOf(right.id);
    if (leftIndex === -1 && rightIndex === -1) {
      return left.displayName.localeCompare(right.displayName, 'zh-CN');
    }
    if (leftIndex === -1) {
      return 1;
    }
    if (rightIndex === -1) {
      return -1;
    }
    return leftIndex - rightIndex;
  });
}

export function loadThemes() {
  if (cachedThemes) {
    return cachedThemes;
  }

  try {
    const themes = fs
      .readdirSync(builtinThemesPath(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => loadThemeFromFile(path.join(builtinThemesPath(), entry.name, 'theme.json')))
      .filter((theme): theme is PetThemeManifest => Boolean(theme));

    cachedThemes = sortThemes(themes);
    return cachedThemes;
  } catch {
    cachedThemes = [];
    return cachedThemes;
  }
}

export function listThemes(): PetThemeSummary[] {
  return loadThemes().map((theme) => ({
    id: theme.id,
    displayName: theme.displayName,
    type: theme.type,
    renderer: theme.renderer,
    description: theme.description,
    model: theme.model,
    colors: theme.colors,
    capabilities: theme.capabilities,
    interactions: theme.interactions
  }));
}

function resolveAssetPath(relativePath: string | undefined) {
  if (!relativePath) {
    return undefined;
  }

  return path.join(app.getAppPath(), relativePath);
}

export function getThemeRuntimeAssets(themeId: string | undefined): PetThemeRuntimeAssets {
  const theme = getTheme(themeId);
  const fallbackDir = live2DSpikeAssetDir();
  const modelPath = resolveAssetPath(theme?.model?.model3);
  const corePath = resolveAssetPath(theme?.model?.core) ?? path.join(fallbackDir, 'live2dcubismcore.min.js');

  return {
    themeId: theme?.id ?? DEFAULT_THEME_ID,
    renderer: theme?.renderer ?? 'prototypeSvg',
    assetDir: modelPath ? path.dirname(modelPath) : fallbackDir,
    coreUrl: corePath ? assetUrlFromPath(corePath) : undefined,
    modelUrl: modelPath ? assetUrlFromPath(modelPath) : undefined,
    coreExists: Boolean(corePath && fs.existsSync(corePath)),
    modelExists: Boolean(modelPath && fs.existsSync(modelPath))
  };
}

export function normalizeThemeId(themeId: string | undefined) {
  const requestedTheme = themeId ? legacyThemeToPet[themeId] ?? themeId : undefined;
  const themes = loadThemes();

  if (requestedTheme && themes.some((theme) => theme.id === requestedTheme)) {
    return requestedTheme;
  }

  if (themes.some((theme) => theme.id === DEFAULT_THEME_ID)) {
    return DEFAULT_THEME_ID;
  }

  return themes[0]?.id ?? DEFAULT_THEME_ID;
}

export function getTheme(themeId: string | undefined) {
  const normalized = normalizeThemeId(themeId);
  return loadThemes().find((theme) => theme.id === normalized) ?? loadThemes()[0];
}

function resolveMappingValue(mapping: PetMotionMappingValue | undefined, variant?: string): string | undefined {
  if (!mapping) {
    return undefined;
  }

  if (typeof mapping === 'string') {
    return mapping;
  }

  if (Array.isArray(mapping)) {
    return mapping[0];
  }

  const byVariant = variant ? mapping[variant] : undefined;
  const fallback = mapping.default;
  const selected = byVariant ?? fallback;

  if (Array.isArray(selected)) {
    return selected[0];
  }

  return selected;
}

function resolveFallbackMotion(theme: PetThemeManifest | undefined, intent: PetBehaviorIntent) {
  if (!theme) {
    return undefined;
  }

  const directKey = intent.variant ? `${intent.behavior}.${intent.variant}` : intent.behavior;
  const fallbackKey = theme.fallback.motion[directKey] ?? theme.fallback.motion[intent.behavior];
  if (!fallbackKey) {
    return undefined;
  }

  const [behavior, variant] = fallbackKey.split('.');
  return resolveMappingValue(theme.motions[behavior], variant);
}

export function resolveBehavior(themeId: string | undefined, intent: PetBehaviorIntent): PetResolvedBehavior {
  const theme = getTheme(themeId);
  const motion = resolveMappingValue(theme?.motions[intent.behavior], intent.variant);
  const fallbackMotion = motion ? undefined : resolveFallbackMotion(theme, intent);

  return {
    themeId: theme?.id ?? DEFAULT_THEME_ID,
    renderer: theme?.renderer ?? 'prototypeSvg',
    motion: motion ?? fallbackMotion,
    fallbackMotion,
    missingMotion: !motion,
    expression: intent.mood && theme?.expressions ? theme.expressions[intent.mood] : undefined
  };
}
