import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRuntime } from './runtime.mjs';
import { appLabIsRunning, flashPrepared, requireBoard, transport } from './uno-q.mjs';
import { armSpeed, lockSpeed, speedState, speedToken, stopSpeed } from './speed-board.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const state = speedState;
const firmwareReceipt = `"${state}/firmware"`;
const usage = `Usage:
  node shared/dev.mjs <plan|deploy> <app-id> <ssh|adb> [all|firmware|linux] [--confirm-flash]
  node shared/dev.mjs <stop|arm> <app-id> <ssh|adb>`;

function run(program, args, capture = false) {
  const result = spawnSync(program, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${program} failed (${result.status ?? result.signal}).`);
  return result.stdout?.trim();
}

const cli = (args, capture = false) => run(process.execPath, ['shared/uno-q.mjs', ...args], capture);
const digest = (data) => createHash('sha256').update(data).digest('hex');
const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;

async function files(directory, ignore = () => false, prefix = '') {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const result = [];
  for (const entry of entries) {
    const path = `${prefix}${entry.name}`;
    if (['__pycache__', '.git', '.local'].includes(entry.name) || /^\.env(?:\.|$)|\.py[co]$/.test(entry.name) || ignore(path)) continue;
    const local = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await files(local, ignore, `${path}/`));
    else if (entry.isFile()) result.push([path, await readFile(local)]);
    else throw new Error(`Use regular files and directories for development inputs: ${path}.`);
  }
  return result;
}

function fingerprint(records) {
  return digest(JSON.stringify(records.map(([path, bytes]) => [path, digest(bytes)])));
}

export async function pythonSource(directory) {
  const records = await files(directory);
  if (!records.some(([path]) => path === 'main.py')) throw new Error('Missing linux/python/main.py for bind-mount development.');
  if (records.some(([path]) => path === 'requirements.txt')) throw new Error('Put requirements.txt under linux/, outside linux/python/.');
  return { records, revision: fingerprint(records) };
}

export async function stagePython(board, app, { revision, records }) {
  const workRoot = join(root, '.local', 'work');
  await mkdir(workRoot, { recursive: true });
  const work = await mkdtemp(join(workRoot, 'python-'));
  try {
    const src = join(work, 'src');
    await mkdir(src);
    for (const [path, bytes] of records) {
      const dest = join(src, path);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, bytes);
    }
    const archive = join(work, 'python.tar');
    const localPath = (path) => relative(root, path).replaceAll('\\', '/');
    run('tar', ['-cf', localPath(archive), '-C', localPath(src), '.']);
    const hash = digest(await readFile(archive));
    const stage = board.shell(`${requireBoard} && mktemp -d /tmp/uno-q.XXXXXX`, true);
    if (!/^\/tmp\/uno-q\.[a-zA-Z0-9]{6}$/.test(stage)) throw new Error('Invalid board stage.');
    try {
      board.pushFiles([archive], stage);
      board.shell(`set -eu; cd ${stage}; printf '%s  python.tar\\n' ${hash} | sha256sum -c -; ` +
        `dest="${state}/${app}/source/releases"; install -d -m 0755 "$dest"; ` +
        `if [ ! -d "$dest/${revision}" ]; then tmp=$(mktemp -d "$dest/.incoming.XXXXXX"); ` +
        `trap 'rm -rf -- "$tmp"' EXIT; tar --no-same-owner --no-same-permissions -xf python.tar -C "$tmp"; ` +
        `chmod -R a+rX "$tmp"; mv -T -- "$tmp" "$dest/${revision}"; fi`);
    } finally {
      board.shell(`rm -rf -- ${stage}`);
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function activateLinux(board, app, linux, token) {
  const name = `uno-q-dev-${app}`;
  const image = quote(linux.image);
  const current = quote(`releases/${linux.source.revision}`);
  const runtimeKey = linux.runtime?.key ?? '';
  const runtimeFlags = (linux.runtime?.flags ?? []).map(quote).join(' ');
  const runtimeArgs = (linux.runtime?.args ?? []).map(quote).join(' ');
  const routerSocket = '/var/run/arduino-router.sock';
  const bridgeSetup = linux.runtime?.arduinoBridge ?
    `test -S ${routerSocket} || { echo 'Arduino Router socket is not available.' >&2; exit 1; }; bridge_gid=$(stat -c %g ${routerSocket})` : '';
  const bridgeFlags = linux.runtime?.arduinoBridge ?
    `--mount type=bind,source=${routerSocket},target=${routerSocket},readonly --group-add "$bridge_gid"` : '';
  board.shell(lockSpeed(`set -eu
source="${state}/${app}/source"
test -d "$source/releases/${linux.source.revision}"
${bridgeSetup}
image=${image}
name=${name}
owner=$(docker container inspect --format '{{index .Config.Labels "io.uno-q.dev-app"}}' "$name" 2>/dev/null || true)
if [ "$owner" != ${app} ] && docker container inspect "$name" >/dev/null 2>&1; then
  echo 'The development container name belongs to another workload.' >&2
  exit 1
fi
id=$(docker image inspect --format '{{.Id}}' "$image")
ready_log=${linux.runtime ? quote(linux.runtime.readyLog ?? '') : '$(docker image inspect --format \'{{with index .Config.Labels "io.uno-q.ready-log"}}{{.}}{{end}}\' "$image")'}
old=$(docker container inspect --format '{{.Image}}' "$name" 2>/dev/null || true)
old_runtime=$(docker container inspect --format '{{with index .Config.Labels "io.uno-q.dev-runtime"}}{{.}}{{end}}' "$name" 2>/dev/null || true)
mount=$(docker container inspect --format '{{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}} {{.RW}}{{end}}{{end}}' "$name" 2>/dev/null || true)
link=$(mktemp -d "$source/.next.XXXXXX")
trap 'rm -rf -- "$link"' EXIT
previous=$(readlink "$source/current" || true)
switch_source() {
  ln -s "$1" "$link/current" && mv -Tf "$link/current" "$source/current"
}
restore_source() {
  if [ -n "$previous" ]; then switch_source "$previous"; else rm -f "$source/current"; fi
}
is_running() {
  test "$(docker container inspect --format '{{.State.Running}}' "$name")" = true
}
ready() {
  if [ -z "$ready_log" ]; then sleep 3; is_running; return; fi
  started=$(docker container inspect --format '{{.State.StartedAt}}' "$name") || return 1
  for i in $(seq 1 40); do
    is_running || return 1
    if docker logs --since "$started" "$name" 2>&1 | grep -Fq -- "$ready_log"; then return 0; fi
    sleep 0.25
  done
  return 1
}
if [ "$old" = "$id" ] && [ "$old_runtime" = ${quote(runtimeKey)} ] && [ "$mount" = "$source false" ]; then
  switch_source ${current}
  if docker restart --time 2 "$name" && ready; then exit 0; fi
  docker logs --tail 15 "$name" >&2 || true
  restore_source
  docker restart --time 2 "$name" >&2 || true
else
  saved="$name-previous-\${link##*.}"
  if [ -n "$old" ]; then
    docker stop --time 2 "$name" >/dev/null
    docker rename "$name" "$saved"
  fi
  if switch_source ${current} && docker run -d --pull never --label io.uno-q.dev-app=${app} \\
    --label io.uno-q.dev-runtime=${quote(runtimeKey)} --name "$name" \\
    --mount "type=bind,source=$source,target=/app,readonly" ${bridgeFlags} ${runtimeFlags} "$image" ${runtimeArgs} && ready; then
    if [ -n "$old" ]; then docker rm "$saved" >/dev/null; fi
    exit 0
  fi
  docker logs --tail 15 "$name" >&2 || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  restore_source
  if [ -n "$old" ]; then docker rename "$saved" "$name" && docker start "$name" >&2; fi
fi
echo 'The Linux process did not stay running.' >&2
exit 1`, { app, token }));
}

async function main(args) {
  const [action, app, via, ...options] = args;
  const confirmation = options.at(-1) === '--confirm-flash';
  if (confirmation) options.pop();
  const target = options[0] ?? 'all';
  const validAction = ['stop', 'arm'].includes(action) ? args.length === 3 : ['plan', 'deploy'].includes(action) && options.length <= 1 &&
    ['all', 'firmware', 'linux'].includes(target) && !(action === 'plan' && confirmation);
  if (!validAction || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(app ?? '') || !['ssh', 'adb'].includes(via)) {
    throw new Error(usage);
  }

  const board = await transport(via);
  board.shell(`${requireBoard} && test "$(id -u)" != 0`);
  if (action === 'stop') return stopSpeed(board, app);
  if (action === 'arm') {
    if (appLabIsRunning(board)) throw new Error('Stop the active App Lab app before arming speed mode.');
    return armSpeed(board, app);
  }
  const token = speedToken(board, app);
  const appDir = join(root, 'apps', app);
  let firmware;
  let linux;
  if (target !== 'linux') {
    const records = await files(join(appDir, 'firmware'));
    if (!records.some(([path]) => path === 'sketch/sketch.ino')) throw new Error('Missing MCU sketch.');
    const tools = await Promise.all(['Dockerfile', 'compile.sh'].map(async name => {
      const path = `shared/firmware/${name}`;
      return [path, await readFile(join(root, path))];
    }));
    const revision = fingerprint([...records, ...tools]);
    const receipt = `${app} ${revision}`;
    const installed = board.shell(`if [ -f ${firmwareReceipt} ]; then cat ${firmwareReceipt}; fi`, true);
    const status = !/^[a-z0-9]+(?:-[a-z0-9]+)* [a-f0-9]{64}$/.test(installed) ? 'unknown' : installed === receipt ? 'unchanged' : 'changed';
    firmware = { receipt, status, build: status === 'changed' || (status === 'unknown' && target === 'firmware') };
  }
  if (target !== 'firmware') {
    const dir = join(appDir, 'linux');
    const runtime = await readRuntime(dir);
    const recipe = await files(dir, (path) => path === 'python' || (runtime && path === 'runtime.json'));
    if (!recipe.some(([path]) => path === 'Dockerfile')) throw new Error('Missing Linux Dockerfile.');
    const source = await pythonSource(join(dir, 'python'));
    const builtImage = `uno-q/${app}:dev-${fingerprint(recipe)}`;
    const name = `uno-q-dev-${app}`;
    const lookup = (ref) => `docker image inspect --format '{{if and (eq .Os "linux") (eq .Architecture "arm64")}}{{.Id}}{{end}}' ${quote(ref)} 2>/dev/null`;
    const baseLookup = runtime?.base ? `id=$(${lookup(runtime.base)}) || id=; if [ -n "$id" ]; then printf '%s\\n' "$id" base; exit 0; fi; ` : '';
    const [imageId, kind] = board.shell(`docker info --format '{{.Architecture}}' >/dev/null || exit 1; ` +
      `${baseLookup} ${lookup(builtImage)} || true`, true).split(/\r?\n/);
    const image = kind === 'base' ? runtime.base : builtImage;
    const [installed, running] = board.shell(`src="${state}/${app}/source"; ` +
      `if [ -d "$src/current" ]; then readlink "$src/current" || echo missing; else echo missing; fi; ` +
      `if [ "$(docker container inspect --format '{{.State.Running}} {{.Image}} {{index .Config.Labels "io.uno-q.dev-app"}} {{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}} {{.RW}}{{end}}{{end}}|{{with index .Config.Labels "io.uno-q.dev-runtime"}}{{.}}{{end}}' ${name} 2>/dev/null)" = "true ${imageId} ${app} $src false|${runtime?.key ?? ''}" ]; then echo ready; fi`, true).split(/\r?\n/);
    linux = { source, image, runtime, base: kind === 'base', build: !imageId, upload: installed !== `releases/${source.revision}`, running: !!imageId && running === 'ready' };
  }

  if (firmware) {
    if (firmware.status === 'unknown' && !firmware.build) console.log('STM32: skipped (no verified receipt; select firmware explicitly to initialize)');
    else console.log(`STM32: ${firmware.build ? 'build and flash' : 'unchanged'}`);
  }
  if (linux) console.log(`Linux image: ${linux.build ? 'build and load' : linux.base ? 'reuse pinned base' : 'reuse'}\nPython source: ${linux.upload ? 'upload' : 'unchanged'}`);
  const activate = linux && (linux.build || linux.upload || !linux.running);
  if ((firmware?.build || activate) && appLabIsRunning(board)) {
    const reason = 'App Lab has a running app. Use App Lab Run and Stop, or stop its app before direct deployment.';
    if (action === 'plan') return console.log(`Blocked: ${reason}`);
    throw new Error(reason);
  }
  if (linux) console.log(`Linux container: ${activate ? 'start or restart' : 'leave running'}`);
  if (action === 'plan') return;
  if (firmware?.build && !confirmation) throw new Error('Pass --confirm-flash to update the MCU, or select linux only.');

  if (firmware?.build || linux?.build) {
    const component = firmware?.build && linux?.build ? [] : [firmware?.build ? 'firmware' : 'linux'];
    const built = cli(['build', app, ...component, ...(firmware?.build ? ['--incremental'] : [])], true);
    console.log(built);
    const bundle = built.match(/^Bundle: (out\/[a-z0-9-]+\/release-[a-zA-Z0-9]+)\s*$/m)?.[1];
    const transfer = cli(['transfer', via, bundle ?? ''], true);
    console.log(transfer);
    const stage = transfer.match(/^Board stage: (uno-q\.[a-zA-Z0-9]{6})\s*$/m)?.[1];
    if (!stage) throw new Error('Missing board stage.');
    if (linux?.build) {
      const release = built.match(/^Image: (uno-q\/[a-z0-9-]+:release-[a-z0-9]+)\s*$/m)?.[1];
      if (!release) throw new Error('Missing image tag.');
      cli(['load', via, stage]);
      board.shell(`test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' ${release})" = linux/arm64 && docker tag ${release} ${linux.image}`);
    }
    if (firmware?.build) flashPrepared(board, stage, { app, token, receipt: firmware.receipt });
    board.shell(`rm -rf -- /tmp/${stage}`);
  }
  if (linux?.upload) await stagePython(board, app, linux.source);
  if (activate) {
    if (appLabIsRunning(board)) throw new Error('App Lab started an app during deployment. Stop it before direct activation.');
    activateLinux(board, app, linux, token);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
