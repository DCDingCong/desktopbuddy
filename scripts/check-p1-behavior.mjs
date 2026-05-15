import Module from 'node:module';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const originalLoad = Module._load;

Module._load = function loadWithElectronShim(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        getAppPath: () => repoRoot,
        getPath: (name) => path.join(repoRoot, '.tmp-electron', name)
      },
      protocol: {
        registerSchemesAsPrivileged: () => undefined,
        handle: () => undefined
      },
      net: {
        fetch: async () => ({ ok: false })
      }
    };
  }
  return originalLoad.apply(this, arguments);
};

const { applyPetRuntimeEvent } = require(path.join(repoRoot, 'dist', 'main', 'behaviorEngine.js'));

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const themeId = 'hiyori-live2d';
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
    themeId,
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

const now = new Date('2026-05-12T12:00:00+08:00').getTime();

const attentive = applyPetRuntimeEvent(
  baseStats,
  {
    type: 'attention-enter',
    payload: { x: 0.25, y: 0.75, now }
  },
  themeId
);
assert(attentive.attentionActive === true, 'attention-enter should activate attention');
assert(attentive.visualState === 'attentive', 'attention-enter should set visual state to attentive');
assert(attentive.attentionPoint?.x === 0.25 && attentive.attentionPoint?.y === 0.75, 'attention point should be preserved');
assert(attentive.resolvedBehavior.motion === 'Idle', 'attention should resolve to a Live2D motion');

const moved = applyPetRuntimeEvent(
  attentive,
  {
    type: 'attention-move',
    payload: { x: 0.8, y: 0.2, now: now + 100 }
  },
  themeId
);
assert(moved.attentionPoint?.x === 0.8 && moved.attentionPoint?.y === 0.2, 'attention-move should update focus point');

const left = applyPetRuntimeEvent(
  moved,
  {
    type: 'attention-leave',
    payload: { now: now + 200 }
  },
  themeId
);
assert(left.attentionActive === false, 'attention-leave should clear attention');
assert(left.behavior.behavior === 'idleMotion', 'attention-leave should return to idleMotion');

const touched = applyPetRuntimeEvent(baseStats, { type: 'pet', payload: { now } }, themeId);
assert(touched.behavior.behavior === 'touchReaction', 'pet action should become touchReaction');
assert(touched.visualState === 'happy', 'pet action should set happy visual state');
assert(touched.mood > baseStats.mood && touched.intimacy > baseStats.intimacy, 'pet action should only add positive relationship feedback');
assert(touched.resolvedBehavior.motion === 'TapBody', 'touchReaction should resolve to TapBody for Hiyori');

const themeInteraction = applyPetRuntimeEvent(
  baseStats,
  {
    type: 'interaction-trigger',
    payload: {
      behaviorRef: 'optionalCare.chat',
      message: '陪我一下',
      now
    }
  },
  themeId
);
assert(themeInteraction.behavior.behavior === 'optionalCare', 'theme interaction should preserve semantic behavior');
assert(themeInteraction.behavior.variant === 'chat', 'theme interaction should preserve behavior variant');
assert(themeInteraction.message === '陪我一下，收到。', 'theme interaction should use natural acknowledgement text');
assert(themeInteraction.resolvedBehavior.motion === 'TapBody', 'optionalCare.chat should resolve to theme motion');

const dragged = applyPetRuntimeEvent(baseStats, { type: 'drag-start', payload: { now } }, themeId);
assert(dragged.behavior.behavior === 'dragReaction', 'drag-start should become dragReaction');
assert(dragged.visualState === 'dragging', 'drag-start should set dragging visual state');

const dropped = applyPetRuntimeEvent(dragged, { type: 'drag-end', payload: { now: now + 300 } }, themeId);
assert(dropped.behavior.behavior === 'dropReaction', 'drag-end should become dropReaction');
assert(dropped.visualState === 'idle', 'dropReaction should settle to idle when energy is sufficient');
assert(dropped.routineSegment === undefined, 'drag-end should interrupt routine segment');

const sleeping = applyPetRuntimeEvent(baseStats, { type: 'sleep-toggle', payload: { now } }, themeId);
assert(sleeping.behavior.behavior === 'lifeRoutine' && sleeping.behavior.variant === 'sleep', 'sleep-toggle should enter lifeRoutine.sleep');
assert(sleeping.visualState === 'sleeping', 'sleep-toggle should set sleeping visual state');

const awake = applyPetRuntimeEvent(sleeping, { type: 'sleep-toggle', payload: { now: now + 1_000 } }, themeId);
assert(awake.behavior.behavior === 'lifeRoutine' && awake.behavior.variant === 'wake', 'second sleep-toggle should wake');
assert(awake.energy >= sleeping.energy, 'wake should not punish energy');

const routine = applyPetRuntimeEvent(
  baseStats,
  {
    type: 'routine-trigger',
    payload: { segmentId: 'night', now }
  },
  themeId
);
assert(routine.behavior.behavior === 'lifeRoutine' && routine.behavior.variant === 'night', 'routine-trigger night should map to lifeRoutine.night');
assert(routine.visualState === 'sleeping', 'night routine should set sleeping visual state');
assert(routine.routineSegment === 'night', 'routine segment should be recorded');

const closeStats = {
  ...baseStats,
  intimacy: 70,
  relationshipLevel: 'close'
};
const closeTouch = applyPetRuntimeEvent(closeStats, { type: 'pet', payload: { now } }, themeId);
assert(closeTouch.relationshipLevel === 'close', 'high intimacy should remain close');
assert(closeTouch.statusText?.includes('熟悉'), 'close relationship touch should use warmer relationship text');

console.log('P1 behavior check passed: attention, touch, theme interaction, drag/drop, sleep/wake, routine and relationship text are covered.');
