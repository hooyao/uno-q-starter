import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLinuxBuildInputs } from './runtime.mjs';
import { lockSpeed, requireIdle, speedState } from './speed-board.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const linux = ['image.tar'];
const firmware = ['loader.elf', 'sketch.elf-zsk.bin', 'flash_sketch.cfg'];
const full = [...linux, ...firmware];
const variants = [full, linux, firmware];
const deviceModel = `tr -d '\\000' </proc/device-tree/model`;
export const requireBoard = `test "$(uname -m)" = aarch64 && case "$(${deviceModel})" in 'Arduino UnoQ'|'Arduino UNO Q') true;; *) echo 'Target is not an Arduino UNO Q.' >&2; false;; esac`;
export const requireSpeedBoard = `${requireBoard} && test "$(id -u)" != 0`;
const usage = `Usage:
  node shared/uno-q.mjs build <app-id> [firmware|linux] [--incremental]
  node shared/uno-q.mjs probe <ssh|adb>
  node shared/uno-q.mjs transfer <ssh|adb> <local-bundle>
  node shared/uno-q.mjs load <ssh|adb> <board-stage>
  node shared/uno-q.mjs flash <ssh|adb> <board-stage> --confirm-flash`;

function run(program, args, capture = false, cwd = root) {
  const result = spawnSync(program, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${program} failed (${result.status ?? result.signal}).`);
  return capture ? result.stdout.trim() : undefined;
}

async function checksum(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function manifest(bundle, artifacts) {
  return (await Promise.all(artifacts.map(async (name) => {
    const file = join(bundle, name);
    const info = await lstat(file);
    if (!info.isFile() || info.size === 0) throw new Error(`Invalid artifact: ${name}.`);
    return `${await checksum(file)}  ${name}\n`;
  }))).join('');
}

function dockerProcess(context, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['--context', context, ...args], { cwd: root, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code, signal) => code === 0 ? resolve() : reject(new Error(`Docker ${args[0]} failed (${code ?? signal}).`)));
  });
}

function buildx(context, args) {
  return dockerProcess(context, ['buildx', 'build', '--builder', context, ...args]);
}

async function waitJobs(jobs) {
  const failed = (await Promise.allSettled(jobs)).find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
}

const firmwareArgs = ['--platform', 'linux/amd64', '--file', 'shared/firmware/Dockerfile', '--build-context', 'firmware-tools=shared/firmware'];

function imageId(context, tag) {
  const result = spawnSync('docker', ['--context', context, 'image', 'inspect', '--format', '{{.Id}}', tag], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (result.error) throw result.error;
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function bindMount(path, target, readOnly = false) {
  const source = resolve(root, path);
  if (/[,\r\n]/.test(source)) throw new Error('Docker bind paths cannot contain commas or line breaks.');
  return `type=bind,source=${source},target=${target}${readOnly ? ',readonly' : ''}`;
}

async function buildSpeedFirmware(context, app, appFirmware, output) {
  const tools = join(root, 'shared', 'firmware');
  const recipe = await readFile(join(tools, 'Dockerfile'));
  const tag = `uno-q/firmware-toolchain:${createHash('sha256').update(recipe).digest('hex').slice(0, 16)}`;
  const current = imageId(context, tag);
  const snapshot = `${output}/.firmware-inputs`;
  try {
    const jobs = [buildx(context, [...firmwareArgs, '--target', 'firmware-inputs', '--output', `type=local,dest=${snapshot}`, appFirmware])];
    if (!current) jobs.push(buildx(context, [...firmwareArgs, '--target', 'toolchain', '--load', '--tag', tag, tools]));
    await waitJobs(jobs);
    const compiler = current ?? imageId(context, tag);
    if (!compiler) throw new Error('The firmware toolchain image was not loaded.');
    const fingerprint = createHash('sha256').update(JSON.stringify([root, app, compiler]));
    for (const file of ['compile.sh', 'sync-build.py', 'workspace_cache.py']) fingerprint.update(await readFile(join(tools, file)));
    const key = fingerprint.digest('hex').slice(0, 16);
    const backup = join(root, '.cache', 'firmware', key);
    await mkdir(backup, { recursive: true });
    await mkdir(join(root, output, 'firmware'));
    await dockerProcess(context, ['run', '--rm', '--platform', 'linux/amd64', '--network', 'none',
      '--mount', `type=volume,source=uno-q-fw-src-${key},target=/src`,
      '--mount', `type=volume,source=uno-q-fw-build-${key},target=/build-cache`,
      '--mount', bindMount(join(snapshot, 'src'), '/input', true), '--mount', bindMount(tools, '/tools', true),
      '--mount', bindMount(backup, '/host-cache'),
      '--mount', bindMount(join(output, 'firmware'), '/artifacts'), '--entrypoint', 'python3', compiler, '-B', '/tools/sync-build.py']);
  } finally {
    await rm(join(root, snapshot), { recursive: true, force: true });
  }
}

export function localDockerContext() {
  const context = run('docker', ['context', 'show'], true);
  const host = process.env.DOCKER_HOST || run('docker', ['context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'], true);
  if (!/^(?:unix:\/\/|npipe:\/\/)/.test(host)) throw new Error('Select a local Docker context.');
  if (!['linux/x86_64', 'linux/amd64'].includes(run('docker', ['info', '--format', '{{.OSType}}/{{.Architecture}}'], true))) {
    throw new Error('Use an x86-64 engine in Linux container mode.');
  }
  return context;
}

async function build(app, component, incremental) {
  if (component !== undefined && !['linux', 'firmware'].includes(component)) throw new Error('Select firmware or linux.');
  const artifacts = component === 'linux' ? linux : component === 'firmware' ? firmware : full;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(app || '')) throw new Error('Invalid app ID.');
  const appDir = join('apps', app);
  if (component !== 'linux') await stat(join(root, appDir, 'firmware', 'sketch', 'sketch.ino'));
  if (component !== 'firmware') await checkLinuxBuildInputs(join(root, appDir, 'linux'));
  const context = localDockerContext();
  const parent = join(root, 'out', app);
  await mkdir(parent, { recursive: true });
  const bundle = await mkdtemp(join(parent, 'release-'));
  const output = relative(root, bundle).split('\\').join('/');
  const image = `uno-q/${app}:${output.split('/').at(-1).toLowerCase()}`;

  const jobs = [];
  if (component !== 'linux') {
    const appFirmware = join(appDir, 'firmware');
    jobs.push(incremental ? buildSpeedFirmware(context, app, appFirmware, output) :
      buildx(context, [...firmwareArgs, '--output', `type=local,dest=${output}/firmware`, appFirmware]));
  }
  if (component !== 'firmware') jobs.push(buildx(context, ['--platform', 'linux/arm64', '--tag', image,
    '--output', `type=docker,dest=${output}/image.tar`, join(appDir, 'linux')]));
  await waitJobs(jobs);
  if (component !== 'linux') {
    for (const name of await readdir(join(bundle, 'firmware'))) await rename(join(bundle, 'firmware', name), join(bundle, name));
    await rmdir(join(bundle, 'firmware'));
  }
  if (component !== 'firmware') await writeFile(join(bundle, 'image-ref.txt'), `${image}\n`);
  await writeFile(join(bundle, 'SHA256SUMS'), await manifest(bundle, artifacts));
  console.log(`Bundle: ${output}`);
  if (component !== 'firmware') console.log(`Image: ${image}`);
}

export async function transport(kind) {
  if (!['ssh', 'adb'].includes(kind)) throw new Error('Select ssh or adb.');
  let config;
  try {
    config = JSON.parse(await readFile(join(root, '.local', 'board.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Copy config/board.example.json to .local/board.json.');
    throw new Error('Use valid JSON in .local/board.json.');
  }

  if (kind === 'ssh') {
    const { host, user, port = 22, configFile } = config?.ssh ?? {};
    if (typeof host !== 'string' || host === 'uno-q.example.invalid' || !/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(host)
      || typeof user !== 'string' || !/^[a-z_][a-z0-9_-]*$/.test(user)
      || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Set ssh.host, ssh.user, and ssh.port in .local/board.json.');
    }
    const address = `${user}@${host}`;
    const options = ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10'];
    if (configFile !== undefined) {
      if (typeof configFile !== 'string' || !configFile || /[\0\r\n]/.test(configFile)) throw new Error('Set ssh.configFile to a local OpenSSH config file.');
      const path = resolve(root, configFile);
      if (!(await lstat(path)).isFile()) throw new Error('ssh.configFile must be a regular file.');
      options.push('-F', path);
    }
    return {
      shell: (command, capture) => run('ssh', [...options, '-p', String(port), address, command], capture),
      pushFiles(files, directory) {
        const cwd = dirname(files[0]);
        const sources = files.map(file => `./${relative(cwd, file).split(sep).join('/')}`);
        run('scp', [...options, '-P', String(port), ...sources, `${address}:${directory}/`], false, cwd);
      },
    };
  }

  const { serial } = config?.adb ?? {};
  if (typeof serial !== 'string' || serial === 'YOUR_USB_SERIAL' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(serial)) {
    throw new Error('Set adb.serial to the USB serial in .local/board.json.');
  }
  const adb = (args, capture) => run('adb', ['-s', serial, ...args], capture);
  if (adb(['get-state'], true) !== 'device') throw new Error('The selected ADB device is not ready.');
  return {
    shell: (command, capture) => adb(['shell', '-T', command], capture),
    pushFiles: (files, directory) => adb(['push', ...files, `${directory}/`]),
  };
}

function stagePath(value) {
  if (!/^uno-q\.[a-zA-Z0-9]{6}$/.test(value ?? '')) throw new Error('Use the board stage ID printed by transfer.');
  return `/tmp/${value}`;
}

export function enterStage(stageId) {
  const stage = stagePath(stageId);
  return `test ! -L ${stage} && cd ${stage} && test "$(stat -c %u:%a .)" = "$(id -u):700"`;
}

function verifyStage(stageId, allowed, consume) {
  const cases = allowed.map((names) => {
    const files = names.map((name) => `test -f ${name} && test ! -L ${name}`).join(' && ');
    return `'${names.join('\n')}') ${files};;`;
  }).join('\n');
  const sums = consume ? `awk '${consume.map(name => `$2 == "${name}"`).join(' || ')}' SHA256SUMS | sha256sum --strict -c -` : 'sha256sum --strict -c SHA256SUMS';
  return `${enterStage(stageId)} && ` +
    `test -f SHA256SUMS && test ! -L SHA256SUMS && ! LC_ALL=C grep -Eqv '^[0-9a-f]{64}  [a-zA-Z0-9_.-]+$' SHA256SUMS && case "$(cut -c67- SHA256SUMS)" in ${cases}\n*) false;; esac && ${sums}`;
}

export async function readBundle(path) {
  if (isAbsolute(path)) throw new Error('Use the bundle path relative to the repository.');
  const bundle = resolve(root, path);
  if (!/^out[\\/][a-z0-9-]+[\\/]release-[a-zA-Z0-9]+$/.test(relative(root, bundle))) {
    throw new Error('Use the bundle path printed by build.');
  }
  const expected = await readFile(join(bundle, 'SHA256SUMS'), 'utf8');
  const names = expected.trimEnd().split('\n').map((line) => line.slice(66));
  const artifacts = variants.find((files) => files.join('\n') === names.join('\n'));
  if (!artifacts || expected !== await manifest(bundle, artifacts)) throw new Error('The local bundle does not match its checksums.');
  return { files: [...artifacts, 'SHA256SUMS'].map(name => join(bundle, name)), artifacts };
}

export function createStage(board, files) {
  const remote = board.shell(`${requireBoard} && mktemp -d /tmp/uno-q.XXXXXX`, true);
  const id = basename(remote);
  const stage = stagePath(id);
  if (stage !== remote) throw new Error('Invalid board stage.');
  try {
    board.pushFiles(files, stage);
    return id;
  } catch (error) {
    board.shell(`${requireBoard} && rm -rf -- ${stage}`);
    throw error;
  }
}

async function transfer(board, path) {
  const { files, artifacts } = await readBundle(path);
  const id = createStage(board, files);
  const stage = stagePath(id);
  board.shell(`${requireBoard} && { ${verifyStage(id, [artifacts])} || { rm -rf -- ${stage}; exit 1; }; }`);
  console.log(`Board stage: ${id}`);
}

export function loadPrepared(board, stageId, tags) {
  const tag = tags ? ` && test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' ${tags.release})" = linux/arm64 && docker tag ${tags.release} ${tags.image}` : '';
  board.shell(`${tags ? requireSpeedBoard : requireBoard} && ${verifyStage(stageId, [linux, full], tags && linux)} && docker load -i image.tar${tag}`);
}

