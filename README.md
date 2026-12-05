# UNO Q Starter

**A development harness for coding agents on Arduino UNO Q.**

Open this repo in your coding agent and start with [AGENTS.md](AGENTS.md). It tells the agent which workflow to load, what to verify, and when to request approval before flashing.

Keep the STM32 sketch and ARM64 Linux app in one source tree. Build on x86-64, then use native **Run** and **Stop** in Arduino App Lab or deploy directly over USB or Wi‑Fi. In direct mode, a Python-only edit uploads the source and restarts the same container. It does not send a Docker image or reflash the MCU.

## Try Running Man

[Running Man](apps/running-man/README.md) animates the UNO Q LED matrix while a Python process runs on Linux. It is the smoke test for both sides of the board.

Ask your agent:

> Build and verify Running Man locally. Do not contact the board.

The build uses Node.js 20 or later and a local x86-64 Docker engine with Buildx and ARM64 support.

```sh
node shared/uno-q.mjs build running-man
```

The command builds both targets in parallel and prints the bundle path. Follow the [smoke test](.agents/skills/uno-q-local/references/full-bundle.md) to check the artifacts.

## Run it your way

- [Arduino App Lab](.agents/skills/uno-q-app-lab/SKILL.md): import the editable app into **My Apps**, then use the native build and controls.
- [Direct deployment](.agents/skills/uno-q-local/SKILL.md): check what changed, then update only the Python source, Linux image, or STM32 firmware that needs it.

Set up [USB ADB or Wi‑Fi SSH](config/README.md) before you deploy. Board settings stay out of Git. Neither workflow requires a search service or MCP server.

To add an app, use the [app layout](apps/README.md) and the [UNO Q technical reference](docs/uno-q.md).
