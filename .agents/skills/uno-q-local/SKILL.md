---
name: uno-q-local
description: Plan, build, deploy, and test Arduino UNO Q apps with a local x86-64 Docker engine. Use for fast iteration, direct USB or Wi-Fi transfer, and offline artifact delivery.
---

# Develop on local x86

Use this mode only for direct deployment. Use [App Lab](../uno-q-app-lab/SKILL.md) when the user wants native **Run** and **Stop**. App Lab cannot stop a direct Docker container.

Run commands from the repository root. Use `adb` for USB or `ssh` for Wi-Fi. For a new host or board, use [setup and smoke test](references/full-bundle.md).

1. Run `node shared/dev.mjs plan running-man adb`. Check the components the plan selects.
2. Apply the matching action:

| Change | Command and expected action |
| --- | --- |
| Python code or assets only | `node shared/dev.mjs deploy running-man adb linux`. Upload `linux/python/`. Restart the same container with the same image. |
| Linux Dockerfile or dependencies, such as `linux/requirements.txt` | Use the same Linux command. Build and upload the new Arm64 image if the board does not have it. |
| Launch settings in `linux/runtime.json` only | Use the same Linux command. Recreate the container with the available image. Do not build or upload a new image. |
| Sketch, MCU library, or firmware recipe | Get approval. Run `node shared/dev.mjs deploy running-man adb firmware --confirm-flash`. Build, transfer, and flash only the STM32 files. |
| Both targets | Get flash approval if the plan requires it. Run `node shared/dev.mjs deploy running-man adb --confirm-flash`. Build both targets in parallel when both need a build. |
| No change and the container is running | Do not build, upload, restart, or flash. |

The plan uses separate hashes for the firmware, image inputs, and Python source. If the firmware receipt is missing, the default deployment skips the MCU. Select `firmware` with approval to initialize it. A base-only app such as Running Man reuses the pinned base if the board already has it.

3. Check the running app. For Running Man, check `docker logs uno-q-dev-running-man` for `App started` after a Linux update. After a flash, observe a full LED animation cycle. A successful upload or flash exit status is not a runtime test.

Use the [incremental reference](../../../docs/incremental.md) when you add an app or switch firmware owners. If a step fails, open [troubleshooting](references/troubleshooting.md).
