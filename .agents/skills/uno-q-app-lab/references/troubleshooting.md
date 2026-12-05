# Troubleshoot App Lab source import

| Symptom | Check and action |
| --- | --- |
| The app is not in My Apps | Check that App Lab is connected to the same board. Run `arduino-app-cli app list` on the board. Reopen My Apps if the catalog contains the app. |
| The target name already exists | Select a new App Lab ID for import. Do not delete the existing app to retry. |
| The ZIP is invalid | Check for `app.yaml` and `python/main.py` at the app root. For an MCU app, check for `sketch/sketch.ino` and `sketch/sketch.yaml`. Do not upload a Docker archive. |
| Native preparation cannot find a Python dependency | Check `python/requirements.txt` in the imported app. Use App Lab preparation. Do not use direct container dependencies as a substitute. |
| The native sketch build fails | Compare the platform and library versions in `sketch/sketch.yaml` with the local build recipe. Check the library name and the compiler error. |
| App Lab requests preparation or cannot start | Check the native app logs and available images. A source import does not preload a Docker image. |
| App Lab is ready to flash a different sketch | Stop and check the selected app. The MCU runs one sketch at a time. |
