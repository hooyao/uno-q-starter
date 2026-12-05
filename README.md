# UNO Q Starter

**Build on x86-64. Run and stop in Arduino App Lab.**

UNO Q Starter is a development harness for coding agents. The host builds an Arduino App Lab release for both processors on the UNO Q. After installation, the app runs under App Lab, not as a separate Docker workload.

Open the repository in your coding agent and start with [AGENTS.md](AGENTS.md).

## Try Running Man

[Running Man](apps/running-man/README.md) is the smoke app. A Python process logs `App started`, and the STM32 animates the LED matrix.

> Build the Running Man App Lab release locally. Do not contact the board.

```sh
node shared/app-lab.mjs build running-man
```

Use Node.js 20 or later and a local x86-64 Linux Docker engine or Docker Desktop with Arm64 execution support. The build prints a `.ard` path. It does not need a connected board.

Follow the [local x86 skill](.agents/skills/uno-q-local/SKILL.md) to install the release over USB or Wi-Fi. Open it in **My Apps** and use **Run** and **Stop** there. Keep board settings in [ignored local config](config/README.md).

For an editable app that builds entirely on the UNO Q, use the [on-board App Lab skill](.agents/skills/uno-q-app-lab/SKILL.md). Both build paths use the [same source layout](docs/app-lab.md).
