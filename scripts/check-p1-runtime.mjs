import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const { chooseLifeRoutineSegment } = require(path.join(repoRoot, 'dist', 'main', 'lifeRoutineScheduler.js'));

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function loadTheme(id) {
  return readJson(path.join(repoRoot, 'pets', 'builtin', id, 'theme.json'));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const baseStats = {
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
    themeId: 'hiyori-live2d',
    renderer: 'live2d',
    motion: 'Idle',
    missingMotion: false
  },
  visualState: 'idle',
  message: '今天也在桌面陪你。',
  attentionActive: false,
  lastInteractionAt: 0,
  lastRoutineAt: 0,
  statusText: '它今天也在桌面陪你。',
  relationshipLevel: 'new'
};

const baseSettings = {
  size: 100,
  opacity: 100,
  pet: 'hiyori-live2d',
  routineEnabled: true,
  routineIntensity: 'standard',
  quietHoursEnabled: true,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  bubbleEnabled: true
};

const hiyori = loadTheme('hiyori-live2d');
const wanko = loadTheme('wanko-live2d');

const noon = new Date('2026-05-12T12:00:00+08:00').getTime();
const night = new Date('2026-05-12T23:30:00+08:00').getTime();

const disabled = chooseLifeRoutineSegment(baseStats, hiyori, { ...baseSettings, routineEnabled: false }, noon);
assert(!disabled, 'routineEnabled=false should suppress routine segment selection');

const dragging = chooseLifeRoutineSegment(
  {
    ...baseStats,
    behavior: { behavior: 'dragReaction', variant: 'start' },
    visualState: 'dragging'
  },
  hiyori,
  baseSettings,
  noon
);
assert(!dragging, 'dragReaction should interrupt routine segment selection');

const quietHours = chooseLifeRoutineSegment(
  {
    ...baseStats,
    lastInteractionAt: night - 30 * 60_000,
    lastRoutineAt: 0
  },
  hiyori,
  baseSettings,
  night
);
assert(quietHours?.id === 'night', 'quiet hours should prefer the night routine segment');

const idleLong = chooseLifeRoutineSegment(
  {
    ...baseStats,
    lastInteractionAt: noon - 10 * 60_000,
    lastRoutineAt: 0
  },
  wanko,
  {
    ...baseSettings,
    pet: 'wanko-live2d',
    quietHoursEnabled: false
  },
  noon
);
assert(idleLong?.id === 'idleLong', 'long no-interaction window should select the theme idleLong segment');

const cooledDown = chooseLifeRoutineSegment(
  {
    ...baseStats,
    lastInteractionAt: noon - 30 * 60_000,
    lastRoutineAt: noon - 1_000
  },
  hiyori,
  baseSettings,
  noon
);
assert(!cooledDown, 'recent routine execution should respect segment cooldown');

console.log('P1 runtime check passed: routine off, drag interrupt, quiet hours, idleLong and cooldown are covered.');
