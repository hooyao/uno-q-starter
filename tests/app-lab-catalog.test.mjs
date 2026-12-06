import assert from 'node:assert/strict';
import test from 'node:test';
import { existingRelease, releaseApp } from '../shared/app-lab-catalog.mjs';

const release = 'pixel-aquarium-x86-afa6d9800197';
const entry = alias => ({ id: Buffer.from(alias).toString('base64url'), release: alias.startsWith('release:') });
const same = entry(`release:${release}`);
const catalog = (...apps) => ({ apps, brokenApps: [] });

test('empty and unrelated catalog entries allow installation; app IDs are not prefixes', () => {
  assert.equal(existingRelease(catalog(), release), undefined);
  assert.equal(existingRelease(catalog(entry('release:pixel-aquarium-demo-x86-aaaaaaaaaaaa'), entry('user:pixel')), release), undefined);
});

test('retry selects existing release details only when there is no conflict', () => {
  assert.equal(existingRelease(catalog(same), release), `release:${release}`);
  for (const conflict of [entry('user:pixel-aquarium'), entry('release:pixel-aquarium-x86-aaaaaaaaaaaa'), same]) {
    assert.throws(() => existingRelease(catalog(same, conflict), release), /catalog conflict/);
  }
});

test('invalid catalog evidence never permits installation, even after an exact match', () => {
  for (const invalid of [null, {}, { apps: [] }, { apps: [], brokenApps: [{}] }, catalog(same, {}),
    catalog({ ...same, release: false }), catalog({ ...same, id: `${same.id}!` }), catalog({ ...same, release_id: 'other' }),
    catalog({ ...same, release_label: 'other' }), catalog(entry('user:other'), entry('user:other'))]) {
    assert.throws(() => existingRelease(invalid, release), /catalog/);
  }
});

test('third-party release names are not accepted', () => {
  for (const name of ['demo', 'demo-x86-123', 'DEMO-x86-111111111111']) assert.throws(() => releaseApp(name));
});
