#!/bin/sh
set -eu
mkdir -p "$HOME" "$ARDUINO_APP_CLI__APPS_DIR"
work=$(mktemp -d "$ARDUINO_APP_CLI__APPS_DIR/app-XXXXXX")
trap 'rm -rf -- "$work"' EXIT
cp -a /input/. "$work/"
/opt/arduino-app-cli/usr/bin/arduino-app-cli app build "$work" --target unoq --output "/output/$1" --release-label "$2"
