import { app, protocol } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const ASSET_PROTOCOL = 'desktopbuddy-asset';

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

function isInsideAppPath(filePath: string) {
  const root = path.resolve(app.getAppPath());
  const resolved = path.resolve(filePath);
  return resolved === root || resolved.startsWith(`${root}${path.sep}`);
}

export function assetUrlFromPath(filePath: string) {
  const relative = path.relative(app.getAppPath(), filePath);
  const encodedPath = relative
    .split(path.sep)
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${ASSET_PROTOCOL}://app/${encodedPath}`;
}

export function registerAssetProtocol() {
  protocol.handle(ASSET_PROTOCOL, async (request) => {
    const url = new URL(request.url);
    const relativePath = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const filePath = path.resolve(app.getAppPath(), relativePath);

    if (!isInsideAppPath(filePath) || !fs.existsSync(filePath)) {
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
