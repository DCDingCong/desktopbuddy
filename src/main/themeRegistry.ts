import { app } from 'electron';
import extractZip from 'extract-zip';
import fs from 'node:fs';
import path from 'node:path';
import type {
  PetBehaviorIntent,
  PetMotionMappingValue,
  PetResolvedBehavior,
  PetThemeImportResult,
  PetThemeHealthSummary,
  PetThemeManifest,
  PetThemeRuntimeAssets,
  PetThemeSummary,
  PetThemeValidationIssue,
  PetThemeValidationResult
} from '../shared/types';
import { assetUrlFromPath } from './assetProtocol';

export const DEFAULT_THEME_ID = 'hiyori-live2d';

const legacyThemeToPet: Record<string, string> = {
  sakura: DEFAULT_THEME_ID,
  mint: 'wanko-live2d',
  midnight: 'mark-live2d',
  sunny: 'rice-live2d',
  'silver-tabby-cat': DEFAULT_THEME_ID,
  'cream-cat': 'wanko-live2d',
  'smoke-cat': 'mark-live2d',
  'orange-white-cat': 'rice-live2d'
};

let cachedThemes: PetThemeManifest[] | null = null;
const themeMeta = new Map<
  string,
  {
    origin: 'builtin' | 'user';
    enabled: boolean;
    importedAt?: string;
    themeDir: string;
    manifestPath: string;
  }
>();

interface UserThemeMeta {
  enabled: boolean;
  importedAt: string;
}

function builtinThemesPath() {
  return path.join(app.getAppPath(), 'pets', 'builtin');
}

export function userThemesPath() {
  return path.join(app.getPath('userData'), 'themes');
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

function userThemeMetaPath(themeDir: string) {
  return path.join(themeDir, '.desktopbuddy-theme.json');
}

function readUserThemeMeta(themeDir: string): UserThemeMeta {
  try {
    const parsed = JSON.parse(fs.readFileSync(userThemeMetaPath(themeDir), 'utf8')) as Partial<UserThemeMeta>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : false,
      importedAt: typeof parsed.importedAt === 'string' ? parsed.importedAt : new Date().toISOString()
    };
  } catch {
    return { enabled: false, importedAt: new Date().toISOString() };
  }
}

function writeUserThemeMeta(themeDir: string, meta: UserThemeMeta) {
  fs.mkdirSync(themeDir, { recursive: true });
  fs.writeFileSync(userThemeMetaPath(themeDir), JSON.stringify(meta, null, 2), 'utf8');
}

function loadThemeFromFile(
  filePath: string,
  meta: { origin: 'builtin' | 'user'; enabled: boolean; importedAt?: string } = { origin: 'builtin', enabled: true }
): PetThemeManifest | null {
  try {
    const parsed = readJsonFile(filePath);
    if (!isThemeManifest(parsed)) {
      return null;
    }
    themeMeta.set(parsed.id, {
      ...meta,
      themeDir: path.dirname(filePath),
      manifestPath: filePath
    });
    return parsed;
  } catch {
    return null;
  }
}

