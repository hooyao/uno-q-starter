import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readRuntime } from '../shared/runtime.mjs';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'uno-q-runtime-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return async fields => {
    await writeFile(join(dir, 'runtime.json'), JSON.stringify({ workdir: '/app/current', command: ['python', 'main.py'], ...fields }));
    return readRuntime(dir);
  };
}

test('runtime opts into the router and publishes only the selected TCP port', async t => {
  const runtime = await (await fixture(t))({ arduinoBridge: true, ports: [7000] });
  assert.equal(runtime.arduinoBridge, true);
  assert.deepEqual(runtime.flags, ['--workdir', '/app/current', '--publish', '7000:7000/tcp', '--entrypoint', 'python']);
});

test('runtime does not publish ports or mount the router by default', async t => {
  const runtime = await (await fixture(t))({});
  assert.equal(runtime.arduinoBridge, false);
  assert.ok(!runtime.flags.includes('--publish'));
});

test('runtime rejects duplicate, low, and nonnumeric port settings', async t => {
  const read = await fixture(t);
  for (const ports of [[7000, 7000], [80], ['7000'], [65536]]) await assert.rejects(read({ ports }), /distinct TCP ports/);
  await assert.rejects(read({ arduinoBridge: '/var/run/docker.sock' }), /must be a boolean/);
});
