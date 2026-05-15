# Desktop Buddy 宠物主题规范

## 1. 定义

宠物主题是一个完整宠物包，用于描述一个桌宠的资源、能力、动作映射、作息策略、互动入口和降级规则。

主题不是简单换色。猫、人物、植物、物件精灵都可以是主题。应用只理解通用行为语义，主题负责把这些语义翻译成自己的 Live2D 动作和表情。

## 2. 设计目标

- 同一套行为状态机兼容不同外观和物种。
- 不同宠物可以拥有不同动作、作息和互动入口。
- 缺失动作时可以稳定降级。
- 第三方主题包可被校验、预览、导入和禁用。
- Live2D 是正式目标；静态图只作为主题包声明的资源缺失降级方案，应用不再维护内置宠物渲染器。

## 3. 目录结构

推荐结构：

```text
my-pet-theme/
  theme.json
  preview.png
  README.md
  live2d/
    model.model3.json
    textures/
    physics.json
    pose.json
    motions/
      idle_01.motion3.json
      touch_happy.motion3.json
      dragged.motion3.json
    expressions/
      exp_happy.exp3.json
      exp_sleepy.exp3.json
  fallback/
    static.png
    sprites/
  audio/
    tap.wav
  locales/
    zh-CN.json
    en-US.json
```

最小可用结构：

```text
my-pet-theme/
  theme.json
  preview.png
  live2d/
    model.model3.json
```

## 4. theme.json 顶层字段

```json
{
  "schemaVersion": 1,
  "id": "hiyori-live2d",
  "displayName": "Hiyori",
  "version": "0.1.0",
  "author": "Desktop Buddy",
  "type": "animal",
  "renderer": "live2d",
  "description": "一个适合验证桌面陪伴、动作映射和作息反馈的 Live2D 人物预设。",
  "source": {},
  "model": {},
  "layout": {},
  "capabilities": {},
  "motions": {},
  "expressions": {},
  "parameters": {},
  "interactions": [],
  "routine": {},
  "ai": {},
  "fallback": {},
  "permissions": {}
}
```

字段说明：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `schemaVersion` | 是 | 主题规范版本，当前为 `1`。 |
| `id` | 是 | 全局唯一 id，只允许小写字母、数字、短横线。 |
| `displayName` | 是 | 设置界面展示名。 |
| `version` | 是 | 主题版本，建议使用 semver。 |
| `author` | 否 | 作者或来源。 |
| `type` | 是 | `animal`、`human`、`plant`、`objectSpirit`、`abstract`。 |
| `renderer` | 是 | `live2d`、`staticImage`。正式主题应使用 `live2d`。 |
| `description` | 否 | 简短描述。 |
| `source` | 否 | 第三方/官方样例资源来源、许可证和链接。 |
| `model` | 是 | 模型资源声明。 |
| `layout` | 否 | 默认尺寸、锚点、命中区域。 |
| `capabilities` | 是 | 行为能力声明。 |
| `motions` | 是 | 通用行为到 motion 的映射。 |
| `expressions` | 否 | 通用情绪到 expression 的映射。 |
| `parameters` | 否 | 视线、呼吸等参数映射。 |
| `interactions` | 否 | 互动入口声明。 |
| `routine` | 否 | 作息策略。 |
| `ai` | 否 | AI 表达能力声明。 |
| `fallback` | 是 | 缺失资源或能力时的降级规则。 |
| `permissions` | 否 | 主题额外能力声明，不等同于用户授权。 |

## 5. 模型资源

主题可以引用官方样例、开源模型或本地预设资源。应用不维护模型美术本身，只维护 manifest、校验、渲染和降级链。

```json
{
  "source": {
    "type": "official-sample",
    "url": "https://www.live2d.com/en/learn/sample/",
    "license": "Live2D Sample Data Terms"
  }
}
```

