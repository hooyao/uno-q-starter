import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const nativeSpawn = childProcess.spawnSync;
const artifacts = ['image.tar', 'loader.elf', 'sketch.elf-zsk.bin', 'flash_sketch.cfg'];
const receipt = `other ${'a'.repeat(64)}`;
const stage = '/tmp/uno-q.abc123';
const bundle = 'out/example/release-abc123';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'uno-q-ssh-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ['shared/firmware', '.local', 'apps/example/firmware/sketch', 'apps/example/linux/python', bundle]) {
    await mkdir(join(root, dir), { recursive: true });
  }
  for (const name of ['dev', 'runtime', 'speed-board', 'uno-q']) {
    await copyFile(new URL(`../shared/${name}.mjs`, import.meta.url), join(root, `shared/${name}.mjs`));
  }
  for (const path of ['shared/firmware/Dockerfile', 'shared/firmware/compile.sh', 'apps/example/firmware/sketch/sketch.ino',
    'apps/example/linux/python/main.py', 'apps/example/linux/Dockerfile']) await writeFile(join(root, path), 'fixture');
  await writeFile(join(root, '.local/board.json'), JSON.stringify({ ssh: { host: 'fixture.invalid', user: 'test' } }));
  await Promise.all(artifacts.map(name => writeFile(join(root, bundle, name), name)));
  await writeFile(join(root, bundle, 'SHA256SUMS'), artifacts.map(name => `${createHash('sha256').update(name).digest('hex')}  ${name}\n`).join(''));
  const dev = await import(pathToFileURL(join(root, 'shared/dev.mjs')));
  const uno = await import(pathToFileURL(join(root, 'shared/uno-q.mjs')));
  const ssh = [], scp = [], builds = [];
  const source = await dev.pythonSource(join(root, 'apps/example/linux/python'));
  const fixture = { ssh, scp, builds, root, revision: source.revision, fields: ['idle', '0', receipt, 'missing', '', ''],
    dev: (...args) => dev.main([args[0], 'example', 'ssh', ...args.slice(1)]),
    transfer: () => uno.main(['transfer', 'ssh', bundle]) };
  const stub = t.mock.method(childProcess, 'spawnSync', (program, args, options) => {
    let stdout = '';
    if (program === 'ssh') {
      assert.equal(args.at(-2), 'test@fixture.invalid');
      const command = args.at(-1);
      ssh.push(command);
      if (fixture.reject?.(command)) return { status: 1 };
      if (command.includes('mktemp -d /tmp/uno-q.')) stdout = stage;
      else if (command.includes('stop-generation') && options.stdio[1] === 'pipe') stdout = [...fixture.fields, ''].join('\0');
    } else if (program === 'scp') {
      assert.equal(args.at(-1), `test@fixture.invalid:${stage}/`);
      const paths = args.filter(arg => arg.startsWith('./')).map(arg => resolve(options.cwd, arg));
      assert.ok(paths.every(path => existsSync(path)));
      scp.push(paths.map(path => basename(path)));
    } else if (program === process.execPath && args[1] === 'build') {
      builds.push(args.slice(2));
      stdout = `Bundle: ${bundle}\nImage: uno-q/example:release-abc123`;
    } else if (program === 'tar') return nativeSpawn(program, args, options);
    else assert.fail(`Unexpected process: ${program}`);
    return { status: 0, stdout };
  });
  syncBuiltinESMExports();
  t.after(() => { stub.mock.restore(); syncBuiltinESMExports(); });
  return fixture;
}

test('full speed deploy sends all changed files in one SCP and uses seven SSH commands', async t => {
  const f = await fixture(t);
  await f.dev('deploy', 'all', '--confirm-flash');
  assert.deepEqual(f.builds, [['example', '--incremental']]);
  assert.deepEqual(f.scp, [[...artifacts, 'SHA256SUMS', 'python.tar']]);
  assert.equal(f.ssh.length, 7);
  const [snapshot, stage, load, flash, extract, cleanup, activate] = f.ssh;
  for (const query of ['device-tree/model', 'stop-generation', '/firmware', 'app ps', 'docker image inspect', 'docker container inspect', 'readlink']) assert.ok(snapshot.includes(query), query);
  assert.match(stage, /mktemp -d/);
  assert.match(load, /sha256sum .*docker load .*docker tag/s);
  assert.match(flash, /flock .*stop-generation.*sha256sum .*app ps .*\.\/bin\/openocd/s);
  assert.match(extract, /sha256sum .*tar --no-same-owner/s);
  assert.match(cleanup, /rm -rf -- \/tmp\/uno-q\.abc123/);
  assert.match(activate, /flock .*stop-generation.*app ps .*docker restart/s);
});

test('Linux-only source update sends no MCU or image bytes; firmware-only plan never queries Docker', async t => {
  const f = await fixture(t);
  await f.dev('plan', 'firmware');
  assert.equal(f.ssh.length, 1);
  assert.doesNotMatch(f.ssh.pop(), /docker/);
  f.fields[3] = 'built';
  await f.dev('deploy', 'linux');
  assert.deepEqual(f.builds, []);
  assert.deepEqual(f.scp, [['python.tar']]);
  assert.equal(f.ssh.length, 5);
  assert.doesNotMatch(f.ssh.join('\n'), /\/firmware|openocd|docker load/);
});

