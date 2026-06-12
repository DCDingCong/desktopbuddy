import type { BrowserWindow, Rectangle } from 'electron';

export interface PhysicsConfig {
  gravity: number;
  friction: number;
  restitution: number;
  bounceThreshold: number;
  maxBounces: number;
}

export interface PhysicsState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_CONFIG: PhysicsConfig = {
  gravity: 1800,
  friction: 0.98,
  restitution: 0.35,
  bounceThreshold: 0.5,
  maxBounces: 3
};

export function startPhysicsLoop(
  window: BrowserWindow,
  initialState: PhysicsState,
  workArea: WorkArea,
  windowWidth: number,
  windowHeight: number,
  config: Partial<PhysicsConfig> = {},
  onComplete?: () => void
): () => void {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const state = { ...initialState };
  let bounces = 0;
  let stopped = false;

  const right = workArea.x + workArea.width - windowWidth;
  const bottom = workArea.y + workArea.height - windowHeight;

  const dt = 0.016;

  const tick = () => {
    if (stopped) return;

    state.vy += cfg.gravity * dt;
    state.vx *= cfg.friction;
    state.vy *= cfg.friction;

    state.x += state.vx * dt;
    state.y += state.vy * dt;

    let bounced = false;

    if (state.y >= bottom) {
      state.y = bottom;
      state.vy = -state.vy * cfg.restitution;
      bounced = true;
    } else if (state.y <= workArea.y) {
      state.y = workArea.y;
      state.vy = -state.vy * cfg.restitution;
      bounced = true;
    }

    if (state.x <= workArea.x) {
      state.x = workArea.x;
      state.vx = -state.vx * cfg.restitution;
      bounced = true;
    } else if (state.x >= right) {
      state.x = right;
      state.vx = -state.vx * cfg.restitution;
      bounced = true;
    }

    if (bounced) bounces++;

    if (!window.isDestroyed()) {
      window.setBounds({
        x: Math.round(state.x),
        y: Math.round(state.y),
        width: windowWidth,
        height: windowHeight
      });
    }

    const speed = Math.abs(state.vx) + Math.abs(state.vy);
    if ((speed < cfg.bounceThreshold && bounces > 0) || bounces >= cfg.maxBounces) {
      stopped = true;
      if (!window.isDestroyed()) {
        window.setBounds({
          x: Math.round(state.x),
          y: Math.round(state.y),
          width: windowWidth,
          height: windowHeight
        });
      }
      onComplete?.();
      return;
    }

    setTimeout(tick, 16);
  };

  setTimeout(tick, 16);

  return () => {
    stopped = true;
  };
}

export function springSnapTo(
  window: BrowserWindow,
  targetX: number,
  targetY: number,
  windowWidth: number,
  windowHeight: number,
  workArea: WorkArea,
  overshootPx = 3,
  onComplete?: () => void
): () => void {
  let stopped = false;
  const dirX = targetX < window.getBounds().x ? -1 : 1;
  const dirY = targetY < window.getBounds().y ? -1 : 1;
  let currentX = targetX + dirX * overshootPx;
  let currentY = targetY + dirY * overshootPx;

  currentX = Math.max(workArea.x, Math.min(workArea.x + workArea.width - windowWidth, currentX));
  currentY = Math.max(workArea.y, Math.min(workArea.y + workArea.height - windowHeight, currentY));

  let vx = 0;
  let vy = 0;
  const stiffness = 0.25;
  const damping = 0.7;

  const tick = () => {
    if (stopped) return;

    const dx = targetX - currentX;
    const dy = targetY - currentY;

    vx = (vx + dx * stiffness) * damping;
    vy = (vy + dy * stiffness) * damping;

    currentX += vx;
    currentY += vy;

    if (!window.isDestroyed()) {
      window.setBounds({
        x: Math.round(currentX),
        y: Math.round(currentY),
        width: windowWidth,
        height: windowHeight
      });
    }

    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(vx) < 0.3 && Math.abs(vy) < 0.3) {
      stopped = true;
      if (!window.isDestroyed()) {
        window.setBounds({
          x: targetX,
          y: targetY,
          width: windowWidth,
          height: windowHeight
        });
      }
      onComplete?.();
      return;
    }

    setTimeout(tick, 16);
  };

  setTimeout(tick, 16);

  return () => { stopped = true; };
}

export function animateBreathingFloat(
  window: BrowserWindow,
  baseX: number,
  baseY: number,
  windowWidth: number,
  windowHeight: number,
  workArea: WorkArea,
  onComplete?: () => void
): () => void {
  let stopped = false;
  const freq = 0.8 + Math.random() * 0.4;
  const amplitudeY = 3 + Math.random() * 1.5;
  const amplitudeX = 1 + Math.random() * 1;
  const phase = Math.random() * Math.PI * 2;
  const cycles = 2 + Math.floor(Math.random() * 2);
  const duration = (cycles / freq) * 1000;
  const startTime = Date.now();

  const tick = () => {
    if (stopped) return;

    const elapsed = Date.now() - startTime;
    if (elapsed >= duration) {
      stopped = true;
      if (!window.isDestroyed()) {
        window.setBounds({
          x: baseX,
          y: baseY,
          width: windowWidth,
          height: windowHeight
        });
      }
      onComplete?.();
      return;
    }

    const progress = elapsed / duration;
    const fade = 1 - progress;
    const t = elapsed / 1000;

    const offsetY = Math.sin(t * freq * Math.PI * 2 + phase) * amplitudeY * fade;
    const offsetX = Math.sin(t * freq * Math.PI * 2 + phase + 1.2) * amplitudeX * fade;

    const nextX = Math.max(workArea.x, Math.min(workArea.x + workArea.width - windowWidth, baseX + Math.round(offsetX)));
    const nextY = Math.max(workArea.y, Math.min(workArea.y + workArea.height - windowHeight, baseY + Math.round(offsetY)));

    if (!window.isDestroyed()) {
      window.setBounds({
        x: nextX,
        y: nextY,
        width: windowWidth,
        height: windowHeight
      });
    }

    setTimeout(tick, 16);
  };

  setTimeout(tick, 16);

  return () => { stopped = true; };
}
