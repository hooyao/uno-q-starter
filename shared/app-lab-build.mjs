import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDockerContext } from './uno-q.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const builderDir = join(root, 'shared', 'app-lab');
const runnerTag = 'ghcr.io/arduino/app-bricks/python-apps-base:0.13.2';
const runnerDigest = 'ghcr.io/arduino/app-bricks/python-apps-base@sha256:3e374c96d3366a07ad143290522387e3bf6132db691af96489fbc3897b87644a';
const volume = 'uno-q-app-lab-0141';

export async function checksum(path) {
  const hash = createHash('sha256');
  for await (const data of createReadStream(path)) hash.update(data);
  return hash.digest('hex');
}

async function hashDirectory(dir) {
  const hash = createHash('sha256');
  async function visit(path, prefix) {
    const entries = (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      const file = join(path, entry.name);
      const key = prefix + entry.name;
      if (entry.isDirectory()) await visit(file, `${key}/`);
      else if (entry.isFile()) hash.update(JSON.stringify([key, await checksum(file)]));
      else throw new Error(`Not a regular release input: ${file}`);
    }
  }
  await visit(dir, '');
  return hash.digest('hex');
}

function dockerCommand(context) {
  return (args, capture = false, quiet = false) => execFileSync('docker', ['--context', context, ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit'],
  })?.trim();
}

function image(docker, ref) {
  try {
    return JSON.parse(docker(['image', 'inspect', '--format', '{{json .}}', ref], true, true));
  } catch (error) {
    if (error.status !== 1) throw error;
    return undefined;
  }
}

function prepareRunner(docker) {
  const pinned = image(docker, runnerDigest);
  if (!pinned) docker(['pull', '--platform', 'linux/arm64', runnerDigest]);
  const base = pinned ?? image(docker, runnerDigest);
  if (base?.Os !== 'linux' || base.Architecture !== 'arm64') throw new Error('The pinned App Lab runner is not linux/arm64.');
  const existing = image(docker, runnerTag);
  if (existing && existing.Id !== base.Id) throw new Error('The local App Lab runner tag does not match the pinned ARM64 runner.');
  if (!existing) docker(['tag', runnerDigest, runnerTag]);
}

function bind(source, target, readOnly = false) {
  if (/[,\r\n]/.test(source)) throw new Error('Docker bind paths cannot contain commas or line breaks.');
  return `type=bind,source=${source},target=${target}${readOnly ? ',readonly' : ''}`;
}

export function requireAppStartMode(firmware) {
  if (firmware?.uploadProperties?.['build.boot_mode'] !== 'app' ||
      !firmware?.fqbn?.split(':').at(-1)?.split(',').includes('wait_linux_boot=app')) {
    throw new Error('App Lab firmware must use Wait for App so Stop does not restart the sketch.');
  }
}

export async function buildAppLabRelease(app, source, hasSketch) {
  const builderHash = await hashDirectory(builderDir);
  const key = createHash('sha256').update(JSON.stringify([await hashDirectory(source), builderHash, runnerDigest])).digest('hex');
  const label = `x86-${key.slice(0, 12)}`;
  const name = `${app}-${label}.ard`;
  const output = join(root, 'out', app, 'app-lab');
  const archive = join(output, name);
  const receipt = `${archive}.sha256`;
  await mkdir(output, { recursive: true });
  try {
    if ((await readFile(receipt, 'utf8')).trim() === await checksum(archive)) {
      console.log(`Release: ${relative(root, archive).split('\\').join('/')} (reused)`);
      return;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const context = localDockerContext();
  const docker = dockerCommand(context);
  prepareRunner(docker);
  const builder = `uno-q/app-lab-builder:${builderHash.slice(0, 12)}`;
  if (!image(docker, builder)) docker(['buildx', 'build', '--builder', context, '--platform', 'linux/amd64', '--load', '--tag', builder, builderDir]);
  docker(['volume', 'create', volume], true);
  const mount = docker(['volume', 'inspect', '--format', '{{.Mountpoint}}', volume], true);
  if (!mount?.startsWith('/') || /[,\r\n]/.test(mount)) throw new Error('Invalid Docker volume mountpoint.');
  const work = await mkdtemp(join(output, '.build-'));
  try {
    docker(['run', '--rm', '--platform', 'linux/amd64',
      '--mount', `type=volume,source=${volume},target=${mount}`,
      '--mount', bind('/var/run/docker.sock', '/var/run/docker.sock'),
      '--mount', bind(source, '/input', true), '--mount', bind(work, '/output'),
      '-e', `HOME=${mount}/home`, '-e', `XDG_CACHE_HOME=${mount}/cache`,
      '-e', `ARDUINO_APP_CLI__APPS_DIR=${mount}/apps`, builder, name, label]);
    const built = join(work, name);
    const entries = execFileSync('tar', ['-tzf', basename(built)], { cwd: work, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split(/\r?\n/);
    const top = name.slice(0, -4);
    if (!entries.includes(`${top}/release.yaml`) || !entries.includes(`${top}/src/python/main.py`) ||
        (hasSketch && !entries.includes(`${top}/prebuild/sketch.fw`))) throw new Error('The Arduino App Lab release is incomplete.');
    if (hasSketch) {
      const sketch = execFileSync('tar', ['-xOf', name, `${top}/prebuild/sketch.fw`], { cwd: work, maxBuffer: 16 * 1024 * 1024 });
      const firmware = execFileSync('tar', ['-xOjf', '-', 'sketch.fw/firmware.json'], { input: sketch, encoding: 'utf8' });
      requireAppStartMode(JSON.parse(firmware));
    }
    const digest = await checksum(built);
    await rename(built, archive);
    await writeFile(receipt, `${digest}\n`);
    console.log(`Release: ${relative(root, archive).split('\\').join('/')}`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
