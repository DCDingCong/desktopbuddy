import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'desktopbuddy-theme-fixtures-'));
const userDataDir = path.join(tmp, 'userData');
const electronTempDir = path.join(tmp, 'electronTemp');
const originalLoad = Module._load;

Module._load = function loadWithElectronShim(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        getAppPath: () => repoRoot,
        getPath: (name) => {
          if (name === 'userData') {
            return userDataDir;
          }
          if (name === 'temp') {
            return electronTempDir;
          }
          return path.join(tmp, name);
        }
      },
      protocol: {
        registerSchemesAsPrivileged: () => undefined,
        handle: () => undefined
      },
      net: {
        fetch: async () => ({ ok: false })
      }
    };
  }
  return originalLoad.apply(this, arguments);
};

const {
  importThemeZip,
  listThemes,
  getThemeRuntimeAssets,
  deleteUserTheme
} = require(path.join(repoRoot, 'dist', 'main', 'themeRegistry.js'));

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
}

function baseTheme(id) {
  return {
    schemaVersion: 1,
    id,
    displayName: id,
    version: '0.0.1',
    type: 'human',
    renderer: 'live2d',
    source: { type: 'local', license: 'fixture' },
    layout: {
      defaultSize: 100,
      minSize: 30,
      maxSize: 160,
      anchor: 'bottomCenter',
      preferredDock: 'bottomRight',
      fitPadding: 0.12
    },
    model: { core: 'live2dcubismcore.min.js', model3: 'model/model.model3.json' },
    colors: { swatches: ['#ffffff', '#222222', '#eeeeee'], cssClass: 'fixture' },
    capabilities: {
      idleMotion: true,
      attention: true,
      touchReaction: true,
      dragReaction: true,
      lifeRoutine: true,
      ambientMood: true,
      optionalCare: [],
      aiExpression: true,
      lookAtCursor: true,
      audioFeedback: false
    },
    motions: {
      idleMotion: 'Idle',
      attention: 'Idle',
      touchReaction: 'TapBody',
      dragReaction: { start: 'Idle' },
      dropReaction: 'Idle',
      lifeRoutine: { idleLong: 'Idle' }
    },
    interactions: [{ id: 'touch', label: 'touch', behavior: 'touchReaction.default', cooldownMs: 1000 }],
    routine: { timezoneMode: 'system', segments: [{ id: 'idleLong', behavior: 'idleMotion.default', when: 'noInteraction' }] },
    fallback: { renderer: 'live2d', motion: { default: 'idleMotion.default', touchReaction: 'idleMotion.default' } }
  };
}

function writeLive2DFixture(root) {
  fs.mkdirSync(path.join(root, 'model'), { recursive: true });
  fs.writeFileSync(path.join(root, 'live2dcubismcore.min.js'), '/* fixture */', 'utf8');
  fs.writeFileSync(path.join(root, 'model', 'model.moc3'), 'fixture', 'utf8');
  fs.writeFileSync(path.join(root, 'model', 'texture.png'), 'fixture', 'utf8');
  writeJson(path.join(root, 'model', 'model.model3.json'), {
    FileReferences: {
      Moc: 'model.moc3',
      Textures: ['texture.png'],
      Motions: {
        Idle: [{ File: 'idle.motion3.json' }],
        TapBody: [{ File: 'tap.motion3.json' }]
      },
      Expressions: []
    }
  });
  writeJson(path.join(root, 'model', 'idle.motion3.json'), { Version: 3 });
  writeJson(path.join(root, 'model', 'tap.motion3.json'), { Version: 3 });
}

function zipDirectory(sourceDir, targetZip) {
  execFileSync(
    'powershell',
    ['-NoProfile', '-Command', `Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${targetZip}' -Force`],
    { stdio: 'ignore' }
  );
}

function createThemeZip(id, mutate = (theme) => theme) {
  const root = path.join(tmp, id);
  writeLive2DFixture(root);
  writeJson(path.join(root, 'theme.json'), mutate(baseTheme(id)));
  const zipPath = path.join(tmp, `${id}.zip`);
  zipDirectory(root, zipPath);
  return zipPath;
}

function createTopLevelFolderZip(id) {
  const outer = path.join(tmp, `${id}-outer`);
  const root = path.join(outer, id);
  writeLive2DFixture(root);
  writeJson(path.join(root, 'theme.json'), baseTheme(id));
  const zipPath = path.join(tmp, `${id}.zip`);
  zipDirectory(outer, zipPath);
  return zipPath;
}

