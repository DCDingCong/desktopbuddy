#!/usr/bin/env node

const eventKinds = new Set(['notify', 'taskStart', 'taskSuccess', 'taskError', 'waitingUser']);

function help(exitCode = 0) {
  const text = [
    'Usage:',
    '  desktopbuddy event --kind taskSuccess --message "Build completed"',
    '',
    'Options:',
    '  --kind       notify | taskStart | taskSuccess | taskError | waitingUser',
    '  --message    Bubble text shown by Desktop Buddy',
    '  --title      Optional short title',
    '  --source     Optional event source label',
    '  --port       Optional event API port, defaults to DESKTOP_BUDDY_EVENT_PORT or 47637',
    '',
    'Environment:',
    '  DESKTOP_BUDDY_EVENT_TOKEN  Auto-set by Desktop Buddy (required for auth)',
    '  DESKTOP_BUDDY_EVENT_PORT   Auto-set by Desktop Buddy (optional port override)'
  ].join('\n');
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const command = argv[2];
  const options = {};
  for (let index = 3; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      options[key] = 'true';
    } else {
      options[key] = next;
      index += 1;
    }
  }
  return { command, options };
}

async function postEvent(options) {
  const kind = options.kind;
  const message = options.message;
  if (!eventKinds.has(kind)) {
    throw new Error(`Unsupported event kind: ${kind || '(missing)'}`);
  }
  if (!message || !message.trim()) {
    throw new Error('Missing --message.');
  }

  const port = Number(options.port || process.env.DESKTOP_BUDDY_EVENT_PORT || 47637);
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error(`Invalid port: ${options.port}`);
  }

  const token = process.env.DESKTOP_BUDDY_EVENT_TOKEN;
  if (!token) {
    throw new Error('DESKTOP_BUDDY_EVENT_TOKEN not set. Is Desktop Buddy running?');
  }

  const response = await fetch(`http://127.0.0.1:${port}/event`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      kind,
      message,
      title: options.title,
      source: options.source || 'desktopbuddy-cli'
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || payload.message || `Desktop Buddy event API returned ${response.status}.`);
  }
  console.log(`Desktop Buddy event accepted on port ${payload.port || port}.`);
}

const { command, options } = parseArgs(process.argv);
if (!command || command === '--help' || command === '-h') {
  help(0);
}

if (command !== 'event') {
  console.error(`Unknown command: ${command}`);
  help(1);
}

postEvent(options).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
