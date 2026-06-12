import { useEffect, useMemo, useRef, useState } from 'react';
import type { PetAttentionPoint, PetResolvedBehavior, PetSettings, PetThemeRuntimeAssets, PetVisualState } from './types';
import { desktopPet } from './desktopPetApi';

interface StaticImagePetRendererProps {
  settings: PetSettings;
  resolvedBehavior: PetResolvedBehavior;
  visualState: PetVisualState;
  attentionPoint?: PetAttentionPoint;
  behaviorKey?: string;
  motionEventKey?: string;
}

const BEHAVIOR_FRAMES: Record<string, string[]> = {
  idleMotion: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6'],
  touchReaction: ['touch_0', 'touch_1', 'touch_2'],
  dragReaction: ['drag_0', 'drag_1', 'drag_2'],
  lifeRoutine: ['sleepy_0', 'sleepy_1', 'sleepy_2'],
  aiThinking: ['thinking_0', 'thinking_1'],
  aiSpeaking: ['speaking_0', 'speaking_1'],
  happy: ['happy_0', 'happy_1'],
  sad: ['sad', 'sad_look'],
  sleep: ['sleep', 'sleep_breathe']
};

const IDLE_BASE_MS = 2000;
const IDLE_JITTER_MS = 1200;
const ACTION_CYCLE_MS = 350;
const CROSSFADE_MS = 180;
const MICRO_MOVE_CHANCE = 0.12;

function pickNextIdleIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  if (Math.random() < MICRO_MOVE_CHANCE) {
    return Math.floor(Math.random() * total);
  }
  return (current + 1) % total;
}

