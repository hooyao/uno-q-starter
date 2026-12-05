FROM debian:bookworm-slim@sha256:311f7a192fd9a92b165a86b32fa3aae9005b11849bfb1db2d4fd784559ee464f AS toolchain
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl python3 \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --retry 3 https://downloads.arduino.cc/arduino-cli/arduino-cli_1.6.0_Linux_64bit.tar.gz -o /tmp/arduino-cli.tar.gz \
    && echo '321ee249f44c78053234fec0f36101092bc6021bf24939e15e0cc2449c5ed250  /tmp/arduino-cli.tar.gz' | sha256sum -c - \
    && tar -xzf /tmp/arduino-cli.tar.gz -C /usr/local/bin arduino-cli \
    && rm /tmp/arduino-cli.tar.gz \
    && arduino-cli core update-index \
    && arduino-cli core install arduino:zephyr@1.1.0 \
    && rm -rf /root/.arduino15/staging

FROM toolchain AS compile
COPY . /src
RUN --network=none set -eu; \
    arduino-cli compile --jobs 0 --fqbn arduino:zephyr:unoq --build-path /build /src/sketch; \
    variant=arduino_uno_q_stm32u585xx; \
    core=/root/.arduino15/packages/arduino/hardware/zephyr/1.1.0; \
    mkdir /artifacts; \
    cp "/build/sketch.ino.elf-zsk.bin" /artifacts/sketch.elf-zsk.bin; \
    cp "/build/sketch.ino.elf" /artifacts/sketch.elf; \
    cp "$core/firmwares/zephyr-$variant.elf" /artifacts/loader.elf; \
    cp "$core/variants/$variant/flash_sketch.cfg" /artifacts/flash_sketch.cfg; \
    cd /artifacts; \
    printf '%s\n' \
      'ab51400731a80083979143dc764f1039c3d37853629108cbb77f958ee1a76960  loader.elf' \
      '76cb37d4c6723d7ed56c755c9ccd94d6453d649b50ea62acdc087c2a328a0fe4  flash_sketch.cfg' \
      | sha256sum -c -

FROM scratch AS firmware
COPY --from=compile /artifacts/ /
