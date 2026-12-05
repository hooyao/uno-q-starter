# Arduino UNO Q technical reference

## Processors

| Part | Role | Build target |
| --- | --- | --- |
| Qualcomm Dragonwing QRB2210, quad-core Cortex-A53 | Debian, networking, Docker, and Linux services. | `linux/arm64`. Linux reports `aarch64`. |
| STM32U585, Cortex-M33 | Arduino sketch, real-time control, and Arduino header I/O. | `arduino:zephyr:unoq`. The toolchain uses `arm-zephyr-eabi`. |

The MCU and MPU use different voltage domains. The MCU header I/O uses 3.3 V logic. MPU GPIO uses 1.8 V logic. The JMISC header mixes voltage domains. Check the datasheet for each pin before you connect hardware.

## Host build

The firmware builder uses Arduino CLI `1.6.0` and Arduino Zephyr core `1.1.0`. In speed mode, `arduino-cli compile --jobs 0` uses the CPU cores available to the build container. The package index lists the core, cross-compiler, and tool archive hashes. The project pins the CLI archive hash and the Debian base image digests.

The default `unoq` settings in core `1.1.0` use a dynamic sketch and wait for Linux. The board variant is `arduino_uno_q_stm32u585xx`. The flash recipe uses two inputs in order:

1. The Zephyr loader, `zephyr-arduino_uno_q_stm32u585xx.elf` in the core package.
2. The packaged sketch, `sketch.ino.elf-zsk.bin` from the build directory.

The matching recipe is `variants/arduino_uno_q_stm32u585xx/flash_sketch.cfg`. Keep both inputs and the recipe from the same core version. The compiler's raw `.bin` and `.elf` are not substitutes for the packaged sketch.

Buildx exports one Arm64 image as a Docker archive. `docker load` imports the image without a registry. `docker run --pull never` uses the imported image.

## Board transport and flash

Wi-Fi uses SSH and SCP. USB uses ADB with an explicit device serial. Both reach Debian on the MPU. Neither is a USB serial upload to the STM32.

The supported board image must expose `/proc/device-tree/model` and report the UNO Q model. The board account needs access to the stage directory, Docker, and the GPIO devices for flash. Check permissions for the selected transport. Do not assume that SSH and ADB use the same account.

Arduino's `remoteocd` invokes `/opt/openocd/bin/openocd` on Debian. The board's `openocd_gpiod.cfg` configures the GPIO interface. The project uses the same board paths. It passes staged files to the core recipe without compiling on the board. This is an MCU operation, not an update to Debian or eMMC.

## Bridge and App Lab

Arduino Bridge provides remote procedure calls between Linux and the MCU. Arduino Router connects Linux clients to the MCU transport. Running Man uses the monitor to report completed animation cycles.

An App Lab project uses `app.yaml`. The optional sketch is under `sketch/`. Python programs are under `python/`. App Lab manages its own services and sketch lifecycle. Do not treat an App Lab release as the Docker archive used here.

## Sources

- Arduino [UNO Q hardware page](https://docs.arduino.cc/hardware/uno-q/), [datasheet](https://docs.arduino.cc/resources/datasheets/ABX00162-ABX00173-datasheet.pdf), [user manual](https://docs.arduino.cc/tutorials/uno-q/user-manual/), and [Debian guide](https://docs.arduino.cc/tutorials/uno-q/debian-guide/).
- Arduino Zephyr core `1.1.0`: [boards.txt](https://github.com/arduino/ArduinoCore-zephyr/blob/1.1.0/boards.txt), [platform.txt](https://github.com/arduino/ArduinoCore-zephyr/blob/1.1.0/platform.txt), [flash recipe](https://github.com/arduino/ArduinoCore-zephyr/blob/1.1.0/variants/arduino_uno_q_stm32u585xx/flash_sketch.cfg), and [package index](https://downloads.arduino.cc/packages/package_index.json).
- Arduino [remoteocd command construction](https://github.com/arduino/remoteocd/blob/7109bed7d4f138795d7a5c07c0b9d292fd81d77d/flash.go), [Router](https://github.com/arduino/arduino-router), and [App CLI specification](https://github.com/arduino/arduino-app-cli/blob/v0.14.1/docs/app-specification.md).
- Docker [multi-platform builds](https://docs.docker.com/build/building/multi-platform/) and [image load](https://docs.docker.com/reference/cli/docker/image/load/). Android [ADB](https://developer.android.com/tools/adb).
- [Vendored Uno-QClaw skills](../vendor/uno-qclaw/README.md). Use the Arduino datasheet and release sources for operational checks.
