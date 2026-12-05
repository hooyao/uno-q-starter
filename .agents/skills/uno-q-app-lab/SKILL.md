---
name: uno-q-app-lab
description: Import, sync, and test editable Arduino UNO Q apps in Arduino App Lab. Use when the app must appear in My Apps or build natively on the board.
---

# Develop in Arduino App Lab

Use this skill when the user wants **My Apps**, **Run**, and **Stop**. Only the App Lab runtime appears as running in App Lab. Use the [local x86 skill](../uno-q-local/SKILL.md) only when the user selects direct deployment.

1. Run `node shared/uno-q.mjs probe adb`. Check the target. Substitute `ssh` for configured Wi-Fi.
2. For a new app, run `node shared/app-lab.mjs import running-man adb running-man-demo`. Check **Running Man Demo** in **My Apps**, or run `arduino-app-cli app details user:running-man-demo` on the board.
3. For updates, stop the app and close its editor tabs. Select only the changed source:

| Change | Action |
| --- | --- |
| Python code or dependencies | Run `node shared/app-lab.mjs sync running-man adb running-man-demo python`. Do not build a host image. App Lab prepares dependencies from `python/requirements.txt`, which maps to `linux/requirements.txt` locally. |
| Sketch or MCU libraries | Use the same sync command with `sketch`. |
| Host Dockerfile only | Do not sync. App Lab does not use that Dockerfile. |

4. To test a native build without flashing, run `arduino-app-cli app build user:running-man-demo --target unoq --output <new-file>.ard` on the board. Check the exit status and the new archive.
5. Get flash approval before you select **Run**. If the direct container is running, stop it on the board with `docker stop uno-q-dev-running-man`. Use **Run** and **Stop** in App Lab. In a board shell, the equivalent commands are `arduino-app-cli app start user:running-man-demo` and `arduino-app-cli app stop user:running-man-demo`.
6. Use `arduino-app-cli app ps` to check that App Lab owns the running app. Check the Python log and observe the LED animation.

Read [the source layout](../../../docs/app-lab.md) when you add a compatible app. If a step fails, open [troubleshooting](references/troubleshooting.md).