function createZipSlipFixture(zipPath) {
  const escaped = zipPath.replace(/'/g, "''");
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      [
        'Add-Type -AssemblyName System.IO.Compression',
        "Add-Type -AssemblyName System.IO.Compression.FileSystem",
        `$zip = [System.IO.Compression.ZipFile]::Open('${escaped}', [System.IO.Compression.ZipArchiveMode]::Create)`,
        "$entry = $zip.CreateEntry('../outside.txt')",
        '$writer = New-Object System.IO.StreamWriter($entry.Open())',
        "$writer.Write('bad')",
        '$writer.Dispose()',
        '$zip.Dispose()'
      ].join('; ')
    ],
    { stdio: 'ignore' }
  );
}

async function expectImportFailure(zipPath, code, message) {
  const result = await importThemeZip(zipPath);
  assert(result.ok === false, message);
  assert(result.issues.some((issue) => issue.code === code), `${message}: expected issue ${code}`);
}

try {
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(electronTempDir, { recursive: true });

  const valid = await importThemeZip(createThemeZip('fixture-theme'));
  assert(valid.ok === true, 'valid theme should import successfully');
  assert(valid.summary?.origin === 'user', 'valid theme should be marked as a user theme');
  assert(valid.summary?.enabled === true, 'valid theme should be enabled after a clean import');
  assert(listThemes().some((theme) => theme.id === 'fixture-theme' && theme.origin === 'user'), 'imported theme should appear in registry');

  const runtimeAssets = getThemeRuntimeAssets('fixture-theme');
  assert(runtimeAssets.modelUrl?.startsWith('desktopbuddy-asset://user-data/'), 'user theme model should be served from user-data asset host');
  assert(runtimeAssets.coreUrl?.startsWith('desktopbuddy-asset://user-data/'), 'user theme core should be served from user-data asset host');
  assert(deleteUserTheme('fixture-theme'), 'imported fixture theme should be deletable');

  const nested = await importThemeZip(createTopLevelFolderZip('nested-fixture-theme'));
  assert(nested.ok === true, 'theme.json inside one top-level folder should import successfully');
  assert(deleteUserTheme('nested-fixture-theme'), 'nested fixture theme should be deletable');

  const missingRoot = path.join(tmp, 'missing-theme');
  writeLive2DFixture(missingRoot);
  const missingZip = path.join(tmp, 'missing-theme.zip');
  zipDirectory(missingRoot, missingZip);
  await expectImportFailure(missingZip, 'missing-theme-json', 'missing theme.json should fail');

  await expectImportFailure(createThemeZip('hiyori-live2d'), 'builtin-id-conflict', 'builtin id conflict should fail');

  await expectImportFailure(
    createThemeZip('unknown-motion-theme', (theme) => {
      theme.motions.touchReaction = 'NotExists';
      return theme;
    }),
    'unknown-motion',
    'unknown motion should fail'
  );

  await expectImportFailure(
    createThemeZip('remote-resource-theme', (theme) => {
      theme.model.model3 = 'https://example.com/model.model3.json';
      return theme;
    }),
    'remote-resource',
    'remote resource references should fail'
  );

  const tooLargeRoot = path.join(tmp, 'too-large-theme');
  writeLive2DFixture(tooLargeRoot);
  writeJson(path.join(tooLargeRoot, 'theme.json'), baseTheme('too-large-theme'));
  fs.writeFileSync(path.join(tooLargeRoot, 'huge.png'), Buffer.alloc(31 * 1024 * 1024));
  const tooLargeZip = path.join(tmp, 'too-large-theme.zip');
  zipDirectory(tooLargeRoot, tooLargeZip);
  await expectImportFailure(tooLargeZip, 'file-too-large', 'single large file should fail');

  const unsafeRoot = path.join(tmp, 'unsafe-theme');
  writeLive2DFixture(unsafeRoot);
  writeJson(path.join(unsafeRoot, 'theme.json'), baseTheme('unsafe-theme'));
  fs.writeFileSync(path.join(unsafeRoot, 'run.exe'), 'bad', 'utf8');
  const unsafeZip = path.join(tmp, 'unsafe-theme.zip');
  zipDirectory(unsafeRoot, unsafeZip);
  await expectImportFailure(unsafeZip, 'unsupported-file', 'unsupported files should fail');

  const zipSlipPath = path.join(tmp, 'zip-slip.zip');
  createZipSlipFixture(zipSlipPath);
  const zipSlipResult = await importThemeZip(zipSlipPath);
  assert(zipSlipResult.ok === false, 'zip slip package should fail');
  assert(!fs.existsSync(path.join(electronTempDir, 'outside.txt')), 'zip slip package should not write outside the extraction directory');

  console.log(
    'User theme fixture check passed: import, one-folder zip, missing manifest, zip slip, remote resources, large files, unknown motion and builtin id conflict covered.'
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