```json
{
  "model": {
    "model3": "live2d/model.model3.json",
    "preview": "preview.png",
    "hitAreas": {
      "head": "Head",
      "body": "Body",
      "hand": "Hand"
    }
  }
}
```

规则：

- 所有路径必须是主题包内相对路径。
- 不允许 `..` 跳出主题目录。
- 不允许远程 URL 作为模型资源路径。
- `model3` 缺失时，主题不可作为 Live2D 主题启用。
- `preview` 用于设置窗口和主题管理，不参与运行时动作。

## 6. 布局配置

```json
{
  "layout": {
    "defaultSize": 100,
    "minSize": 35,
    "maxSize": 160,
    "anchor": "bottomCenter",
    "safePadding": {
      "left": 8,
      "right": 8,
      "top": 8,
      "bottom": 8
    },
    "dragHandle": "model",
    "preferredDock": "bottomRight"
  }
}
```

规则：

- `minSize` 可以比当前 demo 更小，但不能导致命中区域不可用。
- `anchor` 决定缩放时宠物相对窗口的固定点。
- 设置窗口不使用主题布局，避免调参时跟随宠物变动。

## 7. 能力声明

能力声明用于告诉应用：这个宠物支持哪些通用行为。

```json
{
  "capabilities": {
    "idleMotion": true,
    "attention": true,
    "touchReaction": true,
    "dragReaction": true,
    "lifeRoutine": true,
    "ambientMood": true,
    "optionalCare": ["feed", "play", "rest"],
    "aiExpression": true,
    "lookAtCursor": true,
    "audioFeedback": false
  }
}
```

标准能力：

| 能力 | 说明 |
| --- | --- |
| `idleMotion` | 待机、呼吸、眨眼、轻微动作。 |
| `attention` | 鼠标靠近、用户呼唤、任务提醒时的注意力反馈。 |
| `touchReaction` | 点击、摸摸、命中区域交互反馈。 |
| `dragReaction` | 拖拽开始、拖拽中、释放后的反馈。 |
| `lifeRoutine` | 宠物自己的作息片段。 |
| `ambientMood` | 安静、专注、困倦、好奇等环境心情。 |
| `optionalCare` | 弱养成入口，例如喂食、浇水、玩耍、休息。 |
| `aiExpression` | AI 思考、说话、确认、完成、出错的表现。 |
| `lookAtCursor` | 是否支持视线或朝向跟随鼠标。 |
| `audioFeedback` | 是否包含声音反馈。 |

## 8. Motion 映射

`motions` 把通用行为语义映射到 Live2D motion 名称或分组。

```json
{
  "motions": {
    "idleMotion": {
      "default": ["idle_01", "idle_02"],
      "sleepy": "idle_sleepy",
      "focused": "idle_quiet"
    },
    "attention": {
      "cursorNear": "look_cursor",
      "called": "look_up",
      "taskNotify": "notice"
    },
    "touchReaction": {
      "default": "touch_happy",
      "head": "rub_head",
      "body": "tap_body"
    },
    "dragReaction": {
      "start": "drag_start",
      "holding": "drag_holding",
      "drop": "drop_soft"
    },
    "lifeRoutine": {
      "morning": "wake",
      "focusTime": "quiet_companion",
      "idleLong": ["nap", "stretch", "look_around"],
      "night": "sleep"
    },
    "optionalCare": {
      "feed": "sniff_food",
      "play": "play_light",
      "rest": "curl_up"
    },
    "aiExpression": {
      "thinking": "think",
      "speaking": "talk",
      "needConfirm": "question",
      "success": "happy",
      "error": "confused"
    }
  }
}
```

规则：

- 映射值可以是字符串或字符串数组。
- 数组表示候选动作，由行为引擎或主题系统按权重、冷却、随机策略选择。
- motion 名称必须能在 `model3.json` 的 motions 里找到，或由主题 registry 建立别名。
- 主题不应把 `touchReaction` 映射为“扣分”“惩罚”等高压反馈。

## 9. Expression 映射

