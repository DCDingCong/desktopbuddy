# P0 Live2D 主题系统验收清单

## 目标

P0 的收口目标是验证主题链路已经可持续开发：`theme.json -> themeRegistry -> behaviorEngine -> resolved motion/expression -> Live2D renderer -> resource placeholder/debug/settings persistence`。本阶段不做外部主题导入、AI provider、主题市场和插件沙箱。

## 必须通过

- 内置主题都以 `pets/builtin/*/theme.json` 作为唯一主题入口。
- 内置主题不再维护原生 CSS/SVG 小猫；默认主题是 `hiyori-live2d`。
- 主题覆盖基础形态：`hiyori-live2d` 人类、`wanko-live2d` 动物、`rice-live2d` 植物/自然精灵、`mark-live2d` 特殊生命，`haru-live2d` 保留为 Live2D 验证主题。
- 设置窗口主题列表来自 `window.desktopPet.listThemes()`，不是渲染层硬编码预设。
- 点击、拖拽、松手、睡觉/叫醒等外部 `PetAction` 继续可用，但内部输出 `idleMotion`、`touchReaction`、`dragReaction`、`dropReaction`、`lifeRoutine` 等行为语义。
- `themeRegistry.resolveBehavior()` 负责把行为语义解析成当前主题的 motion / expression。
- Live2D 资源缺失、motion 不存在或 expression 不存在时，设置调试区或校验脚本必须能看到明确原因。
- Live2D 渲染失败时桌宠区域不能空白，应显示明确资源提示，不再降级到原生小猫。
- 鼠标进入/移动/离开宠物命中区域时触发 `attention` 语义；Live2D 使用 `focus()`。
- 主题包能声明自己的 `routine.segments`，应用只调度基础时间事件，不硬编码猫、人物或植物的生活片段。
- 长时间无交互、早晨、夜间等作息事件统一派发为 `lifeRoutine.<segmentId>`，并能被点击、拖拽、右键交互打断。
- 右键菜单尊重主题能力声明和 `interactions` 配置。
- 设置窗口独立于桌宠窗口打开，调整大小和透明度时不遮挡宠物，也不跟随宠物窗口缩放。

## 命令验收

```bash
npm run check:themes
npm run typecheck
npm run build
```

`npm run check:themes` 应输出 5 个 ready 主题：

- `hiyori-live2d`
- `wanko-live2d`
- `rice-live2d`
- `mark-live2d`
- `haru-live2d`

## 手工验收

- 启动开发环境后，透明无边框桌宠窗口出现在桌面，托盘图标正常显示。
- 切换不同 Live2D 主题后，模型、点击反馈、拖拽反馈、释放反馈和作息反馈仍正常。
- 设置窗口主题调试区显示当前 theme id、renderer、behavior、motion、expression、assets、available motion/expression 数量。
- 设置窗口主题调试区显示 attention、routine、资源来源和许可摘要。
- 删除或移动 Live2D core/model 资源后，主题校验应报告 `missing-assets`，桌宠区域显示资源提示而不是空白。

## P0 后不做

- 不接外部 zip/文件夹主题导入。
- 不实现主题签名、路径沙箱和主题市场。
- 不接 AI provider、屏幕感知、工具调用确认。
