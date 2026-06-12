import { useEffect, useRef, useState } from 'react';
import type { PetAttentionPoint, PetResolvedBehavior, PetSettings, PetThemeRuntimeAssets, PetVisualState } from '../types';
import { desktopPet } from '../desktopPetApi';
import { createLive2DRenderer, type Live2DRendererController, type Live2DRendererStatus } from './live2dRenderer';

interface Live2DPetRendererProps {
  settings: PetSettings;
  resolvedBehavior: PetResolvedBehavior;
  visualState: PetVisualState;
  attentionPoint?: PetAttentionPoint;
  motionEventKey?: string;
}

export function Live2DPetRenderer({
  settings,
  resolvedBehavior,
  visualState,
  attentionPoint,
  motionEventKey
}: Live2DPetRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Live2DRendererController | null>(null);
  const lastMotionKeyRef = useRef<string | undefined>(undefined);
  const lastExpressionRef = useRef<string | undefined>(undefined);
  const [assets, setAssets] = useState<PetThemeRuntimeAssets | null>(null);
  const [status, setStatus] = useState<Live2DRendererStatus>('loading');
  const [message, setMessage] = useState('正在加载 Live2D 主题。');

  useEffect(() => {
    setAssets(null);
    setStatus('loading');
    setMessage('正在加载 Live2D 主题。');
    lastMotionKeyRef.current = undefined;
    lastExpressionRef.current = undefined;
    desktopPet.getThemeRuntimeAssets(settings.pet).then(setAssets);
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
      setStatus('loading');
      setMessage('正在加载 Live2D 主题。');
      const result = await createLive2DRenderer(liveCanvas, liveAssets, settings.size);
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
      lastMotionKeyRef.current = undefined;
      lastExpressionRef.current = undefined;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [assets]);

  useEffect(() => {
    let resizeFrame = 0;
    let delayedResize = 0;

    const resizeToContainer = () => {
      if (resizeFrame) {
        window.cancelAnimationFrame(resizeFrame);
      }

      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        const nextCanvas = canvasRef.current;
        const container = containerRef.current;
        if (!nextCanvas || !container) {
          return;
        }

        const rect = container.getBoundingClientRect();
        controllerRef.current?.resize(rect.width, rect.height, settings.size);
      });
    };

    resizeToContainer();
    delayedResize = window.setTimeout(resizeToContainer, 120);

    const container = containerRef.current;
    const observer =
      container && 'ResizeObserver' in window
        ? new ResizeObserver(() => {
            resizeToContainer();
          })
        : null;
    if (observer && container) {
      observer.observe(container);
    }
    window.addEventListener('resize', resizeToContainer);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeToContainer);
      if (resizeFrame) {
        window.cancelAnimationFrame(resizeFrame);
      }
      if (delayedResize) {
        window.clearTimeout(delayedResize);
      }
    };
  }, [assets?.themeId, settings.size, status]);

  useEffect(() => {
    if (status !== 'ready') {
      return;
    }

    if (resolvedBehavior.expression && resolvedBehavior.expression !== lastExpressionRef.current) {
      controllerRef.current?.playExpression(resolvedBehavior.expression, 1800);
      lastExpressionRef.current = resolvedBehavior.expression;
    }

    const motionKey = `${resolvedBehavior.themeId}:${resolvedBehavior.motion ?? ''}:${resolvedBehavior.expression ?? ''}:${
      visualState
    }:${settings.pet}:${motionEventKey ?? ''}`;
    if (resolvedBehavior.motion && motionKey !== lastMotionKeyRef.current) {
      const priority = visualState === 'dragging' || resolvedBehavior.motion.startsWith('motion:') ? 'interrupt' : 'normal';
      const played = controllerRef.current?.playMotion(resolvedBehavior.motion, priority) ?? false;
      lastMotionKeyRef.current = motionKey;
      setMessage(played ? `motion: ${resolvedBehavior.motion}` : `motion 不可用：${resolvedBehavior.motion}`);
    }
  }, [motionEventKey, resolvedBehavior, settings.pet, status, visualState]);

  useEffect(() => {
    if (status !== 'ready' || !attentionPoint) {
      return;
    }

    controllerRef.current?.focus(attentionPoint.x * 2 - 1, 1 - attentionPoint.y * 2);
  }, [attentionPoint, status]);

  const showResourceFallback = status === 'missing-assets' || status === 'error';
  const canvasKey = assets?.themeId ?? settings.pet;

  return (
    <div ref={containerRef} className="live2d-pet-renderer">
      {showResourceFallback ? (
        <div className={`live2d-resource-placeholder live2d-resource-placeholder-${visualState}`}>
          <div className="live2d-resource-mark" />
          <strong>Live2D 资源未就绪</strong>
          <span>{assets?.themeId ?? settings.pet}</span>
        </div>
      ) : (
        <canvas key={canvasKey} ref={canvasRef} />
      )}
      {status !== 'ready' ? (
        <div className="live2d-pet-fallback">
          <strong>{showResourceFallback ? '请检查或重新导入主题资源' : 'Live2D 主题加载中'}</strong>
          <span>{message}</span>
        </div>
      ) : null}
    </div>
  );
}
