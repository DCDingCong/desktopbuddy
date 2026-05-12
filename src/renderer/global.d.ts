import type {
  Live2DSpikeAssets,
  PetAction,
  PetSettings,
  PetStats,
  PetThemeRuntimeAssets,
  PetThemeSummary,
  PetThemeValidationResult
} from './types';

declare global {
  interface Window {
    desktopPet: {
      getStats: () => Promise<PetStats>;
      action: (action: PetAction) => Promise<PetStats>;
      listThemes: () => Promise<PetThemeSummary[]>;
      validateTheme: (themeId: string) => Promise<PetThemeValidationResult>;
      getThemeRuntimeAssets: (themeId: string) => Promise<PetThemeRuntimeAssets>;
      getLive2DSpikeAssets: () => Promise<Live2DSpikeAssets>;
      getSettings: () => Promise<PetSettings>;
      updateSettings: (settings: Partial<PetSettings>) => Promise<PetSettings>;
      openSettings: () => Promise<void>;
      openLive2DSpike: () => Promise<void>;
      closeSettings: () => Promise<void>;
      moveBy: (delta: { x: number; y: number }) => Promise<void>;
      showContextMenu: () => Promise<void>;
      hide: () => Promise<void>;
      onStats: (callback: (stats: PetStats) => void) => () => void;
      onSettings: (callback: (settings: PetSettings) => void) => () => void;
    };
  }
}

export {};
