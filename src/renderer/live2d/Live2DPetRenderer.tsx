import { useEffect, useRef, useState } from 'react';
import type { PetResolvedBehavior, PetSettings, PetThemeRuntimeAssets, PetVisualState } from '../types';
import { PetAvatar } from '../components/PetAvatar';
import { createLive2DRenderer, type Live2DRendererController, type Live2DRendererStatus } from './live2dRenderer';

interface Live2DPetRendererProps {
  settings: PetSettings;
  resolvedBehavior: PetResolvedBehavior;
  visualState: PetVisualState;
}

export function Live2DPetRenderer({ settings, resolvedBehavior, visualState }: Live2DPetRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Live2DRendererController | null>(null);
  const lastMotionRef = useRef<string | undefined>(undefined);
  const lastExpressionRef = useRef<string | undefined>(undefined);
  const [assets, setAssets] = useState<PetThemeRuntimeAssets | null>(null);
  const [status, setStatus] = useState<Live2DRendererStatus>('loading');
  const [message, setMessage] = useState('正在加载 Live2D 主题。');

  useEffect(() => {
    window.desktopPet.getThemeRuntimeAssets(settings.pet).then(setAssets);
  }, [settings.pet]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!assets || !canvas) {
      return;
    }

    let disposed = false;
    const liveCanvas = canvas;
    const liveAssets = assets;

    async function boot() {
      const result = await createLive2DRenderer(liveCanvas, liveAssets as PetThemeRuntimeAssets, 100);
      if (disposed) {
        result.controller?.dispose();
        return;
      }

      controllerRef.current = result.controller ?? null;
      setStatus(result.status);
      setMessage(result.status === 'ready' ? 'Live2D 主题已加载。' : result.message);
    }

    boot();

    return () => {
      disposed = true;
      lastMotionRef.current = undefined;
      lastExpressionRef.current = undefined;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [assets]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    controllerRef.current?.resize(canvas.clientWidth, canvas.clientHeight, 100);
  }, [settings.size]);

  useEffect(() => {
    if (status !== 'ready') {
      return;
    }

    if (resolvedBehavior.expression && resolvedBehavior.expression !== lastExpressionRef.current) {
      controllerRef.current?.playExpression(resolvedBehavior.expression);
      lastExpressionRef.current = resolvedBehavior.expression;
    }

    if (resolvedBehavior.motion && resolvedBehavior.motion !== lastMotionRef.current) {
      const played = controllerRef.current?.playMotion(resolvedBehavior.motion) ?? false;
      lastMotionRef.current = resolvedBehavior.motion;
      setMessage(played ? `motion: ${resolvedBehavior.motion}` : `motion 不可用: ${resolvedBehavior.motion}`);
    }
  }, [resolvedBehavior, status]);

  const showPrototypeFallback = status === 'missing-assets' || status === 'error';

  return (
    <div className="live2d-pet-renderer">
      {showPrototypeFallback ? <PetAvatar visualState={visualState} inheritScale={false} /> : <canvas ref={canvasRef} />}
      {status !== 'ready' ? (
        <div className="live2d-pet-fallback">
          <strong>{showPrototypeFallback ? '已降级到原型渲染' : 'Live2D 主题加载中'}</strong>
          <span>{message}</span>
        </div>
      ) : null}
    </div>
  );
}