function sortThemes(themes: PetThemeManifest[]) {
  const order = [DEFAULT_THEME_ID, 'wanko-live2d', 'rice-live2d', 'mark-live2d', 'haru-live2d'];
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

  themeMeta.clear();

  try {
    const builtinThemes = fs
      .readdirSync(builtinThemesPath(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => loadThemeFromFile(path.join(builtinThemesPath(), entry.name, 'theme.json'), { origin: 'builtin', enabled: true }))
      .filter((theme): theme is PetThemeManifest => Boolean(theme));

    const builtinIds = new Set(builtinThemes.map((theme) => theme.id));
    const userThemes = fs.existsSync(userThemesPath())
      ? fs
          .readdirSync(userThemesPath(), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => {
            const themeDir = path.join(userThemesPath(), entry.name);
            const meta = readUserThemeMeta(themeDir);
            return loadThemeFromFile(path.join(themeDir, 'theme.json'), {
              origin: 'user',
              enabled: meta.enabled,
              importedAt: meta.importedAt
            });
          })
          .filter((theme): theme is PetThemeManifest => theme !== null && !builtinIds.has(theme.id))
      : [];

    cachedThemes = sortThemes([...builtinThemes, ...userThemes]);
    return cachedThemes;
  } catch {
    cachedThemes = [];
    return cachedThemes;
  }
}

export function reloadThemes() {
  cachedThemes = null;
  return listThemes();
}

export function listThemes(): PetThemeSummary[] {
  return loadThemes().map((theme) => ({
    origin: themeMeta.get(theme.id)?.origin ?? 'builtin',
    enabled: themeMeta.get(theme.id)?.enabled ?? true,
    importedAt: themeMeta.get(theme.id)?.importedAt,
    themeDir: themeMeta.get(theme.id)?.themeDir,
    id: theme.id,
    displayName: theme.displayName,
    type: theme.type,
    renderer: theme.renderer,
    description: theme.description,
    source: theme.source,
    model: theme.model,
    colors: theme.colors,
    capabilities: theme.capabilities,
    interactions: theme.interactions,
    routine: theme.routine,
    health: summarizeValidation(validateTheme(theme.id))
  }));
}

function resolveAssetPath(relativePath: string | undefined) {
  if (!relativePath) {
    return undefined;
  }

  if (path.isAbsolute(relativePath)) {
    return relativePath;
  }

  const byTheme = Array.from(themeMeta.values()).find((meta) => {
    const candidate = path.join(meta.themeDir, relativePath);
    return fs.existsSync(candidate);
  });
  if (byTheme) {
    return path.join(byTheme.themeDir, relativePath);
  }

  return path.join(app.getAppPath(), relativePath);
}

function resolveAssetPathForTheme(theme: PetThemeManifest | undefined, relativePath: string | undefined) {
  if (!relativePath) {
    return undefined;
  }
  if (path.isAbsolute(relativePath)) {
    return relativePath;
  }
  const meta = theme ? themeMeta.get(theme.id) : undefined;
  if (meta?.origin === 'user') {
    return path.join(meta.themeDir, relativePath);
  }
  return path.join(app.getAppPath(), relativePath);
}

export function getThemeRuntimeAssets(themeId: string | undefined): PetThemeRuntimeAssets {
  const theme = themeId ? loadThemes().find((entry) => entry.id === themeId) ?? getTheme(themeId) : getTheme(themeId);
  const fallbackDir = live2DSpikeAssetDir();
  const modelPath = resolveAssetPathForTheme(theme, theme?.model?.model3);
  const corePath = resolveAssetPathForTheme(theme, theme?.model?.core) ?? path.join(fallbackDir, 'live2dcubismcore.min.js');

  let staticImageUrl: string | undefined;
  let staticImages: Record<string, string> | undefined;
  if (theme?.renderer === 'staticImage') {
    const defaultImg = resolveAssetPathForTheme(theme, theme?.model?.defaultImage);
    if (defaultImg) {
      staticImageUrl = assetUrlFromPath(defaultImg);
    }
    if (theme?.model?.staticImages) {
      staticImages = {};
      for (const [key, relPath] of Object.entries(theme.model.staticImages)) {
        const absPath = resolveAssetPathForTheme(theme, relPath);
        if (absPath) {
          staticImages[key] = assetUrlFromPath(absPath);
        }
      }
    }
  }

  return {
    themeId: theme?.id ?? DEFAULT_THEME_ID,
    renderer: theme?.renderer ?? 'live2d',
    assetDir: modelPath ? path.dirname(modelPath) : fallbackDir,
    coreUrl: corePath ? assetUrlFromPath(corePath) : undefined,
    modelUrl: modelPath ? assetUrlFromPath(modelPath) : undefined,
    coreExists: Boolean(corePath && fs.existsSync(corePath)),
    modelExists: Boolean(modelPath && fs.existsSync(modelPath)),
    staticImageUrl,
    staticImages,
    layout: theme?.layout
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

function isClock(value: unknown) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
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

function resolveBehaviorRefMotion(theme: PetThemeManifest, behaviorRef: string | undefined, visited = new Set<string>()): string | undefined {
  if (!behaviorRef || visited.has(behaviorRef)) {
    return undefined;
  }

  visited.add(behaviorRef);
  const [behavior, variant] = behaviorRef.split('.');
  const motion = resolveMappingValue(theme.motions[behavior], variant);
  if (motion) {
    return motion;
  }

  const fallbackRef = theme.fallback.motion[behaviorRef] ?? theme.fallback.motion[behavior];
  return resolveBehaviorRefMotion(theme, fallbackRef, visited);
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
  const requestedTheme = themeId ? legacyThemeToPet[themeId] ?? themeId : undefined;
  const theme = requestedTheme ? loadThemes().find((entry) => entry.id === requestedTheme) : getTheme(themeId);
  const issues: PetThemeValidationIssue[] = [];

  if (!theme) {
    issue(issues, 'error', 'invalid-manifest', '没有可用的内置主题。');
    return {
      themeId: themeId ?? DEFAULT_THEME_ID,
      renderer: 'live2d',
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
  if (!theme.source?.type || !theme.source?.license) {
    issue(issues, 'warning', 'missing-source-license', '主题应声明 source.type 和 source.license，便于设置页展示来源与许可。', 'source');
  }
  if (theme.capabilities.touchReaction && !theme.motions.touchReaction) {
    issue(issues, 'warning', 'missing-touch-motion', '主题声明支持触碰反馈，但没有 touchReaction 映射。', 'motions.touchReaction');
  }
  if (theme.capabilities.lifeRoutine && !theme.motions.lifeRoutine) {
    issue(issues, 'warning', 'missing-life-routine', '主题声明支持生活作息，但没有 lifeRoutine 映射。', 'motions.lifeRoutine');
  }
  if (!Array.isArray(theme.interactions) || theme.interactions.length === 0) {
    issue(issues, 'error', 'missing-interactions', 'P1 主题需要至少一个主题驱动互动入口。', 'interactions');
  } else {
    theme.interactions.forEach((interaction, index) => {
      const issuePath = `interactions[${index}]`;
      if (!interaction.id || !interaction.label || !interaction.behavior) {
        issue(issues, 'error', 'invalid-interaction', '互动入口需要 id、label 和 behavior。', issuePath);
        return;
      }
      if (typeof interaction.cooldownMs !== 'number' || interaction.cooldownMs < 0) {
        issue(issues, 'warning', 'missing-interaction-cooldown', '互动入口应声明 cooldownMs，避免连续刷动作。', `${issuePath}.cooldownMs`);
      }
      if (!resolveBehaviorRefMotion(theme, interaction.behavior)) {
        issue(
          issues,
          'error',
          'missing-interaction-motion',
          `互动行为没有可解析的动作映射：${interaction.behavior}`,
          `${issuePath}.behavior`
        );
      }
    });
  }
  if (theme.capabilities.lifeRoutine) {
    const segments = theme.routine?.segments ?? [];
    const requiredSegments = ['morning', 'focusTime', 'idleLong', 'night'];
    if (theme.routine?.timezoneMode !== 'system') {
      issue(issues, 'warning', 'invalid-routine-timezone', 'P1 作息应使用 system 时区模式。', 'routine.timezoneMode');
    }
    requiredSegments.forEach((segmentId) => {
      if (!segments.some((segment) => segment.id === segmentId)) {
        issue(issues, 'warning', 'missing-routine-segment', `P1 作息缺少片段：${segmentId}`, 'routine.segments');
      }
    });
  }
  theme.routine?.segments.forEach((segment, index) => {
    if (segment.from && !isClock(segment.from)) {
      issue(issues, 'error', 'invalid-routine-clock', `作息开始时间格式无效：${segment.from}`, `routine.segments[${index}].from`);
    }
    if (segment.to && !isClock(segment.to)) {
      issue(issues, 'error', 'invalid-routine-clock', `作息结束时间格式无效：${segment.to}`, `routine.segments[${index}].to`);
    }
    if (segment.cooldownMs !== undefined && (typeof segment.cooldownMs !== 'number' || segment.cooldownMs < 0)) {
      issue(issues, 'error', 'invalid-routine-cooldown', '作息 cooldownMs 必须是非负数字。', `routine.segments[${index}].cooldownMs`);
    }
    if (segment.afterMs !== undefined && (typeof segment.afterMs !== 'number' || segment.afterMs < 0)) {
      issue(issues, 'error', 'invalid-routine-after', '作息 afterMs 必须是非负数字。', `routine.segments[${index}].afterMs`);
    }
    if (!resolveBehaviorRefMotion(theme, segment.behavior)) {
      issue(
        issues,
        'error',
        'missing-routine-motion',
        `作息片段没有可解析的动作映射：${segment.behavior}`,
        `routine.segments[${index}].behavior`
      );
    }
  });

  if (theme.renderer === 'live2d') {
    const corePath = resolveAssetPathForTheme(theme, theme.model?.core);
    const modelPath = resolveAssetPathForTheme(theme, theme.model?.model3);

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

  if (theme.renderer === 'staticImage') {
    const defaultImg = resolveAssetPathForTheme(theme, theme.model?.defaultImage);
    if (!fileExists(defaultImg)) {
      issue(issues, 'error', 'missing-default-image', '缺少 staticImage 默认图片。', 'model.defaultImage');
    }
    if (theme.model?.staticImages) {
      for (const [key, relPath] of Object.entries(theme.model.staticImages)) {
        const absPath = resolveAssetPathForTheme(theme, relPath);
        if (!fileExists(absPath)) {
          issue(issues, 'warning', 'missing-static-image', `静态图片 "${key}" 文件不存在：${relPath}`, `model.staticImages.${key}`);
        }
      }
    }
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

  if (
    requestedTheme &&
    themes.some((theme) => theme.id === requestedTheme && (themeMeta.get(theme.id)?.enabled ?? true))
  ) {
    return requestedTheme;
  }

  if (themes.some((theme) => theme.id === DEFAULT_THEME_ID)) {
    return DEFAULT_THEME_ID;
  }

  return themes[0]?.id ?? DEFAULT_THEME_ID;
}

export function getTheme(themeId: string | undefined) {
  const normalized = normalizeThemeId(themeId);
  return (
    loadThemes().find((theme) => theme.id === normalized && (themeMeta.get(theme.id)?.enabled ?? true)) ??
    loadThemes().find((theme) => themeMeta.get(theme.id)?.origin === 'builtin') ??
    loadThemes()[0]
  );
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
    renderer: theme?.renderer ?? 'live2d',
    motion: motion ?? fallbackMotion,
    fallbackMotion,
    missingMotion: !motion,
    expression: intent.mood && theme?.expressions ? theme.expressions[intent.mood] : undefined
  };
}

const allowedThemeExtensions = new Set([
  '.json',
  '.moc3',
  '.model3.json',
  '.motion3.json',
  '.exp3.json',
  '.physics3.json',
  '.pose3.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.md'
]);

function emptyValidation(themeId: string, message: string, code = 'import-failed'): PetThemeValidationResult {
  return {
    themeId,
    renderer: 'live2d',
    status: 'invalid-manifest',
    ready: false,
    issues: [{ severity: 'error', code, message }],
    availableMotions: [],
    availableExpressions: [],
    checkedAt: new Date().toISOString()
  };
}

function isAllowedThemeFile(filePath: string) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('live2dcubismcore.min.js')) {
    return true;
  }
  return Array.from(allowedThemeExtensions).some((extension) => lower.endsWith(extension));
}

function scanExtractedTheme(rootDir: string) {
  const issues: PetThemeValidationIssue[] = [];
  let totalSize = 0;
  const visit = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relative = path.relative(rootDir, fullPath);
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        issues.push({ severity: 'error', code: 'unsafe-path', message: `不安全路径：${relative}` });
        continue;
      }
      if (entry.name.startsWith('.') && entry.name !== '.desktopbuddy-theme.json') {
        issues.push({ severity: 'error', code: 'hidden-file', message: `不允许隐藏文件：${relative}` });
      }
      if (entry.isSymbolicLink()) {
        issues.push({ severity: 'error', code: 'symlink', message: `不允许符号链接：${relative}` });
        continue;
      }
      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }
      const stat = fs.statSync(fullPath);
      totalSize += stat.size;
      if (stat.size > 30 * 1024 * 1024) {
        issues.push({ severity: 'error', code: 'file-too-large', message: `单文件超过 30MB：${relative}` });
      }
      if (!isAllowedThemeFile(relative)) {
        issues.push({ severity: 'error', code: 'unsupported-file', message: `不支持的主题文件类型：${relative}` });
      }
      if (fullPath.toLowerCase().endsWith('.json') && /\bhttps?:\/\//i.test(fs.readFileSync(fullPath, 'utf8').slice(0, 4096))) {
        issues.push({ severity: 'error', code: 'remote-resource', message: `不允许远程资源引用：${relative}` });
      }
    }
  };

  visit(rootDir);
  if (totalSize > 80 * 1024 * 1024) {
    issues.push({ severity: 'error', code: 'package-too-large', message: '主题包解压后超过 80MB。' });
  }
  return issues;
}

