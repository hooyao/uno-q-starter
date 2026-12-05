# Agent instructions

## Start here

- If startup reports `Harness setup needed.` or a command reports missing local files, use [init-harness](.agents/skills/init-harness/SKILL.md). Do not check setup on each user message.
- Use [speed mode](.agents/skills/uno-q-speed/SKILL.md) for development and on-board user checks. Provide the Stop command before user checks.
- Use [App Lab handoff](.agents/skills/uno-q-local/SKILL.md) before you report delivery. If the user selects an on-board build, use the [App Lab source workflow](.agents/skills/uno-q-app-lab/SKILL.md).
- [Running Man](apps/running-man/README.md) is the default smoke app.

## Project rules

- Keep apps independent under `apps/<app-id>/`. Put reusable code and tools in `shared/`.
- Keep board settings in ignored `.local/`. Never commit credentials. Keep build output in `out/` and run evidence in `.audit/`.
- Select an explicit board target. Limit speed-mode flashing to the development app. Get approval before replacing another workload or starting an App Lab app that flashes the MCU.
- Report build, transfer, and runtime checks separately. A successful upload does not prove that the app runs.
- Write project documentation in standard technical English. Reply in the user's language.