export function StaticImagePetRenderer({
  settings,
  resolvedBehavior,
  visualState,
  attentionPoint,
  behaviorKey,
  motionEventKey
}: StaticImagePetRendererProps) {
  const [assets, setAssets] = useState<PetThemeRuntimeAssets | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [prevImageUrl, setPrevImageUrl] = useState<string | undefined>();
  const [crossfading, setCrossfading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const breathPhase = useRef(0);
  const [breathTick, setBreathTick] = useState(0);

  useEffect(() => {
    setAssets(null);
    setLoadError(false);
    desktopPet.getThemeRuntimeAssets(settings.pet).then(setAssets);
  }, [settings.pet]);

  const resolvedFrames = useMemo(() => {
    if (!assets) return [];
    const images = assets.staticImages ?? {};

    if (resolvedBehavior.motion) {
      const mapped = BEHAVIOR_FRAMES[resolvedBehavior.motion];
      if (mapped) {
        const valid = mapped.filter((k) => images[k]);
        if (valid.length > 0) return valid;
      }
      if (images[resolvedBehavior.motion]) return [resolvedBehavior.motion];
    }

    if (behaviorKey) {
      const mapped = BEHAVIOR_FRAMES[behaviorKey];
      if (mapped) {
        const valid = mapped.filter((k) => images[k]);
        if (valid.length > 0) return valid;
      }
      if (images[behaviorKey]) return [behaviorKey];
    }

    const visualMap: Record<string, string[]> = {
      idle: ['idle_0'],
      attentive: ['attention', 'attention_look'],
      happy: ['happy_0', 'happy_1'],
      sleepy: ['sleepy_0', 'sleepy_1', 'sleepy_2'],
      dragging: ['drag_0', 'drag_1', 'drag_2'],
      sleeping: ['sleep', 'sleep_breathe']
    };
    const visualFrames = visualMap[visualState] ?? ['idle_0'];
    const valid = visualFrames.filter((k) => images[k]);
    if (valid.length > 0) return valid;

    if (assets.staticImageUrl) return ['__default__'];
    return [];
  }, [assets, resolvedBehavior, visualState, behaviorKey]);

  useEffect(() => {
    setFrameIndex(0);
    setPrevImageUrl(undefined);
    setCrossfading(false);
    if (timerRef.current) clearTimeout(timerRef.current);

    if (resolvedFrames.length <= 1) return;

    const isIdle = behaviorKey === 'idleMotion' || (!behaviorKey && visualState === 'idle');
    const baseInterval = isIdle ? IDLE_BASE_MS : ACTION_CYCLE_MS;
    const jitter = isIdle ? Math.random() * IDLE_JITTER_MS : 0;

    const scheduleNext = () => {
      const delay = baseInterval + (isIdle ? Math.random() * IDLE_JITTER_MS : 0);
      timerRef.current = setTimeout(() => {
        setFrameIndex((prev) => {
          const next = isIdle ? pickNextIdleIndex(prev, resolvedFrames.length) : (prev + 1) % resolvedFrames.length;
          return next;
        });
        scheduleNext();
      }, delay);
    };

    timerRef.current = setTimeout(() => {
      setFrameIndex((prev) => (prev + 1) % resolvedFrames.length);
      scheduleNext();
    }, baseInterval + jitter);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [resolvedFrames, behaviorKey, visualState, motionEventKey]);

  useEffect(() => {
    const images = assets?.staticImages ?? {};
    const key = resolvedFrames[frameIndex];
    const url = key === '__default__' ? assets?.staticImageUrl : images[key];
    if (url && url !== prevImageUrl && prevImageUrl) {
      setCrossfading(true);
      const timer = setTimeout(() => setCrossfading(false), CROSSFADE_MS);
      return () => clearTimeout(timer);
    }
  }, [frameIndex, resolvedFrames, assets]);

  useEffect(() => {
    const tick = () => {
      breathPhase.current += 0.03;
      setBreathTick((t) => t + 1);
    };
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, []);

  const images = assets?.staticImages ?? {};
  const currentKey = resolvedFrames[frameIndex] ?? resolvedFrames[0];
  const currentUrl = currentKey === '__default__' ? assets?.staticImageUrl : images[currentKey];

  useEffect(() => {
    if (currentUrl) setPrevImageUrl(currentUrl);
  }, [currentUrl]);

  const breathScale = 1 + Math.sin(breathPhase.current) * 0.004;
  const breathY = Math.sin(breathPhase.current * 0.7) * 1.2;

  const isDragging = visualState === 'dragging';
  const isSleeping = visualState === 'sleeping' || visualState === 'sleepy';
  const isIdle = !isDragging && !isSleeping;

  let cursorTilt = 0;
  let cursorShiftX = 0;
  let cursorShiftY = 0;
  if (attentionPoint && isIdle) {
    cursorTilt = (attentionPoint.x - 0.5) * 4;
    cursorShiftX = (attentionPoint.x - 0.5) * 3;
    cursorShiftY = (attentionPoint.y - 0.5) * 2;
  }

  const transform = [
    `scale(${isIdle ? breathScale : 1})`,
    `translateY(${isIdle ? breathY : 0}px)`,
    isIdle && attentionPoint ? `rotate(${cursorTilt}deg)` : '',
    isIdle && attentionPoint ? `translate(${cursorShiftX}px, ${cursorShiftY}px)` : ''
  ].filter(Boolean).join(' ');

  const transition = isDragging
    ? 'transform 0.05s linear'
    : 'transform 0.6s cubic-bezier(0.25, 0.46, 0.45, 0.94)';

  if (!assets || loadError || !currentUrl) {
    return (
      <div className={`static-pet-renderer static-pet-${visualState}`}>
        <div className="static-pet-placeholder">
          <div className="static-pet-mark" />
          <strong>{assets ? '静态主题图片未配置' : '正在加载主题'}</strong>
          <span>{assets?.themeId ?? settings.pet}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`static-pet-renderer static-pet-${visualState}`}>
      {prevImageUrl && crossfading ? (
        <img
          src={prevImageUrl}
          alt=""
          draggable={false}
          className="static-pet-image static-pet-image-fadeout"
        />
      ) : null}
      <img
        src={currentUrl}
        alt={resolvedBehavior.themeId}
        draggable={false}
        onError={() => setLoadError(true)}
        className="static-pet-image"
        style={{ transform, transition }}
      />
    </div>
  );
}
