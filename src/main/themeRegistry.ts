import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  PetBehaviorIntent,
  PetMotionMappingValue,
  PetResolvedBehavior,
  PetThemeHealthSummary,
  PetThemeManifest,
  PetThemeRuntimeAssets,
  PetThemeSummary,
  PetThemeValidationIssue,
  PetThemeValidationResult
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

function readJsonFile(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function loadThemeFromFile(filePath: string): PetThemeManifest | null {
  try {
    const parsed = readJsonFile(filePath);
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
    interactions: theme.interactions,
    health: summarizeValidation(validateTheme(theme.id))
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

function collectMappingValues(mapping: PetMotionMappingValue | undefined): string[] {
  if (!mapping) {
    return [];
  }

  if (typeof mapping === 'string') {
    return [mapping];
  }

  if (Array.isArray(mapping)) {
    return mapping;
  }

  return Object.values(mapping).flatMap((value) => collectMappingValues(value));
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

function issue(
  issues: PetThemeValidationIssue[],
  severity: PetThemeValidationIssue['severity'],
  code: string,
  message: string,
  issuePath?: string
) {
  issues.push({ severity, code, message, path: issuePath });
}

function fileExists(filePath: string | undefined) {
  return Boolean(filePath && fs.existsSync(filePath));
}

function validateReferencedFile(
  issues: PetThemeValidationIssue[],
  baseDir: string,
  relativeFile: unknown,
  issuePath: string
) {
  if (typeof relativeFile !== 'string' || !relativeFile) {
    return;
  }

  if (!fs.existsSync(path.join(baseDir, relativeFile))) {
    issue(issues, 'error', 'missing-referenced-file', `模型引用文件不存在：${relativeFile}`, issuePath);
  }
}

function readLive2DModel(
  modelPath: string | undefined,
  issues: PetThemeValidationIssue[]
): { motions: string[]; expressions: string[] } {
  if (!modelPath || !fs.existsSync(modelPath)) {
    return { motions: [], expressions: [] };
  }

  try {
    const parsed = readJsonFile(modelPath) as {
      FileReferences?: {
        Moc?: unknown;
        Textures?: unknown;
        Physics?: unknown;
        Pose?: unknown;
        Motions?: Record<string, Array<{ File?: unknown }>>;
        Expressions?: Array<{ Name?: unknown; File?: unknown }>;
      };
    };
    const references = parsed.FileReferences;
    const modelDir = path.dirname(modelPath);

    if (!references || typeof references !== 'object') {
      issue(issues, 'error', 'invalid-model3', 'model3.json 缺少 FileReferences。', 'model.FileReferences');
      return { motions: [], expressions: [] };
    }

    validateReferencedFile(issues, modelDir, references.Moc, 'FileReferences.Moc');
    validateReferencedFile(issues, modelDir, references.Physics, 'FileReferences.Physics');
    validateReferencedFile(issues, modelDir, references.Pose, 'FileReferences.Pose');

    if (Array.isArray(references.Textures)) {
      references.Textures.forEach((texture, index) =>
        validateReferencedFile(issues, modelDir, texture, `FileReferences.Textures[${index}]`)
      );
    }

    const motionGroups = references.Motions && typeof references.Motions === 'object' ? references.Motions : {};
    Object.entries(motionGroups).forEach(([group, motions]) => {
      if (!Array.isArray(motions) || motions.length === 0) {
        issue(issues, 'warning', 'empty-motion-group', `Live2D motion 分组为空：${group}`, `FileReferences.Motions.${group}`);
        return;
      }
      motions.forEach((motionFile, index) => {
        validateReferencedFile(issues, modelDir, motionFile?.File, `FileReferences.Motions.${group}[${index}].File`);
      });
    });

    const expressionEntries = Array.isArray(references.Expressions) ? references.Expressions : [];
    expressionEntries.forEach((expression, index) => {
      validateReferencedFile(issues, modelDir, expression.File, `FileReferences.Expressions[${index}].File`);
    });

    return {
      motions: unique(Object.keys(motionGroups)),
      expressions: unique(
        expressionEntries
          .map((expression) => expression.Name)
          .filter((name): name is string => typeof name === 'string' && Boolean(name))
      )
    };
  } catch (error) {
    issue(
      issues,
      'error',
      'invalid-model3',
      error instanceof Error ? error.message : 'model3.json 无法解析。',
      'model.model3'
    );
    return { motions: [], expressions: [] };
  }
}

function healthStatusFromIssues(theme: PetThemeManifest | undefined, issues: PetThemeValidationIssue[]) {
  if (!theme) {
    return 'invalid-manifest' as const;
  }

  const errorCodes = issues.filter((entry) => entry.severity === 'error').map((entry) => entry.code);
  if (errorCodes.length === 0) {
    return 'ready' as const;
  }

  if (errorCodes.some((code) => code === 'missing-core' || code === 'missing-model' || code === 'missing-referenced-file')) {
    return 'missing-assets' as const;
  }

  if (errorCodes.some((code) => code === 'unknown-motion' || code === 'unknown-expression')) {
    return 'invalid-motion' as const;
  }

  if (errorCodes.some((code) => code === 'invalid-manifest' || code === 'invalid-model3')) {
    return 'invalid-manifest' as const;
  }

  return 'renderer-error' as const;
}

export function summarizeValidation(result: PetThemeValidationResult): PetThemeHealthSummary {
  const errorCount = result.issues.filter((entry) => entry.severity === 'error').length;
  return {
    status: result.status,
    ready: result.ready,
    issueCount: result.issues.length,
    errorCount
  };
}

export function validateTheme(themeId: string | undefined): PetThemeValidationResult {
  const theme = getTheme(themeId);
  const issues: PetThemeValidationIssue[] = [];

  if (!theme) {
    issue(issues, 'error', 'invalid-manifest', '没有可用的内置主题。');
    return {
      themeId: themeId ?? DEFAULT_THEME_ID,
      renderer: 'prototypeSvg',
      status: 'invalid-manifest',
      ready: false,
      issues,
      availableMotions: [],
      availableExpressions: [],
      checkedAt: new Date().toISOString()
    };
  }

  const motionNames = unique(Object.values(theme.motions).flatMap((mapping) => collectMappingValues(mapping)));
  const expressionNames = unique(Object.values(theme.expressions ?? {}));
  let availableMotions = motionNames;
  let availableExpressions = expressionNames;
  const assets = getThemeRuntimeAssets(theme.id);

  if (!theme.motions.idleMotion) {
    issue(issues, 'error', 'missing-idle-motion', '主题缺少 idleMotion 动作映射。', 'motions.idleMotion');
  }
  if (theme.capabilities.touchReaction && !theme.motions.touchReaction) {
    issue(issues, 'warning', 'missing-touch-motion', '主题声明支持触碰反馈，但没有 touchReaction 映射。', 'motions.touchReaction');
  }
  if (theme.capabilities.lifeRoutine && !theme.motions.lifeRoutine) {
    issue(issues, 'warning', 'missing-life-routine', '主题声明支持生活作息，但没有 lifeRoutine 映射。', 'motions.lifeRoutine');
  }

  if (theme.renderer === 'live2d') {
    const corePath = resolveAssetPath(theme.model?.core);
    const modelPath = resolveAssetPath(theme.model?.model3);

    if (!fileExists(corePath)) {
      issue(issues, 'error', 'missing-core', '缺少 live2dcubismcore.min.js。', 'model.core');
    }
    if (!fileExists(modelPath)) {
      issue(issues, 'error', 'missing-model', '缺少 Live2D model3.json。', 'model.model3');
    }

    const live2dModel = readLive2DModel(modelPath, issues);
    availableMotions = live2dModel.motions;
    availableExpressions = live2dModel.expressions;

    motionNames.forEach((motion) => {
      if (!live2dModel.motions.includes(motion)) {
        issue(issues, 'error', 'unknown-motion', `theme.json 映射了模型中不存在的 motion：${motion}`, 'motions');
      }
    });

    expressionNames.forEach((expression) => {
      if (!live2dModel.expressions.includes(expression)) {
        issue(issues, 'error', 'unknown-expression', `theme.json 映射了模型中不存在的 expression：${expression}`, 'expressions');
      }
    });
  }

  const status = healthStatusFromIssues(theme, issues);

  return {
    themeId: theme.id,
    renderer: theme.renderer,
    status,
    ready: !issues.some((entry) => entry.severity === 'error'),
    issues,
    assets,
    availableMotions,
    availableExpressions,
    checkedAt: new Date().toISOString()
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
