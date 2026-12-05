# Use one app source in two build modes

Use the [local x86 skill](../.agents/skills/uno-q-local/SKILL.md) by default. It builds a release on the host and installs it in App Lab. Use the [on-board App Lab skill](../.agents/skills/uno-q-app-lab/SKILL.md) to import and build editable source on the UNO Q.

| File in the repository | File in the Arduino App |
| --- | --- |
| `app.yaml` | `app.yaml` |
| `firmware/sketch/sketch.ino` and its source files | `sketch/sketch.ino` and its source files |
| `firmware/sketch/sketch.yaml` | `sketch/sketch.yaml` |
| `linux/python/` | `python/` |
| `linux/requirements.txt`, if present | `python/requirements.txt` |

Keep one copy of each source file in the repository. The import command maps the directories to the Arduino App format. The board extracts and registers the ZIP with `arduino-app-cli app import`. App Lab uses the same importer for its source archive upload. The command does not send `.cache`, build outputs, `data/`, or credentials.

Use a new App Lab ID for import. The board stores the result in its configured apps directory. For updates, sync only `python/` or `sketch/` into a stopped user app. Resolve the destination from the App Lab catalog. The sync keeps the previous files under the app's `.cache/` directory. Copy any editor changes you want to retain back to the repository before you sync.

## Build and run in each mode

The native App Lab workflow reads `app.yaml`, the Arduino sketch profile, and `python/requirements.txt`. It uses its own Python environment and runtime image. Keep the sketch core and library pins consistent with the local toolchain. Keep Python dependency versions consistent between the native requirements and the host image build.

The local builder uses the official AMD64 Arduino App CLI to cross-compile the sketch and an Arm64 runner to prepare Python. It packages both in an official `.ard` archive. `arduino-app-cli app install` registers it in App Lab. App Lab owns **Run** and **Stop**. Installed releases are read-only. Make changes in the repository and build a new release. To edit in App Lab instead, import the source as an editable app.

A Docker `image.tar` and raw flash inputs are not an Arduino release. Do not copy direct-deployment artifacts into the App Lab cache. Stop any direct container for the app before selecting **Run** in App Lab.

Use only one workflow to control the MCU at a time. A direct firmware receipt does not track App Lab writes. After an App Lab run flashes the MCU, remove the direct development receipt on the board before the next direct deployment. See the [incremental workflow](incremental.md).

## Sources

- Arduino [App specification](https://github.com/arduino/arduino-app-cli/blob/v0.14.1/docs/app-specification.md).
- Arduino [App CLI importer](https://github.com/arduino/arduino-app-cli/blob/v0.14.1/cmd/arduino-app-cli/app/import.go) and [release builder](https://github.com/arduino/arduino-app-cli/blob/v0.14.1/internal/orchestrator/release.go).
- Arduino [App Lab source upload](https://github.com/arduino/arduino-app-lab/blob/0f1493b922ed63838e7de422fbe59e8181127a86/standalone-apps/app-lab-desktop/internal/arduinoapps/import.go).