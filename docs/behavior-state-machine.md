# Desktop Buddy 行为状态机文档

## 1. 目标

行为状态机负责把用户动作、作息、环境、AI 和插件事件转换为统一的宠物行为语义。它不关心宠物是猫、人物、植物还是物件精灵，也不输出具体 Live2D motion 文件名。

主题包负责把这些通用语义映射到自己的动作和表情。

## 2. 核心原则

- 语义优先：状态机输出 `touchReaction`，不输出 `rub_head.motion3.json`。
- 能力驱动：主题声明支持哪些语义，状态机按能力选择可用行为。
- 低打扰：作息和 AI 主动行为必须有频率限制。
- 可打断：用户交互和重要通知可以打断 idle/routine。
- 可恢复：高优先级行为结束后回到合适的 idle/routine。
- 弱养成：喂食、玩耍、睡觉是可选轻互动，不是核心数值循环。

## 3. 输入事件

### 用户事件

| 事件 | 触发源 | 说明 |
| --- | --- | --- |
| `user.pointerEnter` | renderer | 鼠标靠近宠物窗口。 |
| `user.pointerLeave` | renderer | 鼠标离开宠物窗口。 |
| `user.touch` | renderer | 点击或摸摸宠物。 |
| `user.hitAreaTouch` | renderer/live2d | 点击指定命中区域，例如头、身体、手。 |
| `user.dragStart` | renderer/main | 开始拖动宠物。 |
| `user.dragMove` | renderer/main | 拖动中。 |
| `user.dragEnd` | renderer/main | 释放宠物。 |
| `user.call` | renderer/menu/hotkey | 主动呼唤宠物。 |
| `user.optionalCare` | menu/settings | 喂食、玩耍、休息、浇水等轻互动。 |

### 作息事件

| 事件 | 触发源 | 说明 |
| --- | --- | --- |
| `routine.timeSegment` | scheduler | 进入早晨、午后、夜间等时间段。 |
| `routine.userActiveLong` | scheduler | 用户持续活跃较久。 |
| `routine.userIdleLong` | scheduler | 用户长时间无输入。 |
| `routine.noPetInteraction` | scheduler | 长时间未和宠物互动。 |
| `routine.quietHours` | scheduler | 夜间或用户设置的安静时间。 |

### AI 事件

| 事件 | 触发源 | 说明 |
| --- | --- | --- |
| `ai.open` | renderer/hotkey | 用户打开 AI 对话。 |
| `ai.thinking` | AI module | 模型正在生成或工具准备中。 |
| `ai.speaking` | AI module | AI 正在输出回复。 |
| `ai.needConfirm` | AI module | 工具调用或敏感操作需要确认。 |
| `ai.success` | AI module | AI 任务完成。 |
| `ai.error` | AI module | AI 失败或取消。 |

### 插件事件

| 事件 | 触发源 | 说明 |
| --- | --- | --- |
| `plugin.notify` | local API | 外部工具发来普通通知。 |
| `plugin.taskStart` | local API | 后台任务开始。 |
| `plugin.taskProgress` | local API | 后台任务进度变化。 |
| `plugin.taskSuccess` | local API | 后台任务成功。 |
| `plugin.taskError` | local API | 后台任务失败。 |
| `plugin.waitingUser` | local API | 外部任务等待用户确认。 |

## 4. 输出行为语义