test('unchanged Linux deploy ends after the read-only snapshot', async t => {
  const f = await fixture(t);
  f.fields = ['idle', '0', '', 'built', `releases/${f.revision}`, 'ready'];
  await f.dev('deploy', 'linux');
  assert.equal(f.ssh.length, 1);
  assert.deepEqual(f.builds, []);
  assert.deepEqual(f.scp, []);
});

test('missing permission, stopped state, and App Lab ownership prevent staging', async t => {
  const f = await fixture(t);
  await assert.rejects(f.dev('deploy', 'firmware'), /--confirm-flash/);
  for (const lab of ['busy', 'unknown']) {
    f.fields[0] = lab;
    await assert.rejects(f.dev('deploy', 'firmware', '--confirm-flash'), /App Lab/);
  }
  f.fields[0] = 'idle';
  f.fields[1] = 'stopped';
  await assert.rejects(f.dev('deploy', 'linux'), /stopped/);
  assert.equal(f.ssh.length, 4);
  assert.deepEqual(f.scp, []);
  assert.deepEqual(f.builds, []);
});

test('standalone transfer verifies all files and integrated load failure cleans up without flashing or activating', async t => {
  const f = await fixture(t);
  await f.transfer();
  assert.equal(f.ssh.length, 2);
  assert.deepEqual(f.scp, [[...artifacts, 'SHA256SUMS']]);
  assert.match(f.ssh.at(-1), /sha256sum --strict -c SHA256SUMS/);
  f.ssh.length = 0;
  f.reject = cmd => cmd.includes('docker load');
  await assert.rejects(f.dev('deploy', 'all', '--confirm-flash'), /ssh failed/);
  assert.equal(f.ssh.length, 4);
  assert.match(f.ssh.at(-1), /rm -rf -- \/tmp\/uno-q\.abc123/);
  assert.doesNotMatch(f.ssh.join('\n'), /openocd|docker restart/);
});

const shell = process.platform === 'win32' ? join(process.env.ProgramFiles, 'Git/bin/sh.exe') : '/bin/sh';
const haveBoardTools = existsSync(shell) && nativeSpawn(shell, ['-c', 'python3 -V && sha256sum --version'], { stdio: 'ignore' }).status === 0;

test('board shell rejects corrupt bytes, a concurrent Stop, and a newly active App Lab', { skip: !haveBoardTools && 'needs sh, python3 and GNU sha256sum' }, async t => {
  const f = await fixture(t);
  await f.dev('deploy', 'all', '--confirm-flash');
  const [snapshot, , load, flash, extract, , activate] = f.ssh;
  const state = join(f.root, 'home/.local/share/uno-q/dev');
  await mkdir(join(state, 'example'), { recursive: true });
  await writeFile(join(state, 'firmware'), receipt);
  await writeFile(join(f.root, 'model'), 'Arduino UNO Q\0');
  function run(command, apps = '[]') {
    const stubs = `export HOME="$PWD/home"
uname() { echo aarch64; }
id() { echo 123; }
stat() { echo 123:700; }
install() { mkdir -p "$4"; }
flock() { (eval "$8"); }
timeout() { printf '%s' "$APP_STATUS"; }
docker() { case "$1 $2" in 'image inspect') echo linux/arm64;; 'container inspect') return 1;; *) echo "docker $*";; esac; }`;
    return nativeSpawn(shell, ['-c', `${stubs}\n${command.replaceAll('/proc/device-tree/model', 'model').replaceAll(stage, bundle).replaceAll('/opt/openocd', 'unused-openocd')}`],
      { cwd: f.root, encoding: 'utf8', env: { ...process.env, APP_STATUS: `{"apps":${apps}}` } });
  }
  const observed = run(snapshot);
  assert.equal(observed.status, 0, observed.stderr);
  assert.deepEqual(observed.stdout.split('\0'), ['idle', '0', receipt, 'built', '', '', '']);
  assert.match(run(snapshot, '{}').stdout, /^unknown\0/);
  const good = run(load);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /image.tar: OK[\s\S]*docker load[\s\S]*docker tag/);
  await writeFile(join(f.root, bundle, 'image.tar'), 'corrupt image');
  const bad = run(load);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout, /image.tar: FAILED/);
  assert.doesNotMatch(bad.stdout, /docker load/);
  await writeFile(join(f.root, bundle, 'python.tar'), 'corrupt source');
  assert.match(run(extract).stdout, /python.tar: FAILED/);
  assert.ok(!existsSync(join(state, 'example/source')));
  const busy = run(flash, '[{"id":"running"}]');
  assert.notEqual(busy.status, 0);
  assert.match(busy.stderr, /App Lab is active/);
  await mkdir(join(state, 'example/source/releases', f.revision), { recursive: true });
  const blockedActivation = run(activate, '[{"id":"running"}]');
  assert.notEqual(blockedActivation.status, 0);
  assert.match(blockedActivation.stderr, /App Lab is active/);
  assert.ok(!existsSync(join(state, 'example/source/current')));
  await writeFile(join(f.root, bundle, 'loader.elf'), 'corrupt loader');
  const corrupt = run(flash);
  assert.notEqual(corrupt.status, 0);
  assert.match(corrupt.stdout, /loader.elf: FAILED/);
  await writeFile(join(state, 'example/stop-generation'), 'stopped later');
  const stopped = run(flash);
  assert.notEqual(stopped.status, 0);
  assert.match(stopped.stderr, /Stop canceled/);
  assert.equal(await readFile(join(state, 'firmware'), 'utf8'), receipt);
});
