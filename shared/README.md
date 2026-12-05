# Shared tools

`uno-q.mjs` runs the local x86 workflow. Run `node shared/uno-q.mjs --help` to list the commands. A full build starts both build jobs in parallel. Select `firmware` or `linux` to build one component.

`dev.mjs` plans and applies incremental updates. See the [local x86 skill](../.agents/skills/uno-q-local/SKILL.md).

`app-lab.mjs` imports and syncs native App Lab source. See the [App Lab skill](../.agents/skills/uno-q-app-lab/SKILL.md).

`firmware/Dockerfile` installs the pinned Arduino toolchain in a Linux x86-64 image. It compiles an app's `firmware/sketch/` and exports the upload files. Do not install board credentials or board clients in this image.

Put reusable libraries here when two apps need them. Give each app an explicit dependency. Do not expand a build context to the repository root to import shared code.
