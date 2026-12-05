# Agent instructions

## Start here

- Default: [build on local x86 and deploy to Arduino App Lab](.agents/skills/uno-q-local/SKILL.md). Use App Lab **Run** and **Stop** for installed releases.
- If the user selects an on-board build, use the [App Lab source workflow](.agents/skills/uno-q-app-lab/SKILL.md).
- [Running Man](apps/running-man/README.md) is the default smoke app.

## Project rules

- Keep apps independent under `apps/<app-id>/`. Put reusable code and tools in `shared/`.
- Keep board settings in ignored `.local/`. Never commit credentials. Keep build output in `out/` and run evidence in `.audit/`.
- Select an explicit board target. Get approval before you flash the MCU or replace a running workload.
- Report build, transfer, and runtime checks separately. A successful upload does not prove that the app runs.
- Write project documentation in standard technical English. Reply in the user's language.
