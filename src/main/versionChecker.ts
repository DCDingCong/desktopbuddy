import { app, shell } from 'electron';

const GITHUB_REPO = 'DCDingCong/desktopbuddy';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  checkedAt: string;
}

let lastCheck: UpdateInfo | undefined;
let checkTimer: ReturnType<typeof setInterval> | undefined;

function normalizeVersion(v: string): string {
  return v.replace(/^v/, '').trim();
}

function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map(Number);
  const pb = normalizeVersion(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

async function fetchLatestRelease(): Promise<{ tag_name: string; html_url: string } | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        headers: { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'DesktopBuddy' },
        signal: controller.signal
      }
    );
    clearTimeout(timeout);
    if (!response.ok) return null;
    return await response.json() as { tag_name: string; html_url: string };
  } catch {
    return null;
  }
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  const currentVersion = app.getVersion();
  const release = await fetchLatestRelease();

  if (!release) {
    lastCheck = {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
      checkedAt: new Date().toISOString()
    };
    return lastCheck;
  }

  const hasUpdate = compareVersions(release.tag_name, currentVersion) > 0;
  lastCheck = {
    currentVersion,
    latestVersion: normalizeVersion(release.tag_name),
    hasUpdate,
    releaseUrl: release.html_url,
    checkedAt: new Date().toISOString()
  };
  return lastCheck;
}

export function getLastCheck(): UpdateInfo | undefined {
  return lastCheck;
}

export function openReleasePage(url?: string) {
  shell.openExternal(url ?? `https://github.com/${GITHUB_REPO}/releases`);
}

export function startAutoCheck() {
  checkForUpdates().catch(() => undefined);
  checkTimer = setInterval(() => {
    checkForUpdates().catch(() => undefined);
  }, CHECK_INTERVAL_MS);
}

export function stopAutoCheck() {
  if (checkTimer) {
    clearInterval(checkTimer);
    checkTimer = undefined;
  }
}
