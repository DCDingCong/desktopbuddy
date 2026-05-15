import { useEffect, useRef, useState } from 'react';
import type { PetSettings, PetThemeRuntimeAssets } from '../types';
import { desktopPet } from '../desktopPetApi';
import { createLive2DRenderer, type Live2DRendererController, type Live2DRendererStatus } from './live2dRenderer';

export function Live2DSpike() {
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Live2DRendererController | null>(null);
  const [assets, setAssets] = useState<PetThemeRuntimeAssets | null>(null);
  const [settings, setSettings] = useState<PetSettings | null>(null);
  const [status, setStatus] = useState<Live2DRendererStatus>('loading');
  const [message, setMessage] = useState('正在检查 Live2D Spike 资源。');

  useEffect(() => {
    let cleanupSettings: (() => void) | undefined;
    desktopPet.getSettings().then(setSettings);
    cleanupSettings = desktopPet.onSettings(setSettings);
    desktopPet.getThemeRuntimeAssets('haru-live2d').then((nextAssets) => {
      setAssets(nextAssets);
      if (!nextAssets.coreExists || !nextAssets.modelExists) {
        setStatus('missing-assets');
        setMessage('缺少 Cubism Core 或样例模型，请运行 scripts/fetch-live2d-spike-assets.ps1。');
      }
    });
    return () => cleanupSettings?.();
  }, []);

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
      setMessage('正在加载 PixiJS、Cubism Core 和 Live2D 模型。');
      const result = await createLive2DRenderer(liveCanvas, liveAssets as PetThemeRuntimeAssets, settings?.size ?? 100);

      if (disposed) {
        result.controller?.dispose();
        return;
      }

      controllerRef.current = result.controller ?? null;
      setStatus(result.status);
      setMessage(
        result.status === 'ready'
          ? 'Live2D 模型已加载，可以测试 idle/touch motion。'
          : `${result.message} 资源目录：${liveAssets.assetDir}`
      );
    }

    boot();

    return () => {
      disposed = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [assets]);

  useEffect(() => {
    let resizeFrame = 0;
    let delayedResize = 0;

    const resizeToStage = () => {
      if (resizeFrame) {
        window.cancelAnimationFrame(resizeFrame);
      }

      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        const nextCanvas = canvasRef.current;
        const stage = stageRef.current;
        if (!nextCanvas || !stage) {
          return;
        }

        const rect = stage.getBoundingClientRect();
        controllerRef.current?.resize(rect.width, rect.height, settings?.size ?? 100);
      });
    };

    resizeToStage();
    delayedResize = window.setTimeout(resizeToStage, 120);

    const stage = stageRef.current;
    const observer =
      stage && 'ResizeObserver' in window
        ? new ResizeObserver(() => {
            resizeToStage();
          })
        : null;
    if (observer && stage) {
      observer.observe(stage);
    }
    window.addEventListener('resize', resizeToStage);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeToStage);
      if (resizeFrame) {
        window.cancelAnimationFrame(resizeFrame);
      }
      if (delayedResize) {
        window.clearTimeout(delayedResize);
      }
    };
  }, [settings?.size, status]);

  const playMotion = (group: string) => {
    try {
      controllerRef.current?.playMotion(group);
      setMessage(`已请求播放 motion 分组：${group}`);
    } catch {
      setMessage(`模型没有可用的 ${group} motion，或 motion 分组名不同。`);
    }
  };

  return (
    <main className="live2d-spike">
      <header className="live2d-spike-head">
        <div>
          <span>Desktop Buddy</span>
          <strong>Live2D Spike</strong>
        </div>
        <p>独立验证透明窗口、缩放和 motion 播放，不影响当前 Live2D 桌宠主链路。</p>
      </header>

      <section ref={stageRef} className={`live2d-spike-stage live2d-spike-${status}`}>
        <canvas ref={canvasRef} />
        {status !== 'ready' ? (
          <div className="live2d-spike-placeholder">
            <strong>{status === 'missing-assets' ? '等待本地模型资源' : 'Live2D 状态'}</strong>
            <span>{message}</span>
            {assets ? <code>{assets.assetDir}</code> : null}
          </div>
        ) : null}
      </section>

      <footer className="live2d-spike-tools">
        <span>{message}</span>
        <div>
          <button type="button" disabled={status !== 'ready'} onClick={() => playMotion('Idle')}>
            播放 Idle
          </button>
          <button type="button" disabled={status !== 'ready'} onClick={() => playMotion('Tap')}>
            播放 Tap
          </button>
        </div>
      </footer>
    </main>
  );
}
