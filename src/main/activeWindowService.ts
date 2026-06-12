import { execFileSync } from 'node:child_process';

interface ActiveWindowMeta {
  appName?: string;
  processName?: string;
  title?: string;
  friendlyName: string;
  fileName?: string;
}

const friendlyNameMap: Record<string, string> = {
  Code: 'VS Code',
  code: 'VS Code',
  chrome: 'Chrome 浏览器',
  msedge: 'Edge 浏览器',
  firefox: 'Firefox 浏览器',
  explorer: '文件资源管理器',
  cmd: '命令提示符',
  powershell: 'PowerShell',
  WindowsTerminal: 'Windows Terminal',
  Notepad: '记事本',
  Notion: 'Notion',
  slack: 'Slack',
  WeChat: '微信',
  QQ: 'QQ',
  TIM: 'TIM',
  DingTalk: '钉钉',
  Feishu: '飞书',
  Figma: 'Figma',
  figma: 'Figma',
  Photoshop: 'Photoshop',
  Postman: 'Postman',
  cursor: 'Cursor',
  typora: 'Typora',
  Obsidian: 'Obsidian',
  Acrobat: 'Adobe Acrobat',
  WINWORD: 'Word',
  EXCEL: 'Excel',
  POWERPNT: 'PowerPoint',
  OUTLOOK: 'Outlook',
  devenv: 'Visual Studio',
  idea64: 'IntelliJ IDEA',
  studio64: 'Android Studio',
  pycharm64: 'PyCharm',
  steam: 'Steam',
  Discord: 'Discord',
  Spotify: 'Spotify',
  bash: '终端',
  zsh: '终端',
  kitty: '终端',
  alacritty: '终端'
};

function friendlyAppName(processName: string | undefined, appName: string | undefined): string {
  if (processName && friendlyNameMap[processName]) {
    return friendlyNameMap[processName];
  }
  if (appName && friendlyNameMap[appName]) {
    return friendlyNameMap[appName];
  }
  return appName ?? processName ?? '未知应用';
}

function extractFileName(title: string | undefined): string | undefined {
  if (!title) return undefined;
  const vscodeMatch = title.match(/^(.+?)\s*[-–—]\s*(?:VS Code|Visual Studio Code)/);
  if (vscodeMatch) return vscodeMatch[1].trim();
  const officeMatch = title.match(/^(.+?)\s*[-–—]\s*(?:Word|Excel|PowerPoint)/);
  if (officeMatch) return officeMatch[1].trim();
  const browserMatch = title.match(/^(.+?)\s*[-–—]\s*(?:Chrome|Edge|Firefox)/);
  if (browserMatch) {
    const candidate = browserMatch[1].trim();
    if (candidate.length > 0 && candidate.length < 80) return candidate;
  }
  return undefined;
}

let cachedAt = 0;
let cached: ActiveWindowMeta | undefined;

export function getActiveWindowMetadata(): ActiveWindowMeta | undefined {
  if (process.platform !== 'win32') {
    return undefined;
  }

  const now = Date.now();
  if (cached && now - cachedAt < 3000) {
    return cached;
  }

  try {
    const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
$h=[Win32]::GetForegroundWindow()
$b=New-Object System.Text.StringBuilder 512
[void][Win32]::GetWindowText($h,$b,$b.Capacity)
$pidNum=0
[void][Win32]::GetWindowThreadProcessId($h,[ref]$pidNum)
$p=Get-Process -Id $pidNum -ErrorAction SilentlyContinue
[pscustomobject]@{ title=$b.ToString(); processName=$p.ProcessName; appName=$p.MainWindowTitle } | ConvertTo-Json -Compress
`;
    const output = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      encoding: 'utf8',
      timeout: 1400,
      windowsHide: true
    }).trim();
    const parsed = JSON.parse(output) as { title?: string; processName?: string; appName?: string };
    const title = typeof parsed.title === 'string' ? parsed.title.slice(0, 160) : undefined;
    const processName = typeof parsed.processName === 'string' ? parsed.processName.slice(0, 80) : undefined;
    const appName = typeof parsed.appName === 'string' ? parsed.appName.slice(0, 120) : undefined;
    cached = {
      title,
      processName,
      appName,
      friendlyName: friendlyAppName(processName, appName),
      fileName: extractFileName(title)
    };
    cachedAt = now;
    return cached;
  } catch {
    cached = undefined;
    cachedAt = now;
    return undefined;
  }
}
