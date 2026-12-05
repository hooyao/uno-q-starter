import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = join(root, '.local');
const files = [
  ['README.md', 'README.md'],
  ['board.example.json', 'board.example.json'],
  ['board.json', 'board.example.json'],
];

class MissingLocalFile extends Error {}

async function requireType(path, label, isExpected) {
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') throw new MissingLocalFile(`Missing ${label}. Run node shared/init-harness.mjs.`);
    throw new Error(`Cannot check ${label}.`);
  }
  if (!isExpected(info)) throw new Error(`${label} must be a regular ${label === '.local/' ? 'directory' : 'file'}.`);
}

async function initialize(checkOnly) {
  if (!checkOnly) {
    try {
      await mkdir(local, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw new Error('Cannot create .local/.');
    }
  }
  await requireType(local, '.local/', info => info.isDirectory());
  for (const [name, template] of files) {
    const destination = join(local, name);
    if (!checkOnly) {
      try {
        await copyFile(join(root, 'config', template), destination, constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code !== 'EEXIST') throw new Error(`Cannot initialize .local/${name} from config/${template}.`);
      }
    }
    await requireType(destination, `.local/${name}`, info => info.isFile());
  }
  const configPath = join(local, 'board.json');
  try {
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error();
  } catch {
    throw new Error('.local/board.json must contain a valid JSON object. Existing settings were not changed.');
  }
}

async function sessionStatus() {
  try {
    try {
      await initialize(true);
    } catch (error) {
      if (!(error instanceof MissingLocalFile)) throw error;
      await initialize(false);
    }
    return 'Harness ready.';
  } catch {
    return 'Harness setup needed.';
  }
}

const args = process.argv.slice(2);
const [option] = args;
try {
  if (args.length > 1 || (option !== undefined && !['--check', '--quiet', '--session', '--session-text'].includes(option))) {
    throw new Error('Usage: node shared/init-harness.mjs [--check|--quiet|--session|--session-text]');
  }
  if (option === '--session' || option === '--session-text') {
    const status = await sessionStatus();
    console.log(option === '--session-text' ? status : JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: status },
    }));
  } else {
    await initialize(option === '--check');
    if (option !== '--quiet') console.log('Local setup is ready. No board connection was checked.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
