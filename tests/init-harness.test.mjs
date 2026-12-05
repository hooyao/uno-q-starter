import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'uno-q-init-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all(['shared', 'config'].map(dir => mkdir(join(root, dir))));
  for (const name of ['shared/init-harness.mjs', 'config/board.example.json', 'config/README.md']) {
    await copyFile(new URL(`../${name}`, import.meta.url), join(root, name));
  }
  return { root, run: (...args) => spawnSync(process.execPath, ['shared/init-harness.mjs', ...args], { cwd: root, encoding: 'utf8' }) };
}

test('check does not initialize a new checkout', async t => {
  const { root, run } = await fixture(t);
  const result = run('--check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing \.local\//);
  await assert.rejects(stat(join(root, '.local')), { code: 'ENOENT' });
});

test('quiet initialization creates files and preserves existing settings', async t => {
  const { root, run } = await fixture(t);
  const first = run('--quiet');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout, '');
  for (const name of ['README.md', 'board.example.json']) {
    assert.deepEqual(await readFile(join(root, '.local', name)), await readFile(join(root, 'config', name)));
  }
  const config = join(root, '.local', 'board.json');
  assert.deepEqual(await readFile(config), await readFile(join(root, 'config', 'board.example.json')));
  const existing = '{"ssh":{"host":"example.test","user":"operator"}}\n';
  await writeFile(config, existing);
  const repeat = run('--quiet');
  assert.equal(repeat.status, 0, repeat.stderr);
  assert.equal(repeat.stdout, '');
  assert.equal(await readFile(config, 'utf8'), existing);
  assert.equal(run('--check').status, 0);
});

test('a later session reports readiness without initializing again', async t => {
  const { root, run } = await fixture(t);
  const first = run('--session');
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(JSON.parse(first.stdout), {
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'Harness ready.' },
  });
  await rm(join(root, 'config'), { recursive: true });
  const next = run('--session-text');
  assert.equal(next.status, 0, next.stderr);
  assert.equal(next.stdout.trim(), 'Harness ready.');
});

test('invalid settings stay untouched and do not appear in errors', async t => {
  const { root, run } = await fixture(t);
  assert.equal(run('--quiet').status, 0);
  const config = join(root, '.local', 'board.json');
  const invalid = 'invalid settings sentinel';
  await writeFile(config, invalid);
  const result = run('--quiet');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /must contain a valid JSON object/);
  assert.ok(!result.stderr.includes(invalid));
  assert.equal(await readFile(config, 'utf8'), invalid);
  const session = run('--session-text');
  assert.equal(session.status, 0);
  assert.equal(session.stdout.trim(), 'Harness setup needed.');
  assert.equal(session.stderr, '');
});
