---
name: uno-q-speed
description: Develop and test Arduino UNO Q apps with fast local x86 builds, direct deployment, and a separate Stop command. Use for iteration and on-board user checks, not final handoff.
---

# Develop in speed mode

Use speed mode for development and user checks on the physical board. Use the [default smoke app](../../../apps/running-man/README.md) for bring-up. Return to speed mode for user feedback even after a final delivery. Do not build or install another App Lab release without a new handoff request.

1. Set [local board settings](../../../config/README.md). Run `node shared/uno-q.mjs probe adb`. Use `ssh` for configured Wi-Fi. Confirm the target. Stop any active App Lab app before you deploy.
2. Run `node shared/dev.mjs plan running-man adb`. Use `deploy` to apply the plan. Select `linux` for a Python-only or Linux dependency update. Select `firmware --confirm-flash` for an authorized speed-mode firmware update. The firmware build reuses a local Linux workspace and syncs only changed files. An unknown firmware receipt does not trigger a flash by default.
3. Check the app output. For Running Man, check the Python log and the MCU cycle marker. Ask the user to observe the LED matrix for visual checks. Give the user the Stop command before you ask them to check the board.

```sh
node shared/dev.mjs stop running-man adb
```

Stop needs the host connection, not host Docker. It stops the app's labeled container and halts its recorded MCU. It blocks further speed deployments. Get approval before you use `node shared/dev.mjs arm running-man adb`. Arming does not start the app. If Stop fails or the board does not respond, disconnect power. Stop does not erase the sketch. A power cycle may restart it.

Use the [App Lab handoff](../uno-q-local/SKILL.md) before you report delivery. For implementation details, read [speed mode contracts](../../../docs/incremental.md). If a step fails, open [troubleshooting](../uno-q-local/references/troubleshooting.md).