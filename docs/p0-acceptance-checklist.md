# P0 Live2D 主题系统验收清单

## 目标

P0 收口目标是验证主题链路已经可持续开发：`theme.json -> themeRegistry -> behaviorEngine -> resolved motion/expression -> renderer -> fallback/debug/settings persistence`。本阶段不做外部主题导入、AI provider、主题市场和插件沙箱。

## 必须通过

- 内置主题都以 `pets/builtin/*/theme.json` 作为唯一主题入口。
- 设置窗口的宠物列表来自 `window.desktopPet.listThemes()`，而不是渲染层硬编码预设。
- 点击、拖拽、松手、睡觉/叫醒等外部 `PetAction` 继续可用，但内部输出 `idleMotion`、`touchReaction`、`dragReaction`、`dropReaction`、`lifeRoutine` 等行为语义。
- `themeRegistry.resolveBehavior()` 负责把行为语义解析成主题 motion / expression，renderer 不再自行猜测动作名称。
- Live2D 主题资源缺失、motion 不存在或 expression 不存在时，必须能在设置调试区或校验脚本中看到明确原因。
- Live2D 渲染失败时桌宠区域不能空白，应降级到 prototype renderer 或显示明确提示。
- 右键菜单尊重主题能力声明：不支持 `feed` 的主题不展示喂食，支持 `lifeRoutine` 的主题才展示睡觉/叫醒。
- 设置窗口独立于桌宠窗口打开，调整大小和透明度时不遮挡宠物，也不跟随宠物窗口缩放。

## 命令验收

```bash
npm run check:themes
npm run typecheck
npm run build
```

`npm run check:themes` 应输出 5 个 ready 主题：

- `silver-tabby-cat`
- `cream-cat`
- `smoke-cat`
- `orange-white-cat`
- `haru-live2d`

## 手工验收

- 启动开发环境后，透明无边框桌宠窗口出现在桌面，托盘图标正常显示。
- 选择四个 CSS 小猫主题时，外观切换、点击反馈、拖拽反馈、睡觉/叫醒仍然正常。
- 选择 `Haru Live2D` 时，模型能显示，点击播放 `Tap`，待机/休息映射到 `Idle`。
- 设置窗口的主题调试区域显示当前 theme id、renderer、behavior、motion、expression、assets、available motion/expression 数量。
- 把 Live2D 透明度调低时能看出窗口透明度影响；点击“Live2D 推荐显示”后恢复到更适合验证的显示效果。
- 删除或移动 Live2D core/model 资源后，主题校验应报告 `missing-assets`，桌宠不能只剩空白。

## P0 后不做

- 不接外部 zip/文件夹主题导入。
- 不实现主题签名、路径沙箱和主题市场。
- 不接 AI provider、屏幕感知、工具调用确认。
- 不替换 prototypeSvg，它继续作为内置 fallback renderer。
