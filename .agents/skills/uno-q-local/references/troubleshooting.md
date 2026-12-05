# Troubleshoot the local UNO Q workflow

Read only the section for the failed step. Keep the exact command, exit status, and error. Do not record credentials or board identifiers in tracked files.

| Symptom | Check and action |
| --- | --- |
| Docker cannot connect | Start the local Docker engine. On Windows, start Docker Desktop and use Linux containers. Run `docker info`. |
| ARM build reports `exec format error` | Run `docker buildx inspect --bootstrap`. Use a local builder with Arm64 execution support. Docker Desktop provides emulation. On Linux, follow the Docker multi-platform guide in the technical reference. |
| App Lab runner tag does not match the pin | Check the local runner tag and digest. Use a Docker context with the required Arm64 runner. Do not overwrite another workflow's image tag. |
| App Lab does not show the release | Check `arduino-app-cli app list` on the selected board. Install the `.ard` with the native installer. An image loaded with Docker is not an App Lab app. |
| Toolchain install reports `EOF` or `Download failed` | Check access to `downloads.arduino.cc`, GitHub releases, and the Debian mirror from Docker. Restart the build after access returns. Do not change the board core to hide a download error. |
| Firmware export cannot find a file | Check the core and FQBN in `shared/firmware/Dockerfile`. Use the core's upload file. Do not substitute the raw `.bin`, `.hex`, or `.elf`. |
| SSH rejects the host key | Verify the key with the board owner. Update OpenSSH trust only after verification. Do not disable host-key checks. |
| SSH returns `Permission denied` | Verify the account and key with OpenSSH. The helper requires key authentication. Do not pass a password on the command line. |
| ADB reports `offline`, `unauthorized`, or no device | Check the USB data cable and `adb devices -l`. On Windows, run native `adb.exe` on `PATH`. Do not switch to TCP ADB. |
| Checksum or stage check fails | Build or transfer again. Use the new stage path and the same transport. Do not reuse a partial stage. |
| Board model check fails | Run `uname -m` and read `/proc/device-tree/model` on the selected board. Check the board image and the local target. Do not bypass the check. |
| Board Docker reports `Permission denied` | Run `id` and `docker version` on the board. Use an account with access to Docker. Compare the SSH and ADB accounts. Do not change Docker socket permissions. |
| `OpenOCD` cannot use GPIO | Check `/opt/openocd/bin/openocd` and `/opt/openocd/openocd_gpiod.cfg`. Check the board account's `gpiod` access. Check for another App Lab app or programmer that owns the MCU. Do not retry with root by default. |
| Flash returns success but the MCU does not blink | Confirm the sketch and power. Check whether another process changed the MCU program. Check the Linux boot setting in the pinned core. Do not select bootloader recovery before you identify the cause. |

The [technical reference](../../../../docs/uno-q.md) lists the core recipes and the board documentation.
