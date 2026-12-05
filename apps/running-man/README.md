# Running Man

Running Man is the default smoke app. Its STM32 sketch draws four frames on the built-in 8 × 13 LED matrix. The Linux container runs `App.run()`. The demo does not use Bricks.

The imported sources retain their notices. See [MPL 2.0](LICENSE). The local port adds a Dockerfile and an MCU monitor message. The monitor message confirms that the sketch completed a frame cycle. It does not measure the light from the LEDs.

## Update Python without an image build

Use the [local x86 skill](../../.agents/skills/uno-q-local/SKILL.md). The direct workflow uses the pinned Arduino base image if the board has it. The container mounts Python source read-only. A source change restarts the same container without rebuilding its image.

## Open the demo in Arduino App Lab

Run `node shared/app-lab.mjs import running-man adb running-man-demo`. Check **Running Man Demo** in **My Apps**. Use the [App Lab skill](../../.agents/skills/uno-q-app-lab/SKILL.md) to check the native build. The native app uses the same sketch and Python source as the direct build.

## Measure a local build and USB deployment

1. Set up Docker and USB ADB. Follow the [local workflow](../../.agents/skills/uno-q-local/SKILL.md).
2. Pull the Arm64 base image by the digest in `linux/Dockerfile`. Use `docker pull --platform linux/arm64 <image-by-digest>`. Prepare the firmware toolchain cache before you measure.
3. Check that no App Lab app or previous Running Man container is active. Keep a known working firmware bundle. Get approval before you flash.
4. Run `node apps/running-man/benchmark.mjs --confirm-flash`. The script builds, transfers, flashes, loads, and starts the app on the selected board. It writes timing data and per-step logs to `.audit/running-man/`.
5. Check that the figure runs on the physical LED matrix. The script leaves the named Linux container running. Use `docker stop <container>` on the board to stop that container. The MCU sketch continues to run until a new sketch replaces it.

The build phase includes compilation and archive generation. The upload phase includes all artifact transfers and checksums on the board. The startup phase includes flash, image load, container start, and both readiness checks. The script excludes source import, prerequisite checks, and image pulls. It starts the Linux container with `--pull never`.