export function flashPrepared(board, stageId, speed) {
  const stage = stagePath(stageId);
  const recordOwner = speed ? `printf '%s\\n' '${speed.app}' > "${speedState}/speed-mcu"` : `rm -f -- "${speedState}/speed-mcu"`;
  const receipt = speed ? `; tmp=$(mktemp "${speedState}/.firmware.XXXXXX"); ` +
    `printf '%s\\n' '${speed.receipt}' >"$tmp"; mv -Tf -- "$tmp" "${speedState}/firmware"` : '';
  const flash = lockSpeed(`set -eu; ${verifyStage(stageId, [firmware, full], speed && firmware)} || exit 1; ${requireIdle}; cd /opt/openocd; ` +
    `rm -f -- "${speedState}/firmware"; ${recordOwner}; ` +
    `./bin/openocd -d2 -s /opt/openocd -s /opt/openocd/share/openocd/scripts -f /opt/openocd/openocd_gpiod.cfg ` +
    `-c 'set filename ${stage}/loader.elf' -c 'set filename0 ${stage}/loader.elf' -c 'set filename1 ${stage}/sketch.elf-zsk.bin' ` +
    `-f ${stage}/flash_sketch.cfg${receipt}`, speed);
  return board.shell(`${speed ? requireSpeedBoard : requireBoard} && ${flash}`);
}

export async function main([action, ...args]) {
  if (action === '--help' && args.length === 0) return console.log(usage);
  if (action === 'build') {
    const incremental = args.at(-1) === '--incremental';
    if (incremental) args.pop();
    if ([1, 2].includes(args.length)) return build(args[0], args[1], incremental);
  }
  if (action === 'probe' && args.length === 1) {
    return (await transport(args[0])).shell(`${requireBoard} && uname -m && id && cat /etc/os-release && ${deviceModel} && echo`);
  }
  if (action === 'transfer' && args.length === 2) {
    return transfer(await transport(args[0]), args[1]);
  }
  if (action === 'load' && args.length === 2) {
    return loadPrepared(await transport(args[0]), args[1]);
  }
  if (action === 'flash' && args.length === 3 && args[2] === '--confirm-flash') {
    return flashPrepared(await transport(args[0]), args[1]);
  }
  throw new Error(usage);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
