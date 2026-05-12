# Desktop Buddy

Windows 优先的 AI 时代陪伴型桌宠 demo。当前版本以写实风小猫为基础，验证透明置顶桌面窗口、拖拽、点击反馈、右键菜单、托盘驻留、宠物更换和基础设置能力。

## 开发

```powershell
npm install
npm run dev
```

开发服务固定使用 `http://127.0.0.1:47137`，避免占用常见的 Vite 默认端口。

如果提示端口已被占用，通常是已有一份 demo 还在后台运行：

```powershell
npm run dev:stop
npm run dev
```

## 设置

鼠标悬停小宠物，点击齿轮按钮打开独立设置窗口。当前支持调整大小、透明度和更换宠物，设置会自动保存。

当前宠物是写实风小猫，内置银虎斑猫、奶油白猫、烟灰猫和橘白猫四种宠物预设。

当前宠物预设已经按内置主题加载，主题配置位于 `pets/builtin/*/theme.json`。

## Live2D Spike

设置窗口里可以打开独立的 Live2D Spike 窗口，用于验证 Electron 透明窗口里的 Live2D 渲染、缩放和 motion 播放。

Spike 需要本地放置 Cubism Core 和样例模型；资源结构见 [assets/live2d-spike/README.md](assets/live2d-spike/README.md)。资源缺失时会显示占位提示，不影响当前 CSS/SVG 桌宠。

也可以直接运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/fetch-live2d-spike-assets.ps1
```

如果 Electron 二进制下载失败，可以运行：

```powershell
npm run install:electron-cn
```

## 构建

```powershell
npm run build
```

## 图标

应用图标资源位于 `assets/`。如果需要重新生成 `.ico` 和不同尺寸的 `.png`：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/generate-icon.ps1
```

## 文档

- 产品文档：[docs/product.md](docs/product.md)
- 技术架构文档：[docs/technical-architecture.md](docs/technical-architecture.md)
- 宠物主题规范：[docs/pet-theme-spec.md](docs/pet-theme-spec.md)
- 行为状态机文档：[docs/behavior-state-machine.md](docs/behavior-state-machine.md)
- AI 能力设计文档：[docs/ai-capability-design.md](docs/ai-capability-design.md)
- P0 实施拆解文档：[docs/p0-live2d-theme-implementation-plan.md](docs/p0-live2d-theme-implementation-plan.md)
