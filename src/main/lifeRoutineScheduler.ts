import type { PetSettings, PetStats, PetThemeManifest, PetThemeRoutineSegment } from '../shared/types';

const DEFAULT_TICK_MS = 15_000;
const DEFAULT_SEGMENT_COOLDOWN_MS = 8 * 60_000;
const DEFAULT_IDLE_LONG_MS = 6 * 60_000;

interface LifeRoutineSchedulerOptions {
  getStats: () => PetStats;
  getTheme: () => PetThemeManifest | undefined;
  getSettings: () => PetSettings;
  trigger: (segmentId: string, now: number) => void;
  intervalMs?: number;
}

function minutesFromClock(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) {
    return undefined;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return undefined;
  }

  return hours * 60 + minutes;
}

function isInTimeRange(segment: PetThemeRoutineSegment, now: Date) {
  const from = minutesFromClock(segment.from);
  const to = minutesFromClock(segment.to);
  if (from === undefined || to === undefined) {
    return false;
  }

  const current = now.getHours() * 60 + now.getMinutes();
  if (from <= to) {
    return current >= from && current < to;
  }

  return current >= from || current < to;
}

function isClockInRange(fromValue: string, toValue: string, now: Date) {
  const from = minutesFromClock(fromValue);
  const to = minutesFromClock(toValue);
  if (from === undefined || to === undefined) {
    return false;
  }

  const current = now.getHours() * 60 + now.getMinutes();
  if (from <= to) {
    return current >= from && current < to;
  }

  return current >= from || current < to;
}

function cooldownMultiplier(settings: PetSettings) {
  if (settings.routineIntensity === 'quiet') {
    return 1.8;
  }
  if (settings.routineIntensity === 'active') {
    return 0.65;
  }
  return 1;
}

function shouldSkipCurrentBehavior(stats: PetStats) {
  return (
    stats.behavior.behavior === 'dragReaction' ||
    stats.behavior.behavior === 'dropReaction' ||
    stats.behavior.behavior === 'touchReaction' ||
    stats.behavior.behavior === 'optionalCare'
  );
}

function segmentIsEligible(segment: PetThemeRoutineSegment, stats: PetStats, settings: PetSettings, nowMs: number) {
  const lastInteractionAt = stats.lastInteractionAt ?? nowMs;
  const lastRoutineAt = stats.lastRoutineAt ?? 0;
  const sinceInteraction = nowMs - lastInteractionAt;
  const sinceRoutine = nowMs - lastRoutineAt;
  const cooldownMs = Math.round((segment.cooldownMs ?? DEFAULT_SEGMENT_COOLDOWN_MS) * cooldownMultiplier(settings));
  const inQuietHours =
    settings.quietHoursEnabled && isClockInRange(settings.quietHoursStart, settings.quietHoursEnd, new Date(nowMs));

  if (stats.routineSegment === segment.id || sinceRoutine < cooldownMs) {
    return false;
  }

  if (inQuietHours && segment.id !== 'night' && segment.when !== 'quietHours' && segment.behavior !== 'lifeRoutine.night') {
    return false;
  }

  if (segment.from && segment.to && !isInTimeRange(segment, new Date(nowMs))) {
    return false;
  }

  if (segment.when === 'noInteraction') {
    return sinceInteraction >= (segment.afterMs ?? DEFAULT_IDLE_LONG_MS);
  }

  if (segment.when === 'userActiveLong') {
    return sinceInteraction >= (segment.minQuietMs ?? DEFAULT_IDLE_LONG_MS);
  }

  if (segment.when === 'quietHours') {
    return segment.from && segment.to ? isInTimeRange(segment, new Date(nowMs)) : false;
  }

  if (segment.when === 'timeRange') {
    return segment.from && segment.to ? isInTimeRange(segment, new Date(nowMs)) : false;
  }

  return Boolean(segment.from && segment.to && isInTimeRange(segment, new Date(nowMs)));
}

export function chooseLifeRoutineSegment(
  stats: PetStats,
  theme: PetThemeManifest | undefined,
  settings?: PetSettings,
  nowMs = Date.now()
): PetThemeRoutineSegment | undefined {
  if (!settings?.routineEnabled) {
    return undefined;
  }

  if (!theme?.capabilities.lifeRoutine || !theme.routine?.segments.length) {
    return undefined;
  }

  if (stats.attentionActive || shouldSkipCurrentBehavior(stats)) {
    return undefined;
  }

  return theme.routine.segments
    .filter((segment) => segmentIsEligible(segment, stats, settings, nowMs))
    .sort((left, right) => (right.weight ?? 1) - (left.weight ?? 1))[0];
}

export function createLifeRoutineScheduler(options: LifeRoutineSchedulerOptions) {
  let timer: NodeJS.Timeout | undefined;

  const tick = () => {
    const now = Date.now();
    const segment = chooseLifeRoutineSegment(options.getStats(), options.getTheme(), options.getSettings(), now);
    if (segment) {
      options.trigger(segment.id, now);
    }
  };

  return {
    start() {
      if (timer) {
        return;
      }
      timer = setInterval(tick, options.intervalMs ?? DEFAULT_TICK_MS);
    },
    stop() {
      if (!timer) {
        return;
      }
      clearInterval(timer);
      timer = undefined;
    },
    tick
  };
}