```json
{
  "expressions": {
    "neutral": "exp_neutral",
    "happy": "exp_happy",
    "sleepy": "exp_sleepy",
    "focused": "exp_focus",
    "curious": "exp_curious",
    "thinking": "exp_thinking",
    "error": "exp_confused"
  }
}
```

规则：

- expression 是对 motion 的补充，不应承载完整行为。
- expression 缺失时可以只播放 motion。
- AI 状态优先使用短暂 expression，不应长时间覆盖宠物自己的作息表情。

## 10. Parameter 映射

```json
{
  "parameters": {
    "lookX": "ParamEyeBallX",
    "lookY": "ParamEyeBallY",
    "bodyAngleX": "ParamAngleX",
    "bodyAngleY": "ParamAngleY",
    "breath": "ParamBreath",
    "opacity": "ParamOpacity"
  }
}
```

规则：

- 参数映射是可选能力。
- `lookAtCursor` 需要至少声明视线或身体朝向参数。
- 参数值由渲染器限制范围，主题不能要求越界数值。

## 11. 互动入口

```json
{
  "interactions": [
    {
      "id": "touch",
      "label": "摸摸",
      "behavior": "touchReaction",
      "enabledWhen": ["awake"],
      "cooldownMs": 800
    },
    {
      "id": "water",
      "label": "浇水",
      "behavior": "optionalCare.water",
      "enabledWhen": ["plant"],
      "cooldownMs": 30000
    }
  ]
}
```

规则：

- 互动入口按能力动态显示。
- `label` 用于 UI，`behavior` 仍是通用语义。
- 不同宠物可以完全不提供喂食、玩耍、睡觉。
- 互动入口不应形成强制签到或惩罚循环。

## 12. 作息策略

```json
{
  "routine": {
    "timezoneMode": "system",
    "segments": [
      {
        "id": "morning",
        "from": "07:00",
        "to": "10:00",
        "behavior": "lifeRoutine.morning",
        "weight": 1
      },
      {
        "id": "focusTime",
        "when": "userActiveLong",
        "behavior": "lifeRoutine.focusTime",
        "weight": 1.2,
        "minQuietMs": 120000
      },
      {
        "id": "idleLong",
        "when": "noInteraction",
        "afterMs": 600000,
        "behavior": "lifeRoutine.idleLong",
        "weight": 1
      },
      {
        "id": "night",
        "from": "23:00",
        "to": "06:30",
        "behavior": "lifeRoutine.night",
        "weight": 1
      }
    ]
  }
}
```

规则：

- 作息是“宠物自己的生活”，不是惩罚用户。
- 作息动作应可被用户交互或重要 AI/插件事件短暂打断。
- 夜间行为默认更安静。
- 用户可以关闭或调低主动作息频率。

## 13. AI 表达声明

```json
{
  "ai": {
    "personaTags": ["quiet", "gentle", "curious"],
    "bubbleStyle": "short",
    "supportedBehaviors": [
      "aiThinking",
      "aiSpeaking",
      "aiNeedConfirm",
      "aiSuccess",
      "aiError"
    ],
    "maxBubbleLength": 80
  }
}
```

规则：

- 主题可以建议陪伴风格，但不能覆盖用户 AI 权限设置。
- 主题可以声明适合短气泡或安静模式。
- AI 生成内容不写入主题包。

## 14. 降级规则

```json
{
  "fallback": {
    "renderer": "staticImage",
    "staticImage": "fallback/static.png",
    "motion": {
      "touchReaction.head": "touchReaction.default",
      "touchReaction.default": "idleMotion.default",
      "aiExpression.error": "attention.taskNotify",
      "lifeRoutine.night": "idleMotion.sleepy"
    },
    "expression": {
      "thinking": "neutral",
      "error": "neutral"
    }
  }
}
```

规则：

