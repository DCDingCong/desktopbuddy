# Desktop Buddy 技术架构文档

## 1. 目标

本文定义 Desktop Buddy 从当前 Electron demo 演进到 Live2D AI 桌宠时的技术边界。核心原则是：桌面窗口、渲染、主题、状态、AI、插件事件各自解耦，任何一层升级时不要求重写整套应用。

当前主链路已经切到 Live2D-first。应用维护窗口、主题规范、行为事件、设置、作息调度和调试能力；宠物形象、动作差异和作息表现由主题包声明。旧 CSS/SVG 小猫原型不再作为运行时维护面，仅在历史文档中保留背景说明。

## 2. 总体分层

```text
Electron Main
  - 桌面窗口生命周期
  - 托盘、右键菜单、原生菜单
  - 本地设置和宠物状态持久化
  - 主题包加载和校验
  - AI 服务、插件 API、权限网关

Preload Bridge
  - 暴露受控 IPC API
  - 隔离 renderer 与 Node/Electron 能力
  - 统一事件订阅与取消订阅

React Renderer
  - 桌宠界面和设置窗口
  - Live2D 画布容器
  - 状态气泡、轻交互按钮、反馈动画
  - 不直接访问文件系统、系统命令或 AI key

Live2D Renderer
  - 加载 model3.json 和关联资源
  - 播放 motion/expression/parameter
  - 提供动作完成事件和降级反馈

Behavior Engine
  - 接收用户、作息、系统、AI、插件事件
  - 输出通用行为语义
  - 处理优先级、打断、恢复和冷却

Theme System
  - 管理宠物主题包
  - 把通用行为语义映射到具体 Live2D 动作
  - 声明能力、交互入口、作息策略和降级规则

AI Module
  - 可选启用
  - 处理对话、上下文、记忆、屏幕感知和工具调用
  - 所有敏感能力经过权限与确认

Plugin/Event API
  - 为外部脚本、任务、Agent、MCP 预留事件入口
  - 只能发送受控事件，不能直接操控 Electron/Node 权限
```

## 3. Electron 主进程边界

主进程负责所有原生桌面能力。Renderer 不应直接拥有系统级权限。

主进程职责：

- 创建宠物窗口：透明、无边框、置顶、跳过任务栏、可拖拽、默认右下角。
- 创建设置窗口：普通工具窗口，不跟随宠物缩放，不遮挡宠物精确调参。
- 管理托盘：显示/隐藏、重置位置、打开设置、退出。
- 管理右键菜单：按当前主题能力动态显示交互入口。
- 保存本地设置：宠物主题、窗口位置、大小、透明度、偏好、权限开关。
- 加载主题包：读取 manifest，校验资源，生成主题能力表。
- 聚合状态事件：用户交互、作息调度、AI 状态、插件事件。
- 权限网关：屏幕感知、文件读取、工具调用、联网能力必须经过主进程授权。

主进程不负责：

- 直接写 UI 交互细节。
- 直接决定 Live2D motion 资源名。
- 在未授权时读取屏幕、文件或网络上下文。
- 把 AI key、敏感路径、命令输出透传给 renderer。

## 4. React 渲染层边界

React 渲染层负责用户可见界面和轻量交互编排。

宠物窗口职责：

- 渲染 Live2D 容器、资源缺失提示或后续主题提供的静态降级预览。
- 展示气泡、状态提示、快捷动作按钮。
- 捕获点击、悬停、拖拽开始、拖拽结束等 UI 事件。
- 根据主进程推送的行为状态展示反馈。

设置窗口职责：

- 主题选择、大小、透明度、位置偏好。
- AI 权限开关、记忆开关、屏幕感知开关。
- 插件/API 开关和访问令牌管理。
- 主题包导入、校验结果和降级提示。

React 渲染层不负责：

- 直接读写主题文件。
- 直接执行系统命令。
- 直接持久化敏感设置。
- 直接调用 AI provider。

## 5. Live2D 渲染器边界

Live2D 渲染器是独立适配层。它接收已经解析过的动作指令，不理解产品语义。

输入：

- model3 资源路径。
- motion 名称或 motion 分组。
- expression 名称。
- parameter patch，例如视线、呼吸强度、透明度。
- playback policy，例如是否可打断、是否循环、淡入淡出时间。

输出：

- ready：模型加载完成。
- motionStart：动作开始。
- motionEnd：动作结束。
- motionMissing：动作缺失。
- renderError：渲染失败。

渲染器不负责：

- 选择宠物当前该做什么。
- 解释用户意图。
- 调用 AI。
- 读取主题包以外的任意文件。

## 6. 宠物主题系统边界

主题是完整宠物包，不是换色方案。主题系统负责把统一行为语义映射到不同宠物自己的表现方式。

主题系统职责：

