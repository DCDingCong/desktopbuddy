# Live2D Spike Assets

P0 的 Live2D Spike 使用本地资源验证 Electron 透明窗口内的 Live2D 渲染能力。

可以直接运行脚本下载 P0.5 使用的 Cubism Core 和 Haru 样例模型：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/fetch-live2d-spike-assets.ps1
```

请把资源放成下面的结构：

```text
assets/live2d-spike/
  live2dcubismcore.min.js
  model/
    model.model3.json
    textures/
    motions/
    expressions/
```

`live2dcubismcore.min.js` 需要从 Live2D 官方 Cubism SDK for Web 获取。没有这些资源时，Spike 页面会显示占位提示，不影响当前 CSS/SVG 桌宠。

当前脚本使用：

- Cubism Core: `https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js`
- Haru sample: `https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/haru/haru_greeter_t03.model3.json`

Haru/Shizuku 样例模型遵守 Live2D Free Material License；本项目仅用于本地 Spike 验证。
