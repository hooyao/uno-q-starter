# Agent instructions

## Choose a workflow

- [Arduino App Lab](.agents/skills/uno-q-app-lab/SKILL.md): import and sync editable apps. Use native **Run** and **Stop**.
- [Local x86](.agents/skills/uno-q-local/SKILL.md): build on the host and deploy directly.
- [Running Man](apps/running-man/README.md) is the default smoke app.

## Project rules

- Keep apps independent under `apps/<app-id>/`. Put reusable code and tools in `shared/`.
- Keep board settings in ignored `.local/`. Never commit credentials. Keep build output in `out/` and run evidence in `.audit/`.
- Select an explicit board target. Get approval before you flash the MCU or replace a running workload.
- Report build, transfer, and runtime checks separately. A successful upload does not prove that the app runs.
- Write project documentation in standard technical English. Reply in the user's language.
