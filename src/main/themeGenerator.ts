import { app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AiProviderConfig, PetThemeManifest, PetThemeSummary } from '../shared/types';
import { askVisionProvider } from './aiProviderRegistry';
import { assetUrlFromPath } from './assetProtocol';
import { listThemes, reloadThemes, userThemesPath } from './themeRegistry';

interface ImageAnalysis {
  subject: string;
  type: 'human' | 'animal' | 'plant' | 'objectSpirit';
  characteristics: string;
  dominantColor: string;
  secondaryColor: string;
}

const ANALYSIS_PROMPT = `请分析这张图片，用于生成桌面宠物动画主题。请严格用 JSON 格式回复，不要包含其他文字：
{
  "subject": "图片主体的简短描述（10字以内，如：白色卡通猫）",
  "type": "human 或 animal 或 plant 或 objectSpirit",
  "characteristics": "构图特点（如：居中、面向右）",
  "dominantColor": "#hex 主色调",
  "secondaryColor": "#hex 辅助色"
}`;

const FALLBACK_ANALYSIS: ImageAnalysis = {
  subject: '自定义角色',
  type: 'objectSpirit',
  characteristics: '居中',
  dominantColor: '#6d7dfd',
  secondaryColor: '#1f2440'
};

function parseAnalysis(raw: string): ImageAnalysis {
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return FALLBACK_ANALYSIS;
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      subject: typeof parsed.subject === 'string' ? parsed.subject.slice(0, 20) : FALLBACK_ANALYSIS.subject,
      type: parsed.type === 'human' || parsed.type === 'animal' || parsed.type === 'plant' || parsed.type === 'objectSpirit'
        ? parsed.type : FALLBACK_ANALYSIS.type,
      characteristics: typeof parsed.characteristics === 'string' ? parsed.characteristics.slice(0, 80) : '',
      dominantColor: typeof parsed.dominantColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.dominantColor)
        ? parsed.dominantColor : FALLBACK_ANALYSIS.dominantColor,
      secondaryColor: typeof parsed.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.secondaryColor)
        ? parsed.secondaryColor : FALLBACK_ANALYSIS.secondaryColor
    };
  } catch {
    return FALLBACK_ANALYSIS;
  }
}

export async function selectImageForAnalysis(parentWindow?: Electron.BrowserWindow): Promise<{
  imageDataUrl: string;
} | null> {
  const options: Electron.OpenDialogOptions = {
    title: '选择一张图片生成桌宠主题',
    properties: ['openFile'],
    filters: [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
  };
  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) return null;

  const filePath = result.filePaths[0];
  const stat = fs.statSync(filePath);
  if (stat.size > 5 * 1024 * 1024) {
    throw new Error('图片超过 5MB，请选择更小的图片。');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeMap: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
  const mime = mimeMap[ext] ?? 'image/png';
  const buffer = fs.readFileSync(filePath);
  const imageDataUrl = `data:${mime};base64,${buffer.toString('base64')}`;

  return { imageDataUrl };
}

export async function analyzeImage(imageDataUrl: string, aiConfig: AiProviderConfig): Promise<ImageAnalysis> {
  try {
    const raw = await askVisionProvider(aiConfig, imageDataUrl, ANALYSIS_PROMPT);
    return parseAnalysis(raw);
  } catch {
    return FALLBACK_ANALYSIS;
  }
}

export async function saveGeneratedTheme(
  frames: Record<string, string>,
  analysis: ImageAnalysis
): Promise<PetThemeSummary> {
  const timestamp = Date.now().toString(36);
  const themeId = `ai-gen-${timestamp}`;
  const themeDir = path.join(userThemesPath(), themeId);
  fs.mkdirSync(themeDir, { recursive: true });

  const imageFiles: Record<string, string> = {};
  for (const [key, dataUrl] of Object.entries(frames)) {
    const fileName = `${key}.png`;
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(path.join(themeDir, fileName), Buffer.from(base64, 'base64'));
    imageFiles[key] = fileName;
  }

  const manifest: PetThemeManifest = {
    schemaVersion: 1,
    id: themeId,
    displayName: `${analysis.subject} / AI 生成`,
    version: '1.0.0',
    author: 'Desktop Buddy AI',
    type: analysis.type,
    renderer: 'staticImage',
    description: `由 AI 从图片生成的桌面宠物主题。${analysis.characteristics}`,
    layout: {
      defaultSize: 100,
      minSize: 50,
      maxSize: 200,
      anchor: 'bottomCenter',
      preferredDock: 'bottomRight'
    },
    model: {
      defaultImage: imageFiles.default,
      staticImages: imageFiles,
      preview: imageFiles.default
    },
    colors: {
      swatches: [analysis.dominantColor, analysis.secondaryColor, '#ffffff'],
      cssClass: `pet-${themeId}`
    },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: ['chat'],
      aiExpression: true,
      lookAtCursor: false,
      audioFeedback: false
    },
    motions: {
      idleMotion: 'idle_0',
      attention: 'attention',
      touchReaction: 'touch_0',
      dragReaction: 'drag_0',
      dropReaction: 'drop',
      lifeRoutine: 'sleepy_0',
      optionalCare: 'happy_0',
      aiThinking: 'thinking_0',
      aiSpeaking: 'speaking_0',
      aiSuccess: 'happy_0',
      aiError: 'error',
      aiNeedConfirm: 'confirm',
      pluginNotify: 'attention'
    },
    interactions: [
      { id: 'touch', label: '摸摸', behavior: 'touchReaction.default', cooldownMs: 800 },
      { id: 'chat', label: '陪我一下', behavior: 'optionalCare.chat', cooldownMs: 5000 },
      { id: 'rest', label: '安静待机', behavior: 'lifeRoutine.rest', cooldownMs: 5000 }
    ],
    routine: {
      timezoneMode: 'system',
      segments: [
        { id: 'morning', behavior: 'lifeRoutine.morning', from: '07:00', to: '12:00' },
        { id: 'focusTime', behavior: 'lifeRoutine.focusTime', when: 'userActiveLong' },
        { id: 'idleLong', behavior: 'lifeRoutine.idleLong', when: 'noInteraction', afterMs: 300000 },
        { id: 'night', behavior: 'lifeRoutine.night', from: '23:00', to: '07:00' }
      ]
    },
    fallback: {
      renderer: 'staticImage',
      motion: { default: 'idle_0' }
    }
  };

  fs.writeFileSync(path.join(themeDir, 'theme.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const metaPath = path.join(themeDir, '.desktopbuddy-theme.json');
  fs.writeFileSync(metaPath, JSON.stringify({ enabled: true, importedAt: new Date().toISOString() }, null, 2), 'utf8');

  reloadThemes();

  const themes = listThemes();
  const summary = themes.find((t) => t.id === themeId);
  if (!summary) throw new Error('主题生成失败：无法加载生成的主题。');
  return summary;
}
