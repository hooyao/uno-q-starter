import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requireAppStartMode } from '../shared/app-lab-build.mjs';

const firmware = (fqbn, bootMode) => ({ fqbn, uploadProperties: { 'build.boot_mode': bootMode } });

test('a host-built release requires firmware that waits for App Lab after reset', () => {
  assert.doesNotThrow(() => requireAppStartMode(firmware('arduino:zephyr:unoq:wait_linux_boot=app', 'app')));
  assert.throws(() => requireAppStartMode(firmware('arduino:zephyr:unoq', 'wait')), /Wait for App/);
  assert.throws(() => requireAppStartMode(firmware('arduino:zephyr:unoq:wait_linux_boot=app', 'wait')), /Wait for App/);
  assert.throws(() => requireAppStartMode(firmware('arduino:zephyr:unoq', 'app')), /Wait for App/);
});
