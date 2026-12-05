import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pythonSource, stagePython } from '../../shared/dev.mjs';
import { readRuntime } from '../../shared/runtime.mjs';
import { transport } from '../../shared/uno-q.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const cli = ['shared/uno-q.mjs'];
const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;
if (process.argv.length !== 3 || process.argv[2] !== '--confirm-flash') {
  console.error('Usage: node apps/running-man/benchmark.mjs --confirm-flash');
  process.exit(1);
}
const { serial } = JSON.parse(readFileSync(join(root, '.local/board.json'), 'utf8')).adb;
if (typeof serial !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(serial) || serial === 'YOUR_USB_SERIAL') {
  throw new Error('Set the USB serial in .local/board.json.');
}
const logs = join(root, '.audit', 'running-man');
mkdirSync(logs, { recursive: true });
const runDir = mkdtempSync(join(logs, 'run-'));
const report = { status: 'failed', seconds: {} };

function run(label, program, args) {
  const start = performance.now();
  const result = spawnSync(program, args, {
    cwd: root, encoding: 'utf8', env: { ...process.env, BUILDKIT_PROGRESS: 'plain' },
    maxBuffer: 16 * 1024 * 1024, timeout: 240_000,
  });
  const elapsed = (performance.now() - start) / 1000;
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  writeFileSync(join(runDir, `${label}.log`), output);
  if (result.status !== 0) throw new Error(`${label} failed (${result.error?.code ?? result.status}). See ${runDir}.`);
  return { elapsed, output: result.stdout, log: output };
}

const host = (label, ...args) => run(label, process.execPath, [...cli, ...args]);
const board = (label, command) => run(label, 'adb', ['-s', serial, 'shell', '-T', command]);

try {
  const runtime = await readRuntime(join(root, 'apps/running-man/linux'));
  if (!runtime) throw new Error('Missing Running Man runtime.json.');
  if (runtime.base) run('base-check', 'docker', ['image', 'inspect', runtime.base]);
  host('board-check', 'probe', 'adb');
  const apps = JSON.parse(board('app-check', 'arduino-app-cli app ps --format json').output).apps;
  if (apps?.length) throw new Error('Stop the active App Lab app before flashing.');
  if (board('demo-check', "docker ps --filter name=running-man-release- --filter name=uno-q-dev-running-man --format '{{.Names}}'").output.trim()) {
    throw new Error('Stop the current Running Man container before you repeat the benchmark.');
  }

  const build = host('build', 'build', 'running-man');
  report.seconds.build = build.elapsed;
  if (/Pull complete|\bDownloading\b|\bMiB\s+\/\s+\d/i.test(build.log)) throw new Error('The build fetched layers or dependencies. Repeat with warm prerequisites.');
  const bundle = build.output.match(/^Bundle: (out\/running-man\/release-[a-zA-Z0-9]+)\s*$/m)?.[1];
  const image = build.output.match(/^Image: (uno-q\/running-man:release-[a-z0-9]+)\s*$/m)?.[1];
  if (!bundle || !image) throw new Error('The build did not publish a bundle and image tag.');
  report.bundle = bundle;
  report.image = image;

  const upload = performance.now();
  const transfer = host('upload', 'transfer', 'adb', bundle);
  const stage = transfer.output.match(/^Board stage: (uno-q\.[a-zA-Z0-9]{6})\s*$/m)?.[1];
  if (!stage) throw new Error('The transfer did not publish a board stage.');
  const source = await pythonSource(join(root, 'apps/running-man/linux/python'));
  await stagePython(await transport('adb'), 'running-man', source);
  report.seconds.upload = (performance.now() - upload) / 1000;

  const startup = performance.now();
  report.seconds.flash = host('flash', 'flash', 'adb', stage, '--confirm-flash').elapsed;
  report.seconds.load = host('load', 'load', 'adb', stage).elapsed;
  const container = `running-man-${image.split(':')[1]}`;
  report.container = container;
  board('start-linux', `docker run -d --rm --pull never --network none --cap-drop ALL --name ${container} ` +
    `--mount "type=bind,source=$HOME/.local/share/uno-q/dev/running-man/source/releases/${source.revision},target=/app/current,readonly" ` +
    `${runtime.flags.map(quote).join(' ')} ${image} ${runtime.args.map(quote).join(' ')} && ` +
    `for i in $(seq 1 50); do docker inspect -f '{{.State.Running}}' ${container} | grep -qx true || exit 1; ` +
    `if docker logs ${container} 2>&1 | grep -F -- ${quote(runtime.readyLog)}; then exit 0; fi; sleep 0.2; done; exit 1`);
  board('matrix-ready', `timeout 15 sh -c 'socat -u TCP:127.0.0.1:7500 - | grep -a -F -m 1 "running-man: matrix-cycle-complete"'`);
  report.seconds.startup = (performance.now() - startup) / 1000;
  report.seconds.total = report.seconds.build + report.seconds.upload + report.seconds.startup;
  report.status = 'passed';
} catch (error) {
  report.error = error.message;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  writeFileSync(join(runDir, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  console.log(`Logs: ${runDir}`);
}