- 扫描内置主题和用户导入主题。
- 校验 `theme.json`、Live2D 资源和动作映射。
- 暴露主题元数据、能力声明、交互入口。
- 根据状态机输出找到可播放的 motion/expression。
- 提供降级链，例如 `touchReaction.rubHead` 缺失时退回 `touchReaction.default`，再退回 `idleMotion.default`。

主题系统不负责：

- 执行窗口移动。
- 保存用户设置。
- 生成 AI 回复。
- 改写模型资源。

## 7. 行为状态机边界

行为状态机是“宠物看起来活着”的核心。它不绑定猫、人、植物或具体动作名，只输出通用行为。

输入事件：

- 用户事件：点击、摸摸、拖拽、呼唤、右键交互。
- 环境事件：时间段、空闲时长、鼠标靠近、工作节奏。
- AI 事件：思考中、需要确认、回答完成、出错。
- 插件事件：任务开始、进度变化、成功、失败、等待用户。
- 系统事件：窗口显示、隐藏、主题切换、资源加载失败。

输出语义：

- `idleMotion`
- `attention`
- `touchReaction`
- `dragReaction`
- `dropReaction`
- `lifeRoutine`
- `optionalCare`
- `aiThinking`
- `aiSpeaking`
- `aiNeedConfirm`
- `aiSuccess`
- `aiError`
- `pluginNotify`

状态机不输出 Live2D 文件名，只输出语义和强度。

## 8. 设置存储边界

设置分为普通设置、主题设置、权限设置和运行态缓存。

普通设置：

- 当前主题 id。
- 宠物窗口位置、大小、透明度。
- 是否置顶、是否跳过任务栏、是否启动时显示。
- 交互偏好，例如是否显示气泡、是否启用悬停关注。

主题设置：

- 当前主题的用户偏好。
- 主题私有配置，例如声音开关、默认姿态、交互入口排序。

权限设置：

- AI provider 是否启用。
- 屏幕感知是否启用。
- 文件访问范围。
- 工具调用确认策略。
- 长期记忆是否启用。

运行态缓存：

- 最近互动时间。
- 最近播放过的动作。
- 当前任务状态。
- 临时对话上下文。

敏感设置必须由主进程管理，renderer 只能通过受控 API 查询“是否已配置”“是否启用”。

## 9. AI 模块边界

AI 模块是渐进增强能力，不是桌宠运行的前提。

AI 模块职责：

- 提供对话入口。
- 组装可解释上下文：时间、宠物状态、最近互动、用户授权的屏幕片段。
- 读取和写入可关闭、可查看、可删除的记忆。
- 生成文本、气泡摘要、行为建议。
- 发起工具调用请求，但必须经过确认策略。

AI 模块不负责：

- 直接控制窗口和文件系统。
- 绕过权限读取屏幕内容。
- 直接决定具体 Live2D motion。
- 在气泡中显示敏感内容。

AI 输出应先转换为行为语义，例如“思考中”变成 `aiThinking`，“需要用户确认”变成 `aiNeedConfirm`，再交给主题映射层表现。

## 10. 插件事件 API 边界

插件事件 API 面向外部脚本、本地工具、AI agent、构建任务和 MCP。

P0/P1 预留本地事件通道，不急于开放完整插件市场。

建议事件结构：

```json
{
  "source": "local-script",
  "type": "task.success",
  "title": "构建完成",
  "message": "desktopbuddy build passed",
  "level": "success",
  "behavior": "aiSuccess",
  "ttlMs": 5000
}
```

事件 API 允许：

- 发送通知。
- 请求播放通用行为语义。
- 更新任务状态。
- 显示短气泡。

事件 API 不允许：

- 直接播放未声明资源路径。
- 直接执行系统命令。
- 读取用户文件。
- 读取屏幕。
- 绕过 AI 工具确认。

## 11. 推荐目录结构

```text
desktopbuddy/
  assets/
    icon.*
  docs/
    product.md
    technical-architecture.md
    pet-theme-spec.md
    behavior-state-machine.md
    ai-capability-design.md
  pets/
    builtin/
      hiyori-live2d/
        theme.json
        live2d/
          model.model3.json
          textures/
          motions/
          expressions/
        preview.png
  src/
    main/
      index.ts
      petState.ts
      store.ts
      tray.ts
      themeRegistry.ts
      behaviorEngine.ts
      ai/
      plugins/
    preload/
      index.ts
    renderer/
      App.tsx
      components/
      live2d/
      settings/
```

## 12. 演进路线

1. 已完成 Live2D-first 主链路：内置主题通过 `theme.json` 声明，运行时加载本地 Live2D 预设资源。
2. 已建立主题 registry、行为语义、attention、drag/drop、lifeRoutine 和作息调度。
3. P1 继续完善主题管理、互动冷却、低打扰作息设置和资源健康调试。
4. 下一阶段建立主题包导入和更完整的资源校验。
5. 建立 AI 入口，但默认关闭屏幕感知和工具调用。
6. 建立插件事件 API，用于任务状态可视化。
