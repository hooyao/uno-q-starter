# Direct deployment contracts

Use direct deployment only when the user does not need App Lab to own the runtime. For the default App Lab release workflow, use the [local x86 skill](../.agents/skills/uno-q-local/SKILL.md).

For direct deployment, install `tar` on the host. Run `node shared/dev.mjs plan running-man adb`. Use `deploy` to apply changes. Select `linux` for a Linux-only update. Select `firmware --confirm-flash` only with approval.

The plan hashes file names and contents with SHA-256. It compares each group with its own board state.

| Input group | Board state and action |
| --- | --- |
| `firmware/` and `shared/firmware/Dockerfile` | The last successful flash receipt records the app and firmware hash. An unchanged hash does not trigger a build, transfer, or flash. |
| `linux/Dockerfile` and dependency files | The build-input hash identifies the Arm64 image tag on the board. Build and transfer the image only if the board lacks the required image. |
| `linux/python/` | The mounted source revision records the Python hash. Changed files require a source upload and container restart, not an image build. |
| `linux/runtime.json` | A container label records the launch-settings hash. A change recreates the container with the available image. |

## Linux inputs

Put `requirements.txt` under `linux/`. Include the file in the Docker context and install it in the Dockerfile. Do not put it under `linux/python/`. App Lab imports the same file as `python/requirements.txt`.

Keep `linux/python/` and `linux/runtime.json` out of the Docker context. Use pinned dependencies. A Dockerfile with only a digest-pinned `FROM` and no extra build inputs can reuse the exact base image already on the board. Use `runtime.json` for the work directory, entry point, arguments, public environment values, and optional readiness log. Do not put credentials in it.

The source mount is `/app`. Launch the Python app from `/app/current`. Set `PYTHONDONTWRITEBYTECODE=1` for the read-only mount. The deploy command checks the new process. On a startup failure, it attempts to restore the previous source and container. It manages only containers named `uno-q-dev-<app-id>`.

## Firmware ownership

There is one MCU per board. Do not deploy to the same board in parallel. If the firmware receipt is missing or invalid, a default deployment skips the MCU. Use an explicit `firmware` deployment with flash approval to create a receipt.

After an external flash, including an App Lab run, remove `~/.local/share/uno-q/dev/firmware` on the board. A receipt cannot detect an external MCU write.
