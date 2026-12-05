# Pixel Aquarium

Feed fish on the UNO Q LED matrix from a local web page. The page shows a square tank with no fish or grid. Click or tap a position to feed the fish. Adjust the count from 0 to 15.

The STM32 runs the fish simulation and draws the 13-by-8 matrix. Fish swim, coast, rest, and react to nearby fish. Food flashes until one fish eats it. Linux serves the page and sends feed and count commands over Arduino Bridge. The browser does not receive animation frames.

## Run

Use the [Speed Mode skill](../../.agents/skills/uno-q-speed/SKILL.md) with app ID `pixel-aquarium` during development. Open port `7000` on the board from a device on the same trusted local network. The page does not need internet access. Do not expose the port to the internet.

To stop the speed-mode app:

```sh
node shared/dev.mjs stop pixel-aquarium ssh
```

Use `adb` instead if you deployed over USB. For delivery, use the [App Lab handoff](../../.agents/skills/uno-q-local/SKILL.md).

## Check the matrix

Watch a fish coast to a stop, then watch it react when a neighbor passes. Drop food and check that the flash disappears when a fish reaches it. Set the count to 15 and check that the dots do not merge. Set the count to 0 and check that no fish remain.
