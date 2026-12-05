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

FROM scratch AS firmware-inputs
COPY . /src/

FROM toolchain AS compile
COPY --from=firmware-inputs /src/ /src/
COPY --from=firmware-tools /compile.sh /tools/compile.sh
RUN --network=none sh /tools/compile.sh

FROM scratch AS firmware
COPY --from=compile /artifacts/ /
