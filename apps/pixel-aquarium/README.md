# Pixel Aquarium

Feed fish on the UNO Q LED matrix from a local web page. The landscape tank matches the proportions of the 13-column, 8-row matrix without drawing fish or grid lines. Click or tap anywhere in the water to feed the fish at the corresponding LED cell. Once the board confirms the drop, a pellet sinks and fades from the exact spot you touched or clicked. With a keyboard, aim with the arrow keys and press Enter or Space to drop food at the center of the selected cell. With reduced motion enabled, the pellet appears briefly without moving. Adjust the fish count from 0 to 15.

The STM32 runs the fish simulation and draws the 13-by-8 matrix. Fish swim, coast, rest, and react to nearby fish. The tank holds up to four pellets in different positions. Every fish chases the nearest pellet. Each pellet flashes until one fish eats it. Linux serves the page and sends feed and count commands over Arduino Bridge. The browser does not receive animation frames.

## Run

Use the [Speed Mode skill](../../.agents/skills/uno-q-speed/SKILL.md) with app ID `pixel-aquarium` during development. Open port `7000` on the board from a device on the same trusted local network. The page does not need internet access. Do not expose the port to the internet.

To stop the speed-mode app:

```sh
node shared/dev.mjs stop pixel-aquarium ssh
```

Use `adb` instead if you deployed over USB. For delivery, use the [App Lab handoff](../../.agents/skills/uno-q-local/SKILL.md).

## Tune the tank

Use the web controls to set the maximum swim speed, fish brightness, food brightness, and food blink rate. Select **Apply** to send the values to the STM32. The page reads the board's current values when it opens. Restarting the STM32 restores the defaults.

## Check the matrix

Watch a fish coast to a stop, then watch it react when a neighbor passes. Drop food and check that the flash disappears when a fish reaches it. Set the count to 15 and check that the dots do not merge. Set the count to 0 and check that no fish remain.
