# UNO Q Starter

**Fast UNO Q development for coding agents. Native Arduino App Lab delivery.**

Use local x86-64 builds and direct deployment to test a sketch or Python change on the board. When the app is ready, hand over an Arduino App Lab project with native **Run** and **Stop**.

Open the repository in your coding agent and start with [AGENTS.md](AGENTS.md).

## Develop and test

[Running Man](apps/running-man/README.md) is the smoke app. The STM32 animates the LED matrix while Python runs on Linux. In [speed mode](.agents/skills/uno-q-speed/SKILL.md), a Python-only update uploads source and restarts the container without sending another image or reflashing the MCU. Use speed mode for visual checks too.

Set up [USB ADB or Wi-Fi SSH](config/README.md). To stop the smoke app during a check, run:

```sh
node shared/dev.mjs stop running-man adb
```

## Deliver in App Lab

Follow [App Lab handoff](.agents/skills/uno-q-local/SKILL.md) when development is complete. It builds an official `.ard` release on x86-64 and installs it in **My Apps**. App Lab owns the final runtime and its controls. The same source also supports [editing and building entirely on the board](.agents/skills/uno-q-app-lab/SKILL.md).
