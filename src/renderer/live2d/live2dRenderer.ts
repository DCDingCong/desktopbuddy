import type { PetThemeRuntimeAssets } from '../types';

export type Live2DRendererStatus = 'missing-assets' | 'loading' | 'ready' | 'error';

export interface Live2DModelLike {
  width: number;
  height: number;
  x: number;
  y: number;
  scale: { set: (x: number, y?: number) => void };
  anchor?: { set: (x: number, y?: number) => void };
  internalModel?: {
    width?: number;
    height?: number;
    originalWidth?: number;
    originalHeight?: number;
  };
  motion?: (group: string, index?: number) => unknown;
  expression?: (id: string) => unknown;
  focus?: (x: number, y: number) => void;
  destroy: (options?: unknown) => void;
}

interface PixiApplicationLike {
  stage: { addChild: (child: Live2DModelLike) => void };
  renderer: { resize: (width: number, height: number) => void };
  destroy: (removeView?: boolean, options?: unknown) => void;
}

export interface Live2DRendererController {
  playMotion: (group: string) => boolean;
  playExpression: (id: string) => boolean;
  resize: (width: number, height: number, size: number) => void;
  focus: (x: number, y: number) => void;
  dispose: () => void;
}

export interface Live2DRendererResult {
  controller?: Live2DRendererController;
  status: Live2DRendererStatus;
  message: string;
}

const loadedScripts = new Set<string>();
const loadingScripts = new Map<string, Promise<void>>();

async function assertScriptReachable(src: string) {
  const response = await fetch(src, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`无法读取 live2dcubismcore.min.js（HTTP ${response.status}）`);
  }
}

async function loadScriptOnce(src: string) {
  if (loadedScripts.has(src)) {
    return;
  }

  const pending = loadingScripts.get(src);
  if (pending) {
    await pending;
    return;
  }

  document.querySelector<HTMLScriptElement>(`script[data-live2d-core="${src}"]`)?.remove();
  await assertScriptReachable(src);

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.live2dCore = src;
    script.onload = () => {
      loadedScripts.add(src);
      loadingScripts.delete(src);
      resolve();
    };
    script.onerror = () => {
      loadingScripts.delete(src);
      script.remove();
      reject(new Error(`无法加载 live2dcubismcore.min.js：${src}`));
    };
    document.head.appendChild(script);
  });

  loadingScripts.set(src, promise);
  await promise;

  if (!(window as unknown as { Live2DCubismCore?: unknown }).Live2DCubismCore) {
    loadedScripts.delete(src);
    throw new Error('live2dcubismcore.min.js 已加载，但没有注册 Live2DCubismCore。');
  }
}

function getModelBaseSize(model: Live2DModelLike): { width: number; height: number } {
  const candidates = [
    {
      width: model.internalModel?.width,
      height: model.internalModel?.height
    },
    {
      width: model.internalModel?.originalWidth,
      height: model.internalModel?.originalHeight
    },
    {
      width: model.width,
      height: model.height
    }
  ];

  const selected = candidates.find((candidate): candidate is { width: number; height: number } => {
      return (
        typeof candidate.width === 'number' &&
        typeof candidate.height === 'number' &&
        candidate.width > 0 &&
        candidate.height > 0 &&
        Number.isFinite(candidate.width) &&
        Number.isFinite(candidate.height)
      );
    });

  return selected ?? { width: 2, height: 2 };
}

function fitModel(model: Live2DModelLike, width: number, height: number, size: number) {
  const safeWidth = Math.max(width, 1);
  const safeHeight = Math.max(height, 1);
  const modelSize = getModelBaseSize(model);
  const baseScale = Math.min((safeWidth * 0.88) / modelSize.width, (safeHeight * 0.9) / modelSize.height);
  const scale = baseScale * (size / 100);
  try {
    model.scale.set(scale);
    model.x = safeWidth / 2;
    model.y = safeHeight * 0.96;
  } catch {
    // Pixi nulls transforms during destroy; late resize/frame callbacks should become no-ops.
  }
}

export async function createLive2DRenderer(
  canvas: HTMLCanvasElement,
  assets: PetThemeRuntimeAssets,
  size: number
): Promise<Live2DRendererResult> {
  if (!assets.coreUrl || !assets.modelUrl || !assets.coreExists || !assets.modelExists) {
    return {
      status: 'missing-assets',
      message: '缺少 Cubism Core 或 Live2D 模型资源。'
    };
  }

  try {
    await loadScriptOnce(assets.coreUrl);
    const PIXI = await import('pixi.js');
    (window as unknown as { PIXI: unknown }).PIXI = PIXI;
    const { Live2DModel } = await import('pixi-live2d-display/cubism4');
    Live2DModel.registerTicker(PIXI.Ticker);
    const initialWidth = canvas.clientWidth || 230;
    const initialHeight = canvas.clientHeight || 292;

    const app = new PIXI.Application({
      view: canvas,
      backgroundAlpha: 0,
      transparent: true,
      autoStart: true,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
      width: initialWidth,
      height: initialHeight
    }) as unknown as PixiApplicationLike;
    const model = (await Live2DModel.from(assets.modelUrl, { autoInteract: true })) as unknown as Live2DModelLike;
    let disposed = false;
    let fitFrame = 0;

    model.anchor?.set(0.5, 1);
    fitModel(model, initialWidth, initialHeight, size);
    app.stage.addChild(model);

    fitFrame = window.requestAnimationFrame(() => {
      if (!disposed) {
        fitModel(model, canvas.clientWidth || initialWidth, canvas.clientHeight || initialHeight, size);
      }
    });

    return {
      status: 'ready',
      message: 'Live2D 模型已加载。',
      controller: {
        playMotion: (group: string) => {
          try {
            model.motion?.(group);
            return true;
          } catch {
            return false;
          }
        },
        playExpression: (id: string) => {
          try {
            model.expression?.(id);
            return true;
          } catch {
            return false;
          }
        },
        resize: (width: number, height: number, nextSize: number) => {
          app.renderer.resize(width, height);
          fitModel(model, width, height, nextSize);
        },
        focus: (x: number, y: number) => {
          model.focus?.(x, y);
        },
        dispose: () => {
          disposed = true;
          if (fitFrame) {
            window.cancelAnimationFrame(fitFrame);
          }
          app.destroy(false, { children: true, texture: false, baseTexture: false });
        }
      }
    };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Live2D 渲染器加载失败。'
    };
  }
}
