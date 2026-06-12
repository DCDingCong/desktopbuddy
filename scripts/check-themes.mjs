import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const builtinDir = path.join(repoRoot, 'pets', 'builtin');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function collectMappingValues(mapping) {
  if (!mapping) {
    return [];
  }
  if (typeof mapping === 'string') {
    return [mapping];
  }
  if (Array.isArray(mapping)) {
    return mapping;
  }
  if (typeof mapping === 'object') {
    return Object.values(mapping).flatMap((value) => collectMappingValues(value));
  }
  return [];
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right));
}

function addIssue(issues, severity, code, message, issuePath) {
  issues.push({ severity, code, message, path: issuePath });
}

function isClock(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function resolveMappingValuesForBehavior(theme, behaviorRef) {
  const [behavior, variant] = String(behaviorRef ?? '').split('.');
  const mapping = theme.motions?.[behavior];
  const direct =
    variant && mapping && typeof mapping === 'object' && !Array.isArray(mapping)
      ? collectMappingValues(mapping[variant])
      : collectMappingValues(mapping);
  if (direct.length > 0) {
    return direct;
  }

  const fallbackRef = theme.fallback?.motion?.[behaviorRef] ?? theme.fallback?.motion?.[behavior];
  if (!fallbackRef || fallbackRef === behaviorRef) {
    return [];
  }
  return resolveMappingValuesForBehavior(theme, fallbackRef);
}

function validateReferencedFile(issues, baseDir, relativeFile, issuePath) {
  if (typeof relativeFile !== 'string' || !relativeFile) {
    return;
  }
  if (!fs.existsSync(path.join(baseDir, relativeFile))) {
    addIssue(issues, 'error', 'missing-referenced-file', `missing referenced file: ${relativeFile}`, issuePath);
  }
}

function validateLive2D(theme, issues) {
  const corePath = theme.model?.core ? path.join(repoRoot, theme.model.core) : undefined;
  const modelPath = theme.model?.model3 ? path.join(repoRoot, theme.model.model3) : undefined;

  if (!corePath || !fs.existsSync(corePath)) {
    addIssue(issues, 'error', 'missing-core', 'missing live2dcubismcore.min.js', 'model.core');
  }
  if (!modelPath || !fs.existsSync(modelPath)) {
    addIssue(issues, 'error', 'missing-model', 'missing model3.json', 'model.model3');
    return { motions: [], expressions: [] };
  }

  const model = readJson(modelPath);
  const references = model.FileReferences;
  if (!references || typeof references !== 'object') {
    addIssue(issues, 'error', 'invalid-model3', 'model3.json missing FileReferences', 'model.FileReferences');
    return { motions: [], expressions: [] };
  }

  const modelDir = path.dirname(modelPath);
  validateReferencedFile(issues, modelDir, references.Moc, 'FileReferences.Moc');
  validateReferencedFile(issues, modelDir, references.Physics, 'FileReferences.Physics');
  validateReferencedFile(issues, modelDir, references.Pose, 'FileReferences.Pose');

  if (Array.isArray(references.Textures)) {
    references.Textures.forEach((texture, index) =>
      validateReferencedFile(issues, modelDir, texture, `FileReferences.Textures[${index}]`)
    );
  }

  const motions = references.Motions && typeof references.Motions === 'object' ? references.Motions : {};
  Object.entries(motions).forEach(([group, entries]) => {
    if (!Array.isArray(entries) || entries.length === 0) {
      addIssue(issues, 'warning', 'empty-motion-group', `empty motion group: ${group}`, `FileReferences.Motions.${group}`);
      return;
    }
    entries.forEach((entry, index) =>
      validateReferencedFile(issues, modelDir, entry?.File, `FileReferences.Motions.${group}[${index}].File`)
    );
  });

  const expressions = Array.isArray(references.Expressions) ? references.Expressions : [];
  expressions.forEach((entry, index) =>
    validateReferencedFile(issues, modelDir, entry?.File, `FileReferences.Expressions[${index}].File`)
  );

  return {
    motions: unique(Object.keys(motions)),
    expressions: unique(expressions.map((entry) => entry.Name).filter((name) => typeof name === 'string'))
  };
}

function validateTheme(themePath) {
  const issues = [];
  const theme = readJson(themePath);

  for (const field of ['schemaVersion', 'id', 'displayName', 'version', 'type', 'renderer', 'layout', 'colors', 'capabilities', 'motions', 'interactions', 'fallback']) {
    if (!(field in theme)) {
      addIssue(issues, 'error', 'invalid-manifest', `missing field: ${field}`, field);
    }
  }

  const motionNames = unique(Object.values(theme.motions ?? {}).flatMap((mapping) => collectMappingValues(mapping)));
  const expressionNames = unique(Object.values(theme.expressions ?? {}));
  let availableMotions = motionNames;
  let availableExpressions = expressionNames;

  if (!theme.motions?.idleMotion) {
    addIssue(issues, 'error', 'missing-idle-motion', 'missing motions.idleMotion', 'motions.idleMotion');
  }

  if (!theme.source?.type || !theme.source?.license) {
    addIssue(issues, 'warning', 'missing-source-license', 'theme should expose source.type and source.license for settings/debug UI', 'source');
  }

  if (!Array.isArray(theme.interactions) || theme.interactions.length === 0) {
    addIssue(issues, 'error', 'missing-interactions', 'P1 themes need at least one theme-driven interaction', 'interactions');
  } else {
    theme.interactions.forEach((interaction, index) => {
      const issuePath = `interactions[${index}]`;
      if (!interaction?.id || !interaction?.label || !interaction?.behavior) {
        addIssue(issues, 'error', 'invalid-interaction', 'interaction needs id, label and behavior', issuePath);
        return;
      }
      if (typeof interaction.cooldownMs !== 'number' || interaction.cooldownMs < 0) {
        addIssue(issues, 'warning', 'missing-interaction-cooldown', 'interaction should define cooldownMs to avoid repeated spam', `${issuePath}.cooldownMs`);
      }
      if (resolveMappingValuesForBehavior(theme, interaction.behavior).length === 0) {
        addIssue(issues, 'error', 'missing-interaction-motion', `interaction behavior has no motion/fallback: ${interaction.behavior}`, `${issuePath}.behavior`);
      }
    });
  }

  if (theme.capabilities?.lifeRoutine) {
    const segments = Array.isArray(theme.routine?.segments) ? theme.routine.segments : [];
    const requiredSegments = ['morning', 'focusTime', 'idleLong', 'night'];
    if (theme.routine?.timezoneMode !== 'system') {
      addIssue(issues, 'warning', 'invalid-routine-timezone', 'routine.timezoneMode should be system in P1', 'routine.timezoneMode');
    }
    requiredSegments.forEach((segmentId) => {
      if (!segments.some((segment) => segment.id === segmentId)) {
        addIssue(issues, 'warning', 'missing-routine-segment', `P1 routine is missing segment: ${segmentId}`, 'routine.segments');
      }
    });
  }

  if (theme.routine?.segments) {
    theme.routine.segments.forEach((segment, index) => {
      if (segment.from && !isClock(segment.from)) {
        addIssue(issues, 'error', 'invalid-routine-clock', `invalid routine from time: ${segment.from}`, `routine.segments[${index}].from`);
      }
      if (segment.to && !isClock(segment.to)) {
        addIssue(issues, 'error', 'invalid-routine-clock', `invalid routine to time: ${segment.to}`, `routine.segments[${index}].to`);
      }
      if (segment.cooldownMs !== undefined && (typeof segment.cooldownMs !== 'number' || segment.cooldownMs < 0)) {
        addIssue(issues, 'error', 'invalid-routine-cooldown', 'routine cooldownMs must be a non-negative number', `routine.segments[${index}].cooldownMs`);
      }
      if (segment.afterMs !== undefined && (typeof segment.afterMs !== 'number' || segment.afterMs < 0)) {
        addIssue(issues, 'error', 'invalid-routine-after', 'routine afterMs must be a non-negative number', `routine.segments[${index}].afterMs`);
      }
      if (resolveMappingValuesForBehavior(theme, segment.behavior).length === 0) {
        addIssue(
          issues,
          'error',
          'missing-routine-motion',
          `routine behavior has no motion/fallback: ${segment.behavior}`,
          `routine.segments[${index}].behavior`
        );
      }
    });
  }

  if (theme.renderer === 'live2d') {
    const live2d = validateLive2D(theme, issues);
    availableMotions = live2d.motions;
    availableExpressions = live2d.expressions;

    motionNames.forEach((motion) => {
      if (!availableMotions.includes(motion)) {
        addIssue(issues, 'error', 'unknown-motion', `unknown Live2D motion: ${motion}`, 'motions');
      }
    });

    expressionNames.forEach((expression) => {
      if (!availableExpressions.includes(expression)) {
        addIssue(issues, 'error', 'unknown-expression', `unknown Live2D expression: ${expression}`, 'expressions');
      }
    });
  }

  return {
    id: theme.id ?? path.basename(path.dirname(themePath)),
    renderer: theme.renderer ?? 'unknown',
    issues,
    motionCount: availableMotions.length,
    expressionCount: availableExpressions.length
  };
}

const themeFiles = fs
  .readdirSync(builtinDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(builtinDir, entry.name, 'theme.json'))
  .filter((themePath) => fs.existsSync(themePath));

const results = themeFiles.map(validateTheme);
const failures = results.filter((result) => result.issues.some((issue) => issue.severity === 'error'));

for (const result of results) {
  const status = result.issues.length === 0 ? 'ready' : failures.includes(result) ? 'error' : 'warning';
  console.log(`${status.padEnd(7)} ${result.id.padEnd(18)} ${result.renderer.padEnd(12)} motions=${result.motionCount} expressions=${result.expressionCount}`);
  for (const issue of result.issues) {
    console.log(`  ${issue.severity.padEnd(7)} ${issue.code.padEnd(24)} ${issue.path ? `${issue.path}: ` : ''}${issue.message}`);
  }
}

if (failures.length > 0) {
  console.error(`\nTheme check failed: ${failures.length} theme(s) have errors.`);
  process.exitCode = 1;
} else {
  console.log(`\nTheme check passed: ${results.length} theme(s) ready.`);
}