- 每个主题必须提供可解释的降级路径。
- 降级最多追踪 3 层，避免循环。
- 如果 Live2D 渲染失败，可以使用静态预览图或明确的资源缺失提示；应用不再维护内置宠物绘制代码。
- 降级发生时设置窗口应显示原因，宠物窗口不应频繁弹错。

## 15. 权限声明

```json
{
  "permissions": {
    "network": false,
    "audio": true,
    "externalLinks": false,
    "screenAwareness": false
  }
}
```

规则：

- 主题权限只是“需要能力声明”，不是用户授权。
- 默认不允许主题联网。
- 主题包不能包含可执行脚本。
- 主题导入时必须校验路径、大小、资源类型和 manifest。

## 16. 完整示例

```json
{
  "schemaVersion": 1,
  "id": "hiyori-live2d",
  "displayName": "Hiyori",
  "version": "0.1.0",
  "author": "Desktop Buddy",
  "type": "animal",
  "renderer": "live2d",
  "description": "一个适合验证桌面陪伴、动作映射和作息反馈的 Live2D 人物预设。",
  "model": {
    "model3": "live2d/model.model3.json",
    "preview": "preview.png",
    "hitAreas": {
      "head": "Head",
      "body": "Body"
    }
  },
  "layout": {
    "defaultSize": 100,
    "minSize": 35,
    "maxSize": 160,
    "anchor": "bottomCenter",
    "preferredDock": "bottomRight"
  },
  "capabilities": {
    "idleMotion": true,
    "attention": true,
    "touchReaction": true,
    "dragReaction": true,
    "lifeRoutine": true,
    "ambientMood": true,
    "optionalCare": ["feed", "play", "rest"],
    "aiExpression": true,
    "lookAtCursor": true,
    "audioFeedback": false
  },
  "motions": {
    "idleMotion": {
      "default": ["idle_01", "idle_02"],
      "sleepy": "idle_sleepy"
    },
    "attention": {
      "cursorNear": "look_cursor",
      "called": "look_up"
    },
    "touchReaction": {
      "default": "touch_happy",
      "head": "rub_head"
    },
    "dragReaction": {
      "start": "drag_start",
      "holding": "drag_holding",
      "drop": "drop_soft"
    },
    "lifeRoutine": {
      "morning": "wake",
      "focusTime": "quiet_companion",
      "idleLong": ["nap", "stretch"],
      "night": "sleep"
    },
    "optionalCare": {
      "feed": "sniff_food",
      "play": "play_light",
      "rest": "curl_up"
    },
    "aiExpression": {
      "thinking": "think",
      "speaking": "talk",
      "needConfirm": "question",
      "success": "happy",
      "error": "confused"
    }
  },
  "expressions": {
    "neutral": "exp_neutral",
    "happy": "exp_happy",
    "sleepy": "exp_sleepy",
    "thinking": "exp_thinking"
  },
  "interactions": [
    {
      "id": "touch",
      "label": "摸摸",
      "behavior": "touchReaction",
      "enabledWhen": ["awake"],
      "cooldownMs": 800
    },
    {
      "id": "play",
      "label": "逗玩",
      "behavior": "optionalCare.play",
      "cooldownMs": 5000
    }
  ],
  "routine": {
    "timezoneMode": "system",
    "segments": [
      {
        "id": "morning",
        "from": "07:00",
        "to": "10:00",
        "behavior": "lifeRoutine.morning",
        "weight": 1
      },
      {
        "id": "idleLong",
        "when": "noInteraction",
        "afterMs": 600000,
        "behavior": "lifeRoutine.idleLong",
        "weight": 1
      }
    ]
  },
  "ai": {
    "personaTags": ["quiet", "gentle"],
    "bubbleStyle": "short",
    "supportedBehaviors": ["aiThinking", "aiSpeaking", "aiSuccess", "aiError"],
    "maxBubbleLength": 80
  },
  "fallback": {
    "renderer": "staticImage",
    "staticImage": "fallback/static.png",
    "motion": {
      "touchReaction.head": "touchReaction.default",
      "touchReaction.default": "idleMotion.default",
      "lifeRoutine.night": "idleMotion.sleepy"
    }
  },
  "permissions": {
    "network": false,
    "audio": false,
    "externalLinks": false,
    "screenAwareness": false
  }
}
```

