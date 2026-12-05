import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const statusType = "uno-q-harness-status";

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (event, ctx) => {
    if (event.reason !== "startup" && event.reason !== "new") return;
    if (ctx.sessionManager.getBranch().some(entry => entry.type === "custom_message" && entry.customType === statusType)) return;
    const root = new URL("../../", import.meta.url);
    const script = fileURLToPath(new URL("shared/init-harness.mjs", root));
    let status = "Harness setup needed.";
    try {
      const result = execFileSync("node", [script, "--session-text"], {
        cwd: root, timeout: 3000, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"],
        encoding: "utf8", windowsHide: true,
      }).trim();
      if (result === "Harness ready.") status = result;
    } catch {
      // Keep failures to the same fixed startup status.
    }
    pi.sendMessage({ customType: statusType, content: status, display: false });
  });
}
