import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, Settings, X } from 'lucide-react';
import type { PetAction, PetSettings, PetStats, PetThemeSummary, PetThemeValidationResult } from './types';
import { PetAvatar } from './components/PetAvatar';
import { Live2DSpike } from './live2d/Live2DSpike';
import { Live2DPetRenderer } from './live2d/Live2DPetRenderer';

const fallbackStats: PetStats = {
  mood: 72,
  energy: 78,
  hunger: 28,
  intimacy: 35,
  behavior: {
    behavior: 'idleMotion',
    variant: 'default',
    message: '今天也在桌面陪你。'
  },
  resolvedBehavior: {
    themeId: 'silver-tabby-cat',
    renderer: 'prototypeSvg',
    motion: 'prototype-idle',
    missingMotion: false
  },
  visualState: 'idle',
  message: '今天也在桌面陪你。'
};

const fallbackSettings: PetSettings = {
  size: 100,
  opacity: 100,
  pet: 'silver-tabby-cat'
};

const fallbackThemes: PetThemeSummary[] = [
  {
    id: 'silver-tabby-cat',
    displayName: '银虎斑猫',
    type: 'animal',
    renderer: 'prototypeSvg',
    colors: { swatches: ['#d8d2c6', '#675f55', '#f4eee4'], cssClass: 'pet-silver-tabby-cat' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['feed', 'play', 'rest'],
      aiExpression: false,
      lookAtCursor: false,
      audioFeedback: false
    },
    interactions: []
  }
];

function usePetSettings() {
  const [settings, setSettings] = useState<PetSettings>(fallbackSettings);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    window.desktopPet.getSettings().then(setSettings);
    cleanups.push(window.desktopPet.onSettings(setSettings));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  const updateSetting = async (next: Partial<PetSettings>) => {
    const updated = await window.desktopPet.updateSettings(next);
    setSettings(updated);
  };

  return { settings, updateSetting };
}

function usePetStats() {
  const [stats, setStats] = useState<PetStats>(fallbackStats);

  useEffect(() => {
    let cleanup: () => void = () => undefined;
    window.desktopPet.getStats().then(setStats);
    cleanup = window.desktopPet.onStats(setStats);
    return cleanup;
  }, []);

  return { stats, setStats };
}

function usePetThemes() {
  const [themes, setThemes] = useState<PetThemeSummary[]>(fallbackThemes);

  useEffect(() => {
    window.desktopPet.listThemes().then((nextThemes) => {
      if (nextThemes.length > 0) {
        setThemes(nextThemes);
      }
    });
  }, []);

  return themes;
}

