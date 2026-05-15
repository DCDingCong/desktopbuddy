# Desktop Buddy

Windows 优先的 AI 时代桌面陪伴宠物 demo。当前版本已经切到 Live2D-first：内置主题通过 `pets/builtin/*/theme.json` 描述，运行时加载 `assets/live2d-presets/*` 中的 Cubism 4 样例资源，不再维护原生 CSS/SVG 小猫形象。

## 开发

```powershell
npm install
npm run fetch:live2d-presets
npm run dev
```

开发服务固定使用 `http://127.0.0.1:47137`。如果提示端口被占用，通常是已有一份 demo 还在后台运行：

```powershell
npm run dev:stop
npm run dev
```

## Live2D 预设

当前内置预设覆盖四类基础能力展示：

- `hiyori-live2d`：人类陪伴主题。
- `wanko-live2d`：动物伙伴主题。
- `rice-live2d`：植物/自然精灵主题。
- `mark-live2d`：特殊生命/物灵主题。
- `haru-live2d`：保留的 Live2D 验证主题。

这些资源来自 Live2D 官方 Cubism Web Samples 或既有样例链路。项目只维护主题 manifest、动作映射、作息规则和资源下载脚本；正式分发前需要再次确认 Live2D Sample Data Terms、Cubism Core/SDK License 与目标使用场景是否匹配。

```powershell
npm run check:themes
npm run check:p1
npm run check:p1-runtime
npm run check:p1-behavior
```

## 设置

点击桌宠旁的齿轮按钮或托盘/右键菜单可打开独立设置窗口。当前支持大小、透明度、主题切换、陪伴节奏、安静时段、气泡开关和主题调试信息。

## 构建

```powershell
npm run typecheck
npm run build
```

## 文档

- 产品文档：[docs/product.md](docs/product.md)
- 技术架构文档：[docs/technical-architecture.md](docs/technical-architecture.md)
- 宠物主题规范：[docs/pet-theme-spec.md](docs/pet-theme-spec.md)
- 行为状态机文档：[docs/behavior-state-machine.md](docs/behavior-state-machine.md)
- AI 能力设计文档：[docs/ai-capability-design.md](docs/ai-capability-design.md)
- P0 实施拆解：[docs/p0-live2d-theme-implementation-plan.md](docs/p0-live2d-theme-implementation-plan.md)
- P1 互动闭环实施拆解：[docs/p1-interaction-loop-implementation-plan.md](docs/p1-interaction-loop-implementation-plan.md)
- P1 完成度审计：[docs/p1-completion-audit.md](docs/p1-completion-audit.md)
- P2/P3 竞品能力混合优先级：[docs/p2-ai-implementation-plan.md](docs/p2-ai-implementation-plan.md)
