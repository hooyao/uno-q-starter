import { randomUUID } from 'node:crypto';

export const speedState = '$HOME/.local/share/uno-q/dev';
const installState = `install -d -m 0700 "${speedState}"`;
const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;

function generation(app) {
  if (typeof app !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(app)) throw new Error('Invalid speed app ID.');
  return `"${speedState}/${app}/stop-generation"`;
}

export function readGeneration(app) {
  const file = generation(app);
  return `if [ -e ${file} ] || [ -L ${file} ]; then test -f ${file} && test ! -L ${file} && cat ${file}; else printf '0\\n'; fi`;
}

export function checkedToken(token) {
  if (typeof token !== 'string' || !/^(?:0|armed [0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(token)) {
    throw new Error('Speed mode is stopped or its state is invalid. Get approval before using arm.');
  }
  return token;
}

export const appLabState = `status=$(timeout -k 2 5 arduino-app-cli app ps --format json) && printf '%s' "$status" | python3 -c '
import json, sys
apps = json.load(sys.stdin)["apps"]
if apps is not None and not isinstance(apps, list): sys.exit(1)
sys.stdout.write("busy" if apps else "idle")'`;
export const requireIdle = `test "$(${appLabState})" = idle || { echo 'App Lab is active or its state is unknown.' >&2; exit 1; }`;

export function lockSpeed(command, { app, token } = {}) {
  let script = command;
  if (app !== undefined || token !== undefined) {
    script = `current=$(${readGeneration(app)}) || exit 1\n` +
      `if [ "$current" != ${quote(checkedToken(token))} ]; then echo 'Stop canceled this speed operation.' >&2; exit 1; fi\n${command}`;
  }
  return `${installState} && { flock -w 35 -E 75 "${speedState}/runtime.lock" sh -c ${quote(script)}; rc=$?; ` +
    `if [ "$rc" = 75 ]; then echo 'A speed operation still holds the board lock.' >&2; fi; exit "$rc"; }`;
}

function writeGeneration(app, phase) {
  const file = generation(app);
  return `install -d -m 0700 "${speedState}/${app}" && tmp=$(mktemp "${speedState}/${app}/.generation.XXXXXX") && ` +
    `printf '%s\\n' '${phase} ${randomUUID()}' >"$tmp" && mv -Tf -- "$tmp" ${file}`;
}

export function armSpeed(app) {
  return lockSpeed(`${requireIdle}\n${writeGeneration(app, 'armed')} && echo 'Speed mode armed. No app started.'`);
}

export function stopSpeed(app) {
  const invalidate = writeGeneration(app, 'stopped');
  const stop = `result=0
owner="${speedState}/speed-mcu"
if [ -f "$owner" ] && [ ! -L "$owner" ] && [ "$(cat "$owner")" = '${app}' ]; then
  if [ "$(${appLabState})" != idle ]; then
    echo 'STM32 left untouched: App Lab is active or its state is unknown.' >&2
    result=1
  elif timeout -k 2 12 /opt/openocd/bin/openocd -s /opt/openocd -s /opt/openocd/share/openocd/scripts -f /opt/openocd/openocd_gpiod.cfg -c 'reset_config srst_only srst_nogate srst_push_pull connect_assert_srst' -c init -c 'reset halt' -c shutdown; then
    rm -f "${speedState}/firmware" "$owner" || result=1
    echo 'Speed-mode STM32 halted.'
  else
    echo 'OpenOCD could not halt the speed MCU.' >&2
    result=1
  fi
else
  echo 'No STM32 is recorded for this speed app.'
fi
if id=$(timeout -k 2 6 docker ps --no-trunc -q --filter 'name=^/uno-q-dev-${app}$' --filter 'label=io.uno-q.dev-app=${app}'); then
  if [ -z "$id" ]; then echo 'No speed container is running for this app.'
  elif timeout -k 2 10 docker stop --time 2 "$id" >/dev/null; then echo 'Speed-mode Linux container stopped.'
  else result=1; fi
else
  echo 'Could not check the speed container.' >&2
  result=1
fi
exit "$result"`;
  return `${installState} && ${invalidate} && ${lockSpeed(`${invalidate} || exit 1\n${stop}`)}`;
}
