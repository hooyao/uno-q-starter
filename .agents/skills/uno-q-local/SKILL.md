---
name: uno-q-local
description: Deliver a completed UNO Q app as a native App Lab release built on local x86-64. Use for final handoff, not daily iteration.
---

# Hand off a local build to App Lab

Use this workflow only when the user explicitly requests the current final handoff. Use [speed mode](../uno-q-speed/SKILL.md) for feedback and revisions, even if the previous turn delivered a release. Prior approval does not authorize another installation. From the repository root:

1. Check Node.js 20 or later, `docker info`, and `docker buildx inspect --bootstrap`. Use a local x86-64 Linux engine or Docker Desktop with Arm64 execution support. A cold build needs package and image downloads. The Arduino builder uses `/var/run/docker.sock` in the Linux engine to run the Arm64 Python preparation container.
2. Run `node shared/app-lab.mjs build running-man`. Record the `Release:` path under `out/running-man/app-lab/`. The builder reuses a verified archive if its inputs match. The build does not contact the board.
3. Set [local board settings](../../../config/README.md). Run `node shared/uno-q.mjs probe adb`. Use `ssh` for configured Wi-Fi. Check the selected board.
4. Stop speed mode with `node shared/dev.mjs stop running-man adb`. Install the archive from the build output directory with `node shared/app-lab.mjs install adb <release.ard> --confirm-install`. Check the app ID in **My Apps**. The installer returns details without uploading an identical release. If another version or an editable app with the same slug exists, stop and report the conflict. Do not remove the app automatically. Installation does not start the app.
5. Get approval before you select **Run**. Stop any other MCU workload first. Test the installed release on the target board. Verify **Run** and **Stop** in App Lab. For a sketch, check an MCU response or hardware output before and after **Stop**. A stopped Python container or `app ps` result does not prove the MCU stopped. For an LED app, check that the display goes dark. If you cannot observe it, report optical verification as pending. Deliver the app ID, source files, and verification results.

Do not start a separate Docker container when App Lab must own the app. To edit in App Lab or build entirely on the board, use the [on-board skill](../uno-q-app-lab/SKILL.md). Use the [direct smoke procedure](references/full-bundle.md) only for an explicit diagnostic task. If a step fails, open [troubleshooting](references/troubleshooting.md).
