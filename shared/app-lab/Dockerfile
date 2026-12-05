FROM debian:bookworm-slim@sha256:311f7a192fd9a92b165a86b32fa3aae9005b11849bfb1db2d4fd784559ee464f
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl python3 \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --retry 3 https://github.com/arduino/arduino-app-cli/releases/download/v0.14.1/arduino-app-cli_0.14.1-1_amd64.deb -o /tmp/app.deb \
    && echo '6ee235044cd1b5298eef9d9a1e0bd2eb6e92a789247a557d2ae8c7eb63a929b4  /tmp/app.deb' | sha256sum -c - \
    && dpkg-deb -x /tmp/app.deb /opt/arduino-app-cli \
    && rm /tmp/app.deb
ENV ARDUINO_APP_CLI__ALLOW_ROOT=true \
    ARDUINO_APP_CLI__DATA_DIR=/opt/arduino-app-cli/var/lib/arduino-app-cli \
    DOCKER_HOST=unix:///var/run/docker.sock
COPY build.sh /usr/local/bin/uno-q-build-app
ENTRYPOINT ["sh", "/usr/local/bin/uno-q-build-app"]
