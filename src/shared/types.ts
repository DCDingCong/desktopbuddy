export type PetBehavior =
  | 'idleMotion'
  | 'attention'
  | 'touchReaction'
  | 'dragReaction'
  | 'dropReaction'
  | 'lifeRoutine'
  | 'optionalCare'
  | 'aiThinking'
  | 'aiSpeaking'
  | 'aiNeedConfirm'
  | 'aiSuccess'
  | 'aiError'
  | 'pluginNotify';

export type PetVisualState = 'idle' | 'happy' | 'sleepy' | 'dragging' | 'sleeping';

export interface PetBehaviorIntent {
  behavior: PetBehavior;
  variant?: string;
  mood?: string;
  intensity?: 'low' | 'normal' | 'high';
  ttlMs?: number;
  message?: string;
}

export interface PetResolvedBehavior {
  themeId: string;
  renderer: PetThemeRenderer;
  motion?: string;
  expression?: string;
  fallbackMotion?: string;
  missingMotion: boolean;
}

export interface PetStats {
  mood: number;
  energy: number;
  hunger: number;
  intimacy: number;
  behavior: PetBehaviorIntent;
  resolvedBehavior: PetResolvedBehavior;
  visualState: PetVisualState;
  message: string;
}

export type PetAction = 'pet' | 'feed' | 'play' | 'sleep-toggle' | 'wake' | 'drag-start' | 'drag-end';

export interface PetSettings {
  size: number;
  opacity: number;
  pet: string;
}

export type PetThemeType = 'animal' | 'human' | 'plant' | 'objectSpirit' | 'abstract';
export type PetThemeRenderer = 'prototypeSvg' | 'live2d' | 'staticImage';

export interface PetThemeLayout {
  defaultSize: number;
  minSize: number;
  maxSize: number;
  anchor: 'bottomCenter' | 'center' | 'bottomLeft' | 'bottomRight';
  preferredDock: 'bottomRight' | 'bottomLeft' | 'free';
}

export interface PetThemeColors {
  swatches: [string, string, string];
  cssClass: string;
}

export interface PetThemeModel {
  model3?: string;
  core?: string;
  preview?: string;
}

export interface PetThemeCapabilities {
  idleMotion: boolean;
  attention: boolean;
  touchReaction: boolean;
  dragReaction: boolean;
  lifeRoutine: boolean;
  ambientMood: boolean;
  optionalCare: string[];
  aiExpression: boolean;
  lookAtCursor: boolean;
  audioFeedback: boolean;
}

export type PetMotionMappingValue = string | string[] | Record<string, string | string[]>;

export interface PetThemeInteraction {
  id: string;
  label: string;
  behavior: string;
  cooldownMs?: number;
}

export interface PetThemeFallback {
  renderer: PetThemeRenderer;
  motion: Record<string, string>;
}

export interface PetThemeManifest {
  schemaVersion: number;
  id: string;
  displayName: string;
  version: string;
  author?: string;
  type: PetThemeType;
  renderer: PetThemeRenderer;
  description?: string;
  layout: PetThemeLayout;
  model?: PetThemeModel;
  colors: PetThemeColors;
  capabilities: PetThemeCapabilities;
  motions: Record<string, PetMotionMappingValue>;
  expressions?: Record<string, string>;
  interactions: PetThemeInteraction[];
  fallback: PetThemeFallback;
}

export interface PetThemeSummary {
  id: string;
  displayName: string;
  type: PetThemeType;
  renderer: PetThemeRenderer;
  description?: string;
  model?: PetThemeModel;
  colors: PetThemeColors;
  capabilities: PetThemeCapabilities;
  interactions: PetThemeInteraction[];
  health?: PetThemeHealthSummary;
}

export interface Live2DSpikeAssets {
  assetDir: string;
  coreUrl: string;
  modelUrl: string;
  coreExists: boolean;
  modelExists: boolean;
}

export interface PetThemeRuntimeAssets {
  themeId: string;
  renderer: PetThemeRenderer;
  assetDir: string;
  coreUrl?: string;
  modelUrl?: string;
  coreExists: boolean;
  modelExists: boolean;
}

export type PetThemeHealthStatus =
  | 'ready'
  | 'not-required'
  | 'missing-assets'
  | 'invalid-manifest'
  | 'invalid-motion'
  | 'renderer-error';

export type PetThemeValidationSeverity = 'info' | 'warning' | 'error';

export interface PetThemeValidationIssue {
  severity: PetThemeValidationSeverity;
  code: string;
  message: string;
  path?: string;
}

export interface PetThemeHealthSummary {
  status: PetThemeHealthStatus;
  ready: boolean;
  issueCount: number;
  errorCount: number;
}

export interface PetThemeValidationResult {
  themeId: string;
  renderer: PetThemeRenderer;
  status: PetThemeHealthStatus;
  ready: boolean;
  issues: PetThemeValidationIssue[];
  assets?: PetThemeRuntimeAssets;
  availableMotions: string[];
  availableExpressions: string[];
  checkedAt: string;
}