| 行为语义 | 说明 | 典型主题表现 |
| --- | --- | --- |
| `idleMotion` | 基础待机。 | 猫呼吸眨眼，植物轻摆，人物站立/坐着。 |
| `attention` | 注意力被吸引。 | 看向鼠标、抬头、花朵朝向变化、发光。 |
| `touchReaction` | 被点击或摸摸。 | 蹭手、点头、叶片抖动、害羞。 |
| `dragReaction` | 被拖拽。 | 受力倾斜、缩成一团、晃动。 |
| `dropReaction` | 拖拽释放。 | 落地、回弹、整理姿态。 |
| `lifeRoutine` | 宠物自己的生活片段。 | 打盹、晒太阳、阅读、开花、巡逻。 |
| `ambientMood` | 环境心情。 | 安静、专注、困倦、好奇、开心。 |
| `optionalCare` | 弱养成轻互动。 | 喂食、浇水、玩耍、休息。 |
| `aiThinking` | AI 思考。 | 思考动作、问号、轻微等待动画。 |
| `aiSpeaking` | AI 说话。 | 说话口型、气泡、身体轻动。 |
| `aiNeedConfirm` | AI 需要确认。 | 举手、看向用户、提示气泡。 |
| `aiSuccess` | AI 完成。 | 开心、点头、短暂庆祝。 |
| `aiError` | AI 出错。 | 困惑、低头、短提示。 |
| `pluginNotify` | 插件普通通知。 | 抬头、气泡、短音效。 |

## 5. 状态域

状态机由多个状态域组成，避免用一个巨大的枚举承载所有情况。

### PresenceState

宠物是否可见和可交互。

- `hidden`
- `visible`
- `suspended`

### PhysicalState

窗口和拖拽状态。

- `grounded`
- `hovered`
- `dragging`
- `dropping`

### RoutineState

生活作息状态。

- `awake`
- `quietCompanion`
- `activeSelf`
- `nap`
- `sleep`

### MoodState

情绪或氛围。

- `neutral`
- `happy`
- `curious`
- `focused`
- `sleepy`
- `confused`

### AiState

AI 状态。

- `off`
- `idle`
- `thinking`
- `speaking`
- `needConfirm`
- `success`
- `error`

### TaskState

外部任务状态。

- `none`
- `running`
- `progress`
- `success`
- `error`
- `waitingUser`

## 6. 优先级

高优先级行为可以打断低优先级行为。

| 优先级 | 行为 | 说明 |
| --- | --- | --- |
| 100 | `dragReaction` / `dropReaction` | 物理交互即时反馈最高。 |
| 90 | `aiNeedConfirm` / `plugin.waitingUser` | 需要用户确认。 |
| 80 | `aiError` / `plugin.taskError` | 失败和错误。 |
| 70 | `user.touch` / `user.call` | 用户主动互动。 |
| 60 | `aiThinking` / `aiSpeaking` | AI 对话中。 |
| 50 | `pluginNotify` / `taskSuccess` | 外部状态通知。 |
| 40 | `attention` | 鼠标靠近、轻注意力。 |
| 30 | `lifeRoutine` | 作息和自发行为。 |
| 10 | `idleMotion` | 默认待机。 |

规则：

- 同优先级事件按时间顺序处理。
- 高频事件需要冷却，例如鼠标靠近不应每秒触发完整动作。
- 高优先级行为结束后恢复到最近合理状态，而不是固定回 idle。

## 7. 通用状态流

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> attention: pointerEnter/call
  attention --> idle: timeout
  idle --> touchReaction: touch
  attention --> touchReaction: touch
  touchReaction --> idle: motionEnd
  idle --> dragReaction: dragStart
  attention --> dragReaction: dragStart
  touchReaction --> dragReaction: dragStart
  dragReaction --> dropReaction: dragEnd
  dropReaction --> idle: motionEnd
  idle --> lifeRoutine: routineEvent
  lifeRoutine --> idle: routineEnd
  lifeRoutine --> touchReaction: touch
  idle --> aiThinking: ai.thinking
  aiThinking --> aiSpeaking: ai.speaking
  aiThinking --> aiNeedConfirm: ai.needConfirm
  aiSpeaking --> aiSuccess: ai.success
  aiThinking --> aiError: ai.error
  aiSuccess --> idle: timeout
  aiError --> idle: timeout
