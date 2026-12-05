import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireBoard, transport } from './uno-q.mjs';

const apps = fileURLToPath(new URL('../apps/', import.meta.url));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const usage = `Usage:
  node shared/app-lab.mjs import <local-app-id> <adb|ssh> <new-app-slug>
  node shared/app-lab.mjs sync <local-app-id> <adb|ssh> <app-slug> <python|sketch>`;
const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`;
const excluded = /^(?:\.|__pycache__$|build$|dist$|out$|target$|node_modules$|venv$|id_(?:rsa|ed25519)|board\.json$)|(?:secret|credential|password)|\.(?:pem|key|p12|pfx|py[co]|elf|hex|bin|o|a|so|zip|tar|gz)$/i;

async function info(path, optional = false) {
  try { return await lstat(path); } catch (err) {
    if (optional && err.code === 'ENOENT') return;
    throw err;
  }
}

async function directory(path, optional = false) {
  const entry = await info(path, optional);
  if (!entry) return false;
  if (!entry.isDirectory()) throw new Error(`Expected a directory, not a link or file: ${path}`);
  return true;
}

async function copySource(src, dest, entry) {
  const name = basename(src);
  if (excluded.test(name) || /[\\:\x00-\x1f]/.test(name)) throw new Error(`Excluded source: ${src}`);
  if (entry.isDirectory()) {
    await mkdir(dest);
    for (const child of await readdir(src)) {
      const path = join(src, child);
      await copySource(path, join(dest, child), await lstat(path));
    }
  } else if (entry.isFile()) {
    await copyFile(src, dest, constants.COPYFILE_EXCL);
  } else throw new Error(`Not a regular source file: ${src}`);
}

async function packageApp(app, temp, name, component) {
  await directory(apps);
  const src = join(apps, app);
  await directory(src);
  await directory(join(src, 'linux'));
  const dest = join(temp, name);
  await mkdir(dest);
  async function file(from, to, optional = false) {
    const path = join(src, from);
    const entry = await info(path, optional);
    if (!entry) return;
    if (!entry.isFile()) throw new Error(`Expected a regular file: ${path}`);
    await copySource(path, join(dest, to), entry);
  }
  async function tree(from, to, required) {
    const path = join(src, from);
    await directory(path);
    if (!(await lstat(join(path, required))).isFile()) throw new Error(`Expected ${from}/${required}`);
    await copySource(path, join(dest, to), await lstat(path));
  }
  if (!component) await file('app.yaml', 'app.yaml');
  if (component !== 'sketch') {
    await tree('linux/python', 'python', 'main.py');
    await file('linux/requirements.txt', 'python/requirements.txt', true);
  }
  const hasSketch = component !== 'python' && await directory(join(src, 'firmware'), component !== 'sketch') &&
    await directory(join(src, 'firmware/sketch'), component !== 'sketch');
  if (hasSketch) {
    if (!(await lstat(join(src, 'firmware/sketch/sketch.ino'))).isFile()) throw new Error('Expected firmware/sketch/sketch.ino.');
    await tree('firmware/sketch', 'sketch', 'sketch.yaml');
  }
  if (!component) await file('LICENSE', 'LICENSE', true);
  execFileSync('tar', ['-cf', 'source.tar', name], { cwd: temp, stdio: 'inherit' });
  return join(temp, 'source.tar');
}

function requireNewName(board, name) {
  const { directories } = JSON.parse(board.shell('arduino-app-cli config get --format json', true));
  if (typeof directories?.apps !== 'string' || !directories.apps.startsWith('/')) {
    throw new Error('App Lab did not report a valid apps directory.');
  }
  board.shell(`app=${quote(`${directories.apps}/${name}`)}; ` +
    `if [ -e "$app" ] || [ -L "$app" ]; then echo 'This App Lab ID already exists. Use sync or select a new ID.' >&2; exit 1; fi`);
}

function writableApp(board, name) {
  const app = JSON.parse(board.shell(`arduino-app-cli app details --format json user:${name}`, true));
  const id = Buffer.from(`user:${name}`).toString('base64url');
  if (app.id !== id || app.example || app.release || !['stopped', 'uninitialized'].includes(app.status) ||
      typeof app.path !== 'string' || !app.path.startsWith('/') || app.path.split('/').at(-1) !== name) {
    throw new Error('Select a stopped, editable App Lab user app.');
  }
  return app.path;
}

function sync(board, app, stage, name, component) {
  board.shell(`set -eu
app=${quote(app)}
component=${component}
new=${stage}/${name}/${component}
test -d "$app" && test ! -L "$app" && test ! -L "$app/$component" && test ! -L "$app/.cache"
if [ -d "$app/$component" ] && diff -qr "$app/$component" "$new" >/dev/null; then
  echo 'App Lab source is unchanged.'
  exit 0
fi
mkdir -p "$app/.cache"
work=$(mktemp -d "$app/.cache/uno-q-sync.XXXXXX")
cp -a -- "$new" "$work/new"
if [ -e "$app/$component" ]; then mv -T -- "$app/$component" "$work/previous"; fi
if ! mv -T -- "$work/new" "$app/$component"; then
  if [ -e "$work/previous" ]; then mv -T -- "$work/previous" "$app/$component"; fi
  exit 1
fi
if [ -e "$work/previous" ]; then printf 'Previous source: %s\\n' "$work/previous"; else rmdir "$work"; fi
printf 'Updated App Lab %s source.\\n' "$component"`);
}

async function main(args) {
  const [action, app, kind, name, component] = args;
  if (action === '--help' && args.length === 1) return console.log(usage);
  const importApp = action === 'import' && args.length === 4;
  const updateApp = action === 'sync' && args.length === 5 && ['python', 'sketch'].includes(component);
  if ((!importApp && !updateApp) || !slug.test(app) || !slug.test(name) || !['adb', 'ssh'].includes(kind)) throw new Error(usage);
  const temp = await mkdtemp(join(tmpdir(), 'uno-q-import-'));
  try {
    const archive = await packageApp(app, temp, name, component);
    const digest = createHash('sha256').update(await readFile(archive)).digest('hex');
    const board = await transport(kind);
    board.shell(requireBoard);
    if (importApp) requireNewName(board, name);
    else writableApp(board, name);
    const stage = board.shell(`${requireBoard} && mktemp -d /tmp/uno-q.XXXXXX`, true);
    if (!/^\/tmp\/uno-q\.[A-Za-z0-9]{6}$/.test(stage)) throw new Error('Invalid board staging directory.');
    try {
      board.pushFiles([archive], stage);
      board.shell(`${requireBoard} && cd ${stage} && test "$(stat -c %u:%a .)" = "$(id -u):700" && ` +
        `echo '${digest}  source.tar' | sha256sum -c - && tar -xf source.tar`);
      if (importApp) {
        requireNewName(board, name);
        const result = JSON.parse(board.shell(`cd ${stage} && zip -qr ${name}.zip ${name} && arduino-app-cli app import --format json ${stage}/${name}.zip`, true));
        if (result.app_id !== `user:${name}`) throw new Error(`App Lab imported a different ID: ${result.app_id}.`);
        board.shell(`arduino-app-cli app details --format json user:${name}`);
      } else {
        sync(board, writableApp(board, name), stage, name, component);
      }
    } finally { board.shell(`${requireBoard} && rm -rf ${stage}`); }
  } finally { await rm(temp, { recursive: true, force: true }); }
}

try { await main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exitCode = 1; }
