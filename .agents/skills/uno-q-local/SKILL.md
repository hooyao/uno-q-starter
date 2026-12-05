---
name: uno-q-local
description: Build an Arduino App Lab release on a local x86-64 host, install it over USB or Wi-Fi, and verify native App Lab Run and Stop.
---

# Build locally and run in App Lab

Use this workflow by default. From the repository root:

1. Check Node.js 20 or later, `docker info`, and `docker buildx inspect --bootstrap`. Use a local x86-64 Linux engine or Docker Desktop with Arm64 execution support. A cold build needs package and image downloads. The Arduino builder uses `/var/run/docker.sock` in the Linux engine to run the Arm64 Python preparation container.
2. Run `node shared/app-lab.mjs build running-man`. Record the `Release:` path under `out/running-man/app-lab/`. The builder reuses a verified archive if its inputs match. The build does not contact the board.
3. Set [local board settings](../../../config/README.md). Run `node shared/uno-q.mjs probe adb`. Use `ssh` for configured Wi-Fi. Check the selected board.
4. Install the trusted archive with `node shared/app-lab.mjs install adb <release.ard> --confirm-install`. Check the app ID in **My Apps**. Skip installation if that release is already listed. Installation does not start the app.
5. Get approval before you select **Run**. Stop any other MCU workload first. Use **Run** and **Stop** in App Lab. Check `arduino-app-cli app ps` on the board. For Running Man, check the Python log for `App started` and observe one LED animation cycle.

Do not start a separate Docker container when App Lab must own the app. To edit in App Lab or build entirely on the board, use the [on-board skill](../uno-q-app-lab/SKILL.md). Use the [direct smoke procedure](references/full-bundle.md) only for an explicit diagnostic task. If a step fails, open [troubleshooting](references/troubleshooting.md).