```

## 8. 行为选择流程

1. 接收事件。
2. 标准化为内部事件结构。
3. 查询当前主题能力。
4. 计算事件优先级、冷却、可打断性。
5. 输出通用行为语义。
6. 交给主题系统解析 motion/expression。
7. 交给 Live2D 渲染器播放。
8. 监听 motionEnd 或 timeout。
9. 恢复到 idle/routine/AI 当前状态。

## 9. 事件结构

```ts
type BehaviorEvent = {
  id: string;
  source: "user" | "routine" | "ai" | "plugin" | "system";
  type: string;
  priority?: number;
  payload?: Record<string, unknown>;
  createdAt: number;
};
```

输出结构：

```ts
type BehaviorIntent = {
  behavior:
    | "idleMotion"
    | "attention"
    | "touchReaction"
    | "dragReaction"
    | "dropReaction"
    | "lifeRoutine"
    | "optionalCare"
    | "aiThinking"
    | "aiSpeaking"
    | "aiNeedConfirm"
    | "aiSuccess"
    | "aiError"
    | "pluginNotify";
  variant?: string;
  mood?: string;
  intensity?: "low" | "normal" | "high";
  interrupt?: boolean;
  ttlMs?: number;
  bubble?: {
    text: string;
    tone?: "neutral" | "happy" | "quiet" | "warning";
  };
};
```

## 10. 映射示例

猫主题：

| 行为语义 | 主题映射 |
| --- | --- |
| `idleMotion.default` | `idle_01`、`idle_02` |
| `attention.cursorNear` | `look_cursor` |
| `touchReaction.head` | `rub_head` |
| `dragReaction.holding` | `cat_lifted` |
| `lifeRoutine.idleLong` | `nap`、`stretch` |
| `aiThinking` | `think_with_tail` |

植物主题：

| 行为语义 | 主题映射 |
| --- | --- |
| `idleMotion.default` | `leaf_sway` |
| `attention.cursorNear` | `turn_to_light` |
| `touchReaction.default` | `leaf_shiver` |
| `dragReaction.holding` | `pot_swing` |
| `lifeRoutine.morning` | `bloom_soft` |
| `optionalCare.water` | `fresh_leaf` |

人物主题：

| 行为语义 | 主题映射 |
| --- | --- |
| `idleMotion.default` | `idle_breathe` |
| `attention.called` | `look_up` |
| `touchReaction.default` | `wave_shy` |
| `dragReaction.holding` | `surprised_hold` |
| `lifeRoutine.focusTime` | `reading` |
| `aiNeedConfirm` | `raise_hand` |

## 11. 作息策略

作息调度器应产生 `routine.*` 事件，由状态机判断是否执行。

作息输入：

- 当前时间段。
- 用户活跃度。
- 最近一次用户互动。
- 最近一次宠物自发行为。
- 用户设置的安静时段。
- 主题声明的 routine segments。

作息规则：

- 自发行为需要最小间隔。
- 用户活跃时优先选择安静陪伴。
- 用户空闲时可以选择更丰富的生活片段。
- 夜间默认降低动作和气泡频率。
- AI/插件高优先级事件可短暂打断作息。

## 12. 冷却与频率限制

建议默认值：

| 行为 | 冷却 |
| --- | --- |
| 鼠标靠近完整 attention | 8 秒 |
| 点击 touchReaction | 0.8 秒 |
| 呼唤 call | 3 秒 |
| 自发 lifeRoutine | 5 分钟 |
| 喝水/休息提醒 | 30 分钟 |
| AI 状态气泡 | 2 秒 |
| 插件通知气泡 | 3 秒 |

用户可以在设置中降低主动行为频率。

## 13. 失败处理

- 主题缺少行为映射：走主题 fallback。
- fallback 仍缺失：回到 `idleMotion.default`。
- Live2D 渲染失败：显示资源缺失/加载失败提示，或使用主题包声明的静态降级预览。
- AI 失败：输出 `aiError`，不循环重试。
- 插件事件过载：合并同源事件，只显示最新状态。

## 14. P0 实施建议

1. 先把当前 `idle/happy/sleepy/dragging/sleeping` 映射到通用行为语义。
2. 把当前菜单动作改成产生 `BehaviorEvent`。
3. 建立主题能力表，并由 Live2D renderer 消费解析后的 motion/expression。
4. 添加 motionEnd/timeout 恢复逻辑。
5. 加入作息调度器，但默认频率保守。
