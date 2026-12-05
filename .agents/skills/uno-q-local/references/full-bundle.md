# Check direct-build artifacts

Use this procedure only for diagnostics. It does not install an App Lab app.

## Check the host build

1. Check `node --version`, `docker info`, and `docker buildx inspect --bootstrap`. Use Node.js 20 or later. Select a local x86-64 Linux engine. Check for `linux/amd64` and `linux/arm64` in Buildx.
2. Run `node shared/uno-q.mjs build running-man`. Record the bundle path and image tag. Check `SHA256SUMS` in the bundle. Append `firmware` or `linux` to build only one component.
3. Run `docker load -i <bundle>/image.tar`. Check that `docker image inspect <image> --format '{{.Os}}/{{.Architecture}}'` prints `linux/arm64`.
4. Run `docker run --rm --platform linux/arm64 --pull never --network none --entrypoint python <image> -c "from arduino.app_utils import App; print('uno-q:arm64-ready')"`. Check for `uno-q:arm64-ready`.

## Check the board

1. Set [local board settings](../../../../config/README.md). For USB, connect a data cable and run `adb devices -l`. Run `node shared/uno-q.mjs probe <transport>`. Check the board model and account.
2. For a direct runtime check, use [direct deployment](../../../../docs/incremental.md). Get approval before you flash. Keep a recovery bundle.
3. Check the Python log for `App started`. Observe one full animation cycle. The MCU monitor message `running-man: matrix-cycle-complete` checks sketch execution but does not check the light from the LEDs.

If a step fails, use [troubleshooting](troubleshooting.md).