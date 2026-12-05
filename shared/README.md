# Shared tools

`app-lab.mjs` builds and installs native App Lab releases. It also imports and syncs editable source. See the [local x86 skill](../.agents/skills/uno-q-local/SKILL.md) or [on-board skill](../.agents/skills/uno-q-app-lab/SKILL.md).

`uno-q.mjs` builds and transfers direct-diagnostic bundles. `dev.mjs` plans incremental direct deployment. See [direct deployment](../docs/incremental.md).

`firmware/Dockerfile` installs the pinned Arduino toolchain in a Linux x86-64 image. It compiles an app's `firmware/sketch/` and exports the upload files. Do not install board credentials or board clients in this image.

Put reusable libraries here when two apps need them. Give each app an explicit dependency. Do not expand a build context to the repository root to import shared code.