function findThemeRoot(extractedDir: string) {
  const rootTheme = path.join(extractedDir, 'theme.json');
  if (fs.existsSync(rootTheme)) {
    return extractedDir;
  }
  const directories = fs.readdirSync(extractedDir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  if (directories.length === 1) {
    const candidate = path.join(extractedDir, directories[0].name);
    if (fs.existsSync(path.join(candidate, 'theme.json'))) {
      return candidate;
    }
  }
  return undefined;
}

function copyThemeDirectory(sourceDir: string, targetDir: string) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetDir), { recursive: true });
  fs.cpSync(sourceDir, targetDir, { recursive: true });
}

export async function importThemeZip(zipPath: string): Promise<PetThemeImportResult> {
  const tempDir = path.join(app.getPath('temp'), `desktopbuddy-theme-${Date.now()}`);
  try {
    fs.mkdirSync(tempDir, { recursive: true });
    await extractZip(zipPath, { dir: tempDir });
    const rootDir = findThemeRoot(tempDir);
    if (!rootDir) {
      const validation = emptyValidation('unknown', '主题包根目录或唯一顶层目录中没有 theme.json。', 'missing-theme-json');
      return { ok: false, validation, issues: validation.issues };
    }

    const importIssues = scanExtractedTheme(rootDir);
    const manifest = loadThemeFromFile(path.join(rootDir, 'theme.json'), { origin: 'user', enabled: false, importedAt: new Date().toISOString() });
    if (!manifest) {
      const validation = emptyValidation('unknown', 'theme.json 不是合法 Desktop Buddy 主题 manifest。', 'invalid-manifest');
      return { ok: false, validation, issues: [...importIssues, ...validation.issues] };
    }
    const builtinIds = new Set(
      fs
        .readdirSync(builtinThemesPath(), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => loadThemeFromFile(path.join(builtinThemesPath(), entry.name, 'theme.json'), { origin: 'builtin', enabled: true })?.id)
        .filter(Boolean)
    );
    if (builtinIds.has(manifest.id)) {
      importIssues.push({ severity: 'error', code: 'builtin-id-conflict', message: `用户主题不能覆盖内置主题：${manifest.id}` });
    }

    const targetDir = path.join(userThemesPath(), manifest.id);
    copyThemeDirectory(rootDir, targetDir);
    writeUserThemeMeta(targetDir, { enabled: false, importedAt: new Date().toISOString() });
    cachedThemes = null;
    const validation = validateTheme(manifest.id);
    const issues = [...importIssues, ...validation.issues];
    const ok = !issues.some((entry) => entry.severity === 'error');
    if (ok) {
      writeUserThemeMeta(targetDir, { enabled: true, importedAt: new Date().toISOString() });
      cachedThemes = null;
    }
    const summary = listThemes().find((theme) => theme.id === manifest.id);
    return { ok, themeId: manifest.id, summary, validation: { ...validation, issues }, importPath: targetDir, issues };
  } catch (error) {
    const validation = emptyValidation('unknown', error instanceof Error ? error.message : '主题包导入失败。');
    return { ok: false, validation, issues: validation.issues };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function setUserThemeEnabled(themeId: string, enabled: boolean): PetThemeSummary | undefined {
  loadThemes();
  const meta = themeMeta.get(themeId);
  if (!meta || meta.origin !== 'user') {
    return undefined;
  }
  writeUserThemeMeta(meta.themeDir, { enabled, importedAt: meta.importedAt ?? new Date().toISOString() });
  cachedThemes = null;
  return listThemes().find((theme) => theme.id === themeId);
}

export function deleteUserTheme(themeId: string) {
  loadThemes();
  const meta = themeMeta.get(themeId);
  if (!meta || meta.origin !== 'user') {
    return false;
  }
  fs.rmSync(meta.themeDir, { recursive: true, force: true });
  cachedThemes = null;
  return true;
}
