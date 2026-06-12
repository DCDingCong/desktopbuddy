# P1 互动闭环验收清单

## 目标

P1 的目标是确认 Desktop Buddy 不再只是“会动的桌面模型”，而是拥有低打扰、可配置、主题驱动的日常互动闭环。当前实现仍不接真实 AI provider，重点是主题能力、日常节奏和自然陪伴。

## 必须通过

- 轻互动入口来自当前主题 `interactions`，不再由主进程硬编码 `feed/play/sleep`。
- 主题不支持的互动不展示；主题支持的互动可以触发对应 `behavior`。
- 主题互动配置的 `cooldownMs` 生效，连续触发时右键菜单会提示稍等。
- 用户可关闭宠物主动 routine。
- 用户可调整陪伴节奏：安静、标准、活跃。
- 用户可在设置窗口调整夜间安静起止时间。
- 夜间或 quiet hours 下，主动气泡和高动作使用更低打扰策略。
- 宠物状态对用户展示为自然语言短句，而不是数值条。
- 内部数值仍可在调试区查看，但不作为主体体验。
- 亲密度/关系只产生正向反馈，不惩罚用户不互动。
- 设置窗口有主题管理区域，展示 renderer、health、source/license、能力和 routine 摘要。
- P0 能力不回退：attention、drag/drop、lifeRoutineScheduler、Live2D focus、资源缺失提示仍正常。

## 命令验收

```bash
npm run check:themes
npm run check:p1-runtime
npm run check:p1-behavior
npm run typecheck
npm run build
```

`check:themes` 不只检查 Live2D 资源存在性，也会校验 P1 主题契约：互动入口、互动 cooldown、作息四段、时间格式、routine 动作映射和 source/license。
`check:p1-runtime` 会模拟 routine 关闭、拖拽打断、夜间安静、长时间无交互和 routine cooldown，防止作息调度器回退。
`check:p1-behavior` 会模拟 attention、点击、主题互动、拖拽释放、睡眠/唤醒、routine 触发和关系文案，防止行为状态机回退。

## 手工验收

- 切换不同主题后，右键菜单的互动入口随主题变化。
- 对支持轻互动的主题，点击互动项后宠物播放对应动作并显示短气泡。
- 关闭主动 routine 后等待测试阈值，不触发自发生活片段。
- 开启主动 routine 后，将 `idleLong.afterMs` 调短，宠物会主动进入主题配置的生活片段。
- 安静模式下，routine 触发更少，气泡更克制。
- 活跃模式下，routine 触发更积极，但仍不会连续刷屏。
- 夜间时间段中，宠物进入安静/睡眠类表现，而不是活跃打扰。
- 设置窗口主题管理能看出内置 Live2D 预设的 source/license 与资源健康状态。
- Live2D 资源缺失时，设置窗口显示资源异常，桌宠区域显示资源提示而不是空白。

## P1 完成判定

- 用户能通过主题能力获得不同宠物的不同互动入口。
- 用户能控制宠物主动程度。
- 宠物会主动生活，但不会制造负担。
- 状态表达从“数值养成”转向“自然陪伴”。
- 主题管理能解释当前主题为什么能用、缺什么、支持什么。

不要求 P1 完成：

- 真实 AI 对话。
- 屏幕感知。
- 文件读取。
- 主题市场。
- 外部 zip 导入。
- 复杂成长系统或小游戏。
