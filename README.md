# Desktop Buddy

Windows 优先的 AI 时代桌面陪伴宠物。支持 Live2D 和静态图片两种渲染模式，具备物理引擎、AI 对话、本地事件 API、一键生成主题等能力。

## 功能概览

- **Live2D 桌宠**：5 个内置主题（人类/动物/植物/物灵/验证），支持 Cubism 4 模型
- **静态图片主题**：支持自定义 PNG/JPG 图片，AI 分析后自动生成 33 帧动画
- **桌面物理感**：重力弹跳、边缘弹簧吸附、呼吸浮动、惯性抛掷
- **AI 陪伴**：支持 OpenAI-compatible 和 Ollama 本地模型，屏幕选区问答、文件摘要
- **情境感知**：自动识别 30+ 应用的友好名称，AI 上下文包含当前窗口信息
- **本地事件 API**：CLI/脚本可触发表达（构建成功、测试失败等），带认证 token
- **通知历史**：200 条持久化记录，重启不丢失
- **低打扰设计**：安静时段、互动冷却、优先级通知队列

## 开发

```powershell
npm install
npm run fetch:live2d-presets
npm run dev
```

开发服务固定使用 `http://127.0.0.1:47137`。端口被占用时：

```powershell
npm run dev:stop
npm run dev
```

## 内置主题

| 主题 ID | 类型 | 说明 |
|---------|------|------|
| `hiyori-live2d` | 人类 | 人类陪伴主题 |
| `wanko-live2d` | 动物 | 动物伙伴主题 |
| `rice-live2d` | 植物 | 自然精灵主题 |
| `mark-live2d` | 物灵 | 特殊生命主题 |
| `haru-live2d` | 人类 | Live2D 验证主题 |

资源来自 Live2D 官方 Cubism Web Samples。正式分发前需确认 Live2D Sample Data Terms 和 Cubism Core/SDK License。

## 设置

点击桌宠旁的齿轮按钮或托盘/右键菜单打开设置窗口，支持：

- 大小、透明度、显示位置
- 主题切换、导入、AI 一键生成
- AI provider 配置（OpenAI-compatible / Ollama 本地模型）
- 陪伴节奏、安静时段、气泡开关
- 全局快捷键（默认 Ctrl+Alt+B）
- 通知历史查看

## AI 配置

### OpenAI-compatible（如 DeepSeek）

1. 设置 → 服务模式 → 自定义智能服务
2. 填入服务地址、模型名称、访问密钥
3. 可选：开启视觉能力用于屏幕选区问答

### Ollama 本地模型

1. 安装 [Ollama](https://ollama.ai) 并拉取模型（如 `ollama pull llama3`）
2. 设置 → 服务模式 → 本地 Ollama
3. 服务地址默认 `http://localhost:11434/v1`，填入模型名称
4. 不需要 API key

### 对话记忆轮数

可在设置中调整（4-50 轮），默认 10 轮。

## AI 一键生成主题

1. 设置 → 角色区域 → AI 一键生成主题
2. 选择一张 PNG/JPG/WebP 图片（限 5MB）
3. AI 分析角色类型和主色调
4. 自动生成 33 帧动画（待机 7 帧循环、触摸 3 帧、拖拽 3 帧、犯困 3 帧等）
5. 自动导入并切换到新主题

## 本地事件 API

桌宠运行时提供本地 HTTP 事件 API，可由 CI/CD、构建脚本或 AI agent 触发。

```powershell
# 使用 CLI（需桌宠运行）
desktopbuddy event --kind taskSuccess --message "Build completed"
desktopbuddy event --kind taskError --message "Tests failed"
desktopbuddy event --kind waitingUser --message "需要确认部署"
```

支持的事件类型：`notify`、`taskStart`、`taskSuccess`、`taskError`、`waitingUser`

API 端口和认证 token 通过环境变量 `DESKTOP_BUDDY_EVENT_PORT` 和 `DESKTOP_BUDDY_EVENT_TOKEN` 自动设置。

## 验证

```powershell
npm run typecheck          # TypeScript 类型检查
npm run build              # 构建主进程 + 渲染进程
npm run check:themes       # 主题完整性校验
npm run check:p1           # P1 行为回归（主题 + 运行时 + 行为）
```

## 构建

```powershell
npm run typecheck
npm run build
```

## 项目结构

```
src/
  main/           Electron 主进程
    index.ts              应用入口、IPC handlers
    themeRegistry.ts      主题加载/校验/导入
    themeGenerator.ts     AI 主题生成
    aiOrchestrator.ts     AI 对话编排
    aiProviderRegistry.ts Provider 注册（OpenAI/Ollama/mock）
    aiConfigStore.ts      AI 配置持久化
    behaviorEngine.ts     行为状态机
    physicsAnimator.ts    物理引擎（重力/弹簧/呼吸）
    notificationHistory.ts 通知历史持久化
    localEventServer.ts   本地事件 HTTP API
    activeWindowService.ts 窗口感知
    petNotificationQueue.ts 通知队列
  renderer/        渲染进程
    App.tsx               所有视图（桌宠/设置/AI聊天/快捷菜单/选区）
    StaticImagePetRenderer.tsx  静态图片渲染器（帧循环/光标跟随/呼吸）
    canvasTransformer.ts  Canvas 图像变换
    desktopPetApi.ts      预览模式 API
    styles.css            全局样式
  preload/         预加载脚本
  shared/          共享类型定义
pets/builtin/      内置主题
scripts/           构建/验证/CLI 脚本
docs/              产品/技术文档
```

## 文档

- [产品文档](docs/product.md)
- [技术架构](docs/technical-architecture.md)
- [主题规范](docs/pet-theme-spec.md)
- [行为状态机](docs/behavior-state-machine.md)
- [AI 能力设计](docs/ai-capability-design.md)
- [P1 完成度审计](docs/p1-completion-audit.md)
- [P2/P3 实施计划](docs/p2-ai-implementation-plan.md)
