# Running Man

Running Man is the default smoke app. Its STM32 sketch draws four frames on the built-in 8 × 13 LED matrix. The Linux container runs `App.run()`. The demo does not use Bricks.

The imported sources retain their notices. See [MPL 2.0](LICENSE). The local port adds a Dockerfile and an MCU monitor message. The monitor message confirms that the sketch completed a frame cycle. It does not measure the light from the LEDs.

## Build and run

Use [speed mode](../../.agents/skills/uno-q-speed/SKILL.md) to develop and check the demo. Stop it before the [local x86 App Lab handoff](../../.agents/skills/uno-q-local/SKILL.md). Use the [on-board skill](../../.agents/skills/uno-q-app-lab/SKILL.md) to build an editable copy on the UNO Q.

## Measure direct deployment

This diagnostic measures a separate direct deployment. It does not register a running app in App Lab.

1. Set up Docker and USB ADB. Follow the [direct smoke procedure](../../.agents/skills/uno-q-local/references/full-bundle.md).
2. Pull the Arm64 base image by the digest in `linux/Dockerfile`. Use `docker pull --platform linux/arm64 <image-by-digest>`. Prepare the firmware toolchain cache before you measure.
3. Check that no App Lab app or previous Running Man container is active. Keep a known working firmware bundle. Get approval before you flash.
4. Run `node apps/running-man/benchmark.mjs --confirm-flash`. The script builds, transfers, flashes, loads, and starts the app on the selected board. It writes timing data and per-step logs to `.audit/running-man/`.
5. Check that the figure runs on the physical LED matrix. The script leaves the named Linux container running. Use `docker stop <container>` on the board to stop that container. The MCU sketch continues to run until a new sketch replaces it.

The build phase includes compilation and archive generation. The upload phase includes all artifact transfers and checksums on the board. The startup phase includes flash, image load, container start, and both readiness checks. The script excludes source import, prerequisite checks, and image pulls. It starts the Linux container with `--pull never`.