function ThemeDebugPanel({
  settings,
  stats,
  currentTheme
}: {
  settings: PetSettings;
  stats: PetStats;
  currentTheme: PetThemeSummary | undefined;
}) {
  const [validation, setValidation] = useState<PetThemeValidationResult | null>(null);

  useEffect(() => {
    window.desktopPet.validateTheme(settings.pet).then(setValidation);
  }, [settings.pet]);

  const health = validation?.status ?? currentTheme?.health?.status ?? 'not-required';
  const healthText = {
    ready: 'ready',
    'not-required': 'not required',
    'missing-assets': 'missing assets',
    'invalid-manifest': 'invalid manifest',
    'invalid-motion': 'invalid motion',
    'renderer-error': 'renderer error'
  }[health];
  const assetsText = validation?.assets
    ? currentTheme?.renderer === 'live2d'
      ? validation.assets.coreExists && validation.assets.modelExists
        ? 'core + model ready'
        : 'core/model missing'
      : 'not required'
    : 'checking';
  const issuePreview = validation?.issues.slice(0, 2) ?? [];

  return (
    <section className="theme-debug-panel" aria-label="主题调试信息">
      <div className="theme-debug-head">
        <span>主题调试</span>
        <strong className={`theme-health theme-health-${health}`}>{healthText}</strong>
      </div>
      <dl>
        <div>
          <dt>theme</dt>
          <dd>{settings.pet}</dd>
        </div>
        <div>
          <dt>renderer</dt>
          <dd>{currentTheme?.renderer ?? stats.resolvedBehavior.renderer}</dd>
        </div>
        <div>
          <dt>behavior</dt>
          <dd>
            {stats.behavior.behavior}
            {stats.behavior.variant ? `.${stats.behavior.variant}` : ''}
          </dd>
        </div>
        <div>
          <dt>motion</dt>
          <dd>
            {stats.resolvedBehavior.motion ?? 'none'}
            {stats.resolvedBehavior.missingMotion ? ' (fallback)' : ''}
          </dd>
        </div>
        <div>
          <dt>expression</dt>
          <dd>{stats.resolvedBehavior.expression ?? 'none'}</dd>
        </div>
        <div>
          <dt>assets</dt>
          <dd>{assetsText}</dd>
        </div>
        <div>
          <dt>available</dt>
          <dd>
            {validation
              ? `${validation.availableMotions.length} motions / ${validation.availableExpressions.length} expressions`
              : 'checking'}
          </dd>
        </div>
      </dl>
      {issuePreview.length > 0 ? (
        <ul className="theme-debug-issues">
          {issuePreview.map((entry) => (
            <li key={`${entry.code}-${entry.path ?? entry.message}`}>
              <strong>{entry.code}</strong>
              <span>{entry.message}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function SettingsControls({
  settings,
  updateSetting,
  themes,
  currentTheme
}: {
  settings: PetSettings;
  updateSetting: (next: Partial<PetSettings>) => Promise<void>;
  themes: PetThemeSummary[];
  currentTheme: PetThemeSummary | undefined;
}) {
  const isLive2D = currentTheme?.renderer === 'live2d';

  return (
    <div className="settings-controls">
      <section className="settings-section" aria-label="显示设置">
        <div className="settings-section-title">显示</div>
        <label className="setting-row">
          <span>大小</span>
          <strong>{settings.size}%</strong>
          <input
            type="range"
            min="45"
            max="140"
            step="5"
            value={settings.size}
            onChange={(event) => updateSetting({ size: Number(event.currentTarget.value) })}
          />
        </label>

        <label className="setting-row">
          <span>透明度</span>
          <strong>{settings.opacity}%</strong>
          <input
            type="range"
            min="45"
            max="100"
            step="5"
            value={settings.opacity}
            onChange={(event) => updateSetting({ opacity: Number(event.currentTarget.value) })}
          />
        </label>

        <div className="setting-actions">
          {isLive2D ? (
            <button type="button" onClick={() => updateSetting({ opacity: 100, size: Math.max(settings.size, 75) })}>
              Live2D 推荐显示
            </button>
          ) : null}
          <button type="button" onClick={() => updateSetting({ size: 100, opacity: 100 })}>
            重置显示
          </button>
        </div>
      </section>

      <div className="pet-preset-section" aria-label="更换宠物">
        <div className="pet-preset-title">宠物</div>
        <div className="pet-preset-picker">
          {themes.map((theme) => (
            <button
              type="button"
              key={theme.id}
              className={`pet-preset-option ${settings.pet === theme.id ? 'pet-preset-option-active' : ''}`}
              onClick={() => updateSetting({ pet: theme.id })}
              aria-pressed={settings.pet === theme.id}
              title={`更换为${theme.displayName}`}
            >
              <span className="pet-preset-swatches" aria-hidden="true">
                {theme.colors.swatches.map((color) => (
                  <i key={color} style={{ background: color }} />
                ))}
              </span>
              <span>{theme.displayName}</span>
              <em className={`pet-preset-health pet-preset-health-${theme.health?.status ?? 'not-required'}`}>
                {theme.renderer}
              </em>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsWindow() {
  const { settings, updateSetting } = usePetSettings();
  const { stats } = usePetStats();
  const themes = usePetThemes();
  const currentTheme = useMemo(() => themes.find((theme) => theme.id === settings.pet), [settings.pet, themes]);

  return (
    <main className={`settings-window pet-${settings.pet}`}>
      <header className="settings-window-head">
        <div>
          <span>Desktop Buddy</span>
          <strong>设置</strong>
        </div>
        <button type="button" onClick={() => window.desktopPet.closeSettings()} aria-label="关闭设置">
          <X size={17} strokeWidth={2.4} />
        </button>
      </header>

      <SettingsControls settings={settings} updateSetting={updateSetting} themes={themes} currentTheme={currentTheme} />

      <ThemeDebugPanel settings={settings} stats={stats} currentTheme={currentTheme} />

      <button type="button" className="live2d-spike-link" onClick={() => window.desktopPet.openLive2DSpike()}>
        打开 Live2D Spike
      </button>
    </main>
  );
}

function PetWindow() {
  const { stats, setStats } = usePetStats();
  const { settings } = usePetSettings();
  const themes = usePetThemes();
  const [burst, setBurst] = useState('');
  const dragRef = useRef({
    pointerId: -1,
    x: 0,
    y: 0,
    dragging: false,
    moved: false
  });

  useEffect(() => {
    if (!stats.message) {
      return;
    }
    setBurst(stats.message);
    const timer = window.setTimeout(() => setBurst(''), 2400);
    return () => window.clearTimeout(timer);
  }, [stats.message]);

  const runAction = async (action: PetAction) => {
    const next = await window.desktopPet.action(action);
    setStats(next);
  };

  const currentTheme = useMemo(() => themes.find((theme) => theme.id === settings.pet), [settings.pet, themes]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.screenX,
      y: event.screenY,
      dragging: false,
      moved: false
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = async (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) {
      return;
    }

    const dx = event.screenX - drag.x;
    const dy = event.screenY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) < 2) {
      return;
    }

    if (!drag.dragging) {
      drag.dragging = true;
      drag.moved = true;
      await runAction('drag-start');
    }

    drag.x = event.screenX;
    drag.y = event.screenY;
    await window.desktopPet.moveBy({ x: dx, y: dy });
  };

  const onPointerUp = async (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) {
      return;
    }

    event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current.pointerId = -1;

    if (drag.dragging || drag.moved) {
      await runAction('drag-end');
      return;
    }

    await runAction('pet');
  };

  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    window.desktopPet.showContextMenu();
  };

  return (
    <main
      className={`pet-stage mode-${stats.visualState} pet-${settings.pet}`}
      style={{ '--pet-size': settings.size / 100 } as CSSProperties & Record<'--pet-size', number>}
      onContextMenu={onContextMenu}
    >
      <section className={`speech ${burst ? 'speech-visible' : ''}`}>{burst}</section>

      <div
        className="pet-hit-area"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {currentTheme?.renderer === 'live2d' ? (
          <Live2DPetRenderer settings={settings} resolvedBehavior={stats.resolvedBehavior} visualState={stats.visualState} />
        ) : (
          <PetAvatar visualState={stats.visualState} />
        )}
      </div>

      <nav className="quick-actions" aria-label="桌宠操作">
        <button type="button" title="设置" onClick={() => window.desktopPet.openSettings()}>
          <Settings size={16} strokeWidth={2.25} />
        </button>
        <button type="button" title="隐藏" onClick={() => window.desktopPet.hide()}>
          <EyeOff size={16} strokeWidth={2.25} />
        </button>
      </nav>
    </main>
  );
}

export function App() {
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'settings') {
    return <SettingsWindow />;
  }
  if (view === 'live2d-spike') {
    return <Live2DSpike />;
  }
  return <PetWindow />;
}
