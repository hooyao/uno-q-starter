#!/bin/sh
set -eu

build=/build-cache/build
arduino-cli compile --jobs 0 --fqbn arduino:zephyr:unoq --build-path "$build" /src/sketch
variant=arduino_uno_q_stm32u585xx
core=/root/.arduino15/packages/arduino/hardware/zephyr/1.1.0
mkdir -p /artifacts
cp "$build/sketch.ino.elf-zsk.bin" /artifacts/sketch.elf-zsk.bin
cp "$build/sketch.ino.elf" /artifacts/sketch.elf
cp "$core/firmwares/zephyr-$variant.elf" /artifacts/loader.elf
cp "$core/variants/$variant/flash_sketch.cfg" /artifacts/flash_sketch.cfg
cd /artifacts
printf '%s\n' \
    'ab51400731a80083979143dc764f1039c3d37853629108cbb77f958ee1a76960  loader.elf' \
    '76cb37d4c6723d7ed56c755c9ccd94d6453d649b50ea62acdc087c2a328a0fe4  flash_sketch.cfg' \
    | sha256sum -c -