## 17. 校验规则

## 18. Theme Gallery Acceptance

The settings page theme area is a gallery for builtin and user themes. Each card should show:

- origin: `builtin` or `user`.
- renderer: `staticImage`, `spine`, `live2d`, or another supported renderer.
- health: `ok`, `warning`, or `error`.
- license/source: read from `theme.json` when available.
- capabilities: interaction count, routine segment count, and AI behavior support.
- actions: preview supported actions; enable, disable, and delete user themes.

After a zip import succeeds, refresh the gallery immediately. If import fails, show a validation error summary instead of silently failing.

## 19. Minimal Theme Package

```text
my-buddy-theme.zip
  theme.json
  assets/
    avatar.png
  fallback/
    static.png
```

Minimal Live2D package:

```text
my-live2d-theme.zip
  theme.json
  model/
    model.model3.json
    model.moc3
    textures/
      texture_00.png
  fallback/
    static.png
```

| Field | Required | Notes |
| --- | --- | --- |
| `schemaVersion` | Yes | Supported theme schema version. |
| `id` | Yes | Stable unique lowercase slug. |
| `displayName` | Yes | Name shown in the gallery. |
| `renderer` | Yes | `staticImage` or `live2d`. |
| `license` | Recommended | Asset license shown in the gallery. |
| `source` | Recommended | Asset source, author, or repository URL. |
| `resources` | Yes | All resources must be package-relative paths. |
| `behaviors` | Yes | Maps behavior names to motions and expressions. |
| `interactions` | No | Action list used for gallery previews. |
| `routine` | No | Idle, morning, night, or other routine segments. |
| `ai` | No | AI state motions and bubble constraints. |

## 20. License Template

```json
{
  "license": "CC-BY-4.0",
  "source": "https://example.com/artist/theme",
  "attribution": "Character art by Example Artist",
  "commercialUse": false,
  "redistribution": true
}
```

## 21. Validation Error Reference

| code | Meaning | Fix |
| --- | --- | --- |
| `invalid-json` | `theme.json` is not valid JSON. | Reformat JSON and rebuild the zip. |
| `unsupported-schema` | Schema version is unsupported. | Use a schema version supported by the app. |
| `duplicate-id` | Theme id already exists. | Change the user theme id and import again. |
| `missing-resource` | A declared resource file is missing. | Add the file or correct its relative path. |
| `path-outside-package` | A resource path escapes the theme folder. | Use package-relative paths only. |
| `missing-live2d-model` | Live2D theme is missing `model.model3.json`. | Add the model entry file. |
| `unsafe-file` | Package includes executable files, scripts, or remote resources. | Remove unsafe files and rebuild the zip. |

## 22. Example Zip Build

PowerShell:

```powershell
Compress-Archive -Path .\my-buddy-theme\* -DestinationPath .\my-buddy-theme.zip -Force
```

Acceptance:

1. Open settings and click import theme package.
2. Select the zip file.
3. Confirm the gallery shows the new theme, health, license/source, and preview actions.
4. Enable the user theme and confirm the pet switches to it.
5. Disable the user theme and confirm it is no longer selectable.
6. Delete the user theme and confirm it is removed from the user theme directory.

导入主题时必须校验：

- `theme.json` 是合法 JSON。
- `schemaVersion` 被当前应用支持。
- `id` 没有和已安装主题冲突。
- 所有资源路径都在主题目录内。
- `renderer=live2d` 时存在 `model.model3.json`。
- motion/expression 引用可以解析，无法解析的必须有 fallback。
- 主题包大小低于应用限制。
- 不包含可执行文件、脚本注入或远程资源。
