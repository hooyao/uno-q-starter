# Arduino UNO Q development repository

Build Arduino firmware and a Linux container on a local x86-64 computer. Transfer both artifacts to an UNO Q over Wi-Fi with SSH or over USB with ADB.

Use the [local x86 skill](.agents/skills/uno-q-local/SKILL.md) for fast builds and direct deployment. Use the [App Lab skill](.agents/skills/uno-q-app-lab/SKILL.md) to import and build the same source in Arduino App Lab. [Running Man](apps/running-man/README.md) is the default smoke app for both paths.

| Path | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Permanent project rules and entry points. |
| [`apps/`](apps/README.md) | Independent apps. |
| [`shared/`](shared/README.md) | Build and transfer tools for all apps. |
| [`config/`](config/README.md) | Template and instructions for ignored board settings in `.local/board.json`. |
| [`docs/`](docs/README.md) | Technical facts, sources, and workflow design. |
| [`vendor/uno-qclaw/`](vendor/uno-qclaw/README.md) | Pinned copies of community skills. |

The repository does not require web search or an MCP server. A cold build needs access to the base images and package sources. A transfer needs only the selected connection to the board.
