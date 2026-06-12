import { app, protocol } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const ASSET_PROTOCOL = 'desktopbuddy-asset';
const APP_ASSET_HOST = 'app';
const USER_DATA_ASSET_HOST = 'user-data';

const contentTypes: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.moc3': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: ASSET_PROTOCOL,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);

function isInsideRoot(filePath: string, rootPath: string) {
  const root = path.resolve(rootPath);
  const resolved = path.resolve(filePath);
  return resolved === root || resolved.startsWith(`${root}${path.sep}`);
}

function encodeRelativePath(rootPath: string, filePath: string) {
  return path
    .relative(rootPath, filePath)
    .split(path.sep)
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
}

export function assetUrlFromPath(filePath: string) {
  const resolvedPath = path.resolve(filePath);
  const appPath = app.getAppPath();
  const userDataPath = app.getPath('userData');

  if (isInsideRoot(resolvedPath, userDataPath)) {
    return `${ASSET_PROTOCOL}://${USER_DATA_ASSET_HOST}/${encodeRelativePath(userDataPath, resolvedPath)}`;
  }

  return `${ASSET_PROTOCOL}://${APP_ASSET_HOST}/${encodeRelativePath(appPath, resolvedPath)}`;
}

export function registerAssetProtocol() {
  protocol.handle(ASSET_PROTOCOL, async (request) => {
    const url = new URL(request.url);
    const relativePath = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const rootPath = url.host === USER_DATA_ASSET_HOST ? app.getPath('userData') : app.getAppPath();
    const filePath = path.resolve(rootPath, relativePath);

    if (!isInsideRoot(filePath, rootPath) || !fs.existsSync(filePath)) {
      return new Response('Not found', { status: 404 });
    }

    const extension = path.extname(filePath).toLowerCase();
    return new Response(fs.readFileSync(filePath), {
      headers: {
        'access-control-allow-origin': '*',
        'content-type': contentTypes[extension] ?? 'application/octet-stream'
      }
    });
  });
}
