import { execFileSync } from 'node:child_process';

interface ActiveWindowMeta {
  appName?: string;
  processName?: string;
  title?: string;
}

let cachedAt = 0;
let cached: ActiveWindowMeta | undefined;

export function getActiveWindowMetadata(): ActiveWindowMeta | undefined {
  if (process.platform !== 'win32') {
    return undefined;
  }

  const now = Date.now();
  if (cached && now - cachedAt < 1800) {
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
    const parsed = JSON.parse(output) as ActiveWindowMeta;
    cached = {
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, 160) : undefined,
      processName: typeof parsed.processName === 'string' ? parsed.processName.slice(0, 80) : undefined,
      appName: typeof parsed.appName === 'string' ? parsed.appName.slice(0, 120) : undefined
    };
    cachedAt = now;
    return cached;
  } catch {
    cached = undefined;
    cachedAt = now;
    return undefined;
  }
}
