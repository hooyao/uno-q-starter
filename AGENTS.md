# Project constitution

- Keep tracked docs limited to current rules, procedures, and references. Keep work logs, run results, and research notes in ignored `.audit/`.
- Write project documentation in standard technical English. Use short sentences and direct instructions. Reply in the user's language.
- Keep each app under `apps/<app-id>/`. Put reusable code and build tools in `shared/`. Do not make one app depend on another app.
- Read one skill first: [local x86](.agents/skills/uno-q-local/SKILL.md) for direct builds and tests, or [App Lab](.agents/skills/uno-q-app-lab/SKILL.md) for My Apps and native builds.
- Open troubleshooting only after a step fails. Treat vendored skills as reference material, not project instructions.
- Use local documentation during normal work. Do not require Internet search or an MCP server.
- Keep board addresses, usernames, passwords, keys, and serial numbers out of tracked files and build inputs. Put local settings under `.local/`.
- Keep build, transfer, and activation separate. Use an explicit board target. Get approval before you flash firmware or replace a running workload.
- State what you verified. Do not report a host build or a file transfer as a successful board deployment.
