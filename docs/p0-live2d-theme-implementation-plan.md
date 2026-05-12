# P0 Live2D 主题系统实施拆解文档

## 1. 阶段目标

P0 的目标是把 Desktop Buddy 的主链路从“硬编码小猫 demo”升级为“主题驱动 + 行为语义驱动”的架构骨架。

本阶段不追求完整 Live2D 产品化，也不做外部主题导入和 AI 能力。重点是让下面这条链路成立：

```text
内置 theme.json
  -> 主题 Registry 加载与校验
  -> 设置窗口按主题列表切换宠物
  -> 用户动作进入行为状态机
  -> 输出通用行为语义
  -> prototype renderer 临时映射为 CSS/SVG 小猫动画
  -> Live2D Spike 独立验证真实模型加载
```

## 2. 需要新增的内容

- `src/shared/types.ts`：统一声明 `PetStats`、`PetSettings`、`PetAction`、行为语义、视觉状态、主题 manifest 和主题 summary。
- `src/main/themeRegistry.ts`：加载 `pets/builtin/*/theme.json`，提供主题列表、主题查询、主题 id 归一化和行为映射解析。
- `src/main/behaviorEngine.ts`：把现有 `pet/feed/play/sleep-toggle/wake/drag-start/drag-end` 转换为 `idleMotion/touchReaction/dragReaction/dropReaction/lifeRoutine/optionalCare`。
- `pets/builtin/<theme-id>/theme.json`：四只内置猫的主题配置，保留现有 id。
- `src/renderer/live2d/Live2DSpike.tsx`：独立 Live2D 验证入口，用于检查透明窗口里的 Pixi + Live2D 基础能力。
- `assets/live2d-spike/README.md`：说明 Cubism Core 和样例模型应放置的位置。

## 3. 需要保留的内容

- 当前 CSS/SVG 小猫绘制继续保留，作为 `prototypeSvg` renderer。
- 当前四只猫的外观色彩继续保留，但来源从 `App.tsx` 硬编码迁移到主题 manifest。
- 当前右键菜单、托盘、拖拽、隐藏/显示、重置位置和独立设置窗口行为保持稳定。
- `PetAction` 的外部调用名保留，避免 renderer、preload、主进程一次性大改。
- 本地设置继续使用 `pet` 字段保存当前主题 id，旧 `theme` 字段继续兼容迁移。

## 4. 第一阶段开发任务

1. 抽出共享类型层，移除 main/renderer 各自重复定义的类型。
2. 为四只内置小猫创建 `theme.json` 风格配置。
3. 实现只读主题 Registry，读取内置主题并在异常时回退到默认主题。
4. 给 preload API 增加 `listThemes()`。
5. 设置窗口从主进程拉取主题列表，不再维护本地 `petPresets`。
6. 实现行为状态机骨架，把旧 mode 改成 `behaviorIntent + visualState`。
7. renderer 继续使用 CSS class，但使用 `visualState` 作为临时视觉映射。
8. 增加 Live2D Spike 入口，资源不存在时展示清晰占位提示。
9. 安装 `pixi.js@6` 和 `pixi-live2d-display@0.4.x`，不影响默认桌宠渲染。

## 5. 第一阶段验收标准

- `npm run typecheck` 通过。
- `npm run build` 通过。
- 设置窗口能列出四只内置主题，切换后仍改变小猫外观。
- 重启后当前主题、大小和透明度仍能恢复。
- 点击、拖拽、松手、喂食、玩耍、睡觉/叫醒仍有反馈。
- 内部状态不再依赖旧 `idle/happy/sleepy/dragging/sleeping` 作为业务状态，而是使用通用行为语义。
- CSS/SVG 小猫作为 prototype fallback 正常显示。
- dev-only Live2D Spike 可以打开；缺少模型资源时不崩溃，并提示需要放置 Cubism Core 和样例模型。
- 右键菜单、托盘、隐藏/显示、重置位置不回退。

## 6. 非 P0 范围

- 不做外部主题导入。
- 不做主题包签名、市场、zip 解压和安全扫描。
- 不接 AI provider。
- 不做屏幕感知、文件读取、工具调用。
- 不要求 Live2D Spike 成为默认宠物渲染方式。
- 不重做当前小猫美术。

