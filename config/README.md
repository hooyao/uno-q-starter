# Local board settings

Trusted Pi, Claude Code, and Codex sessions check `.local/` once at startup. If the files are ready, they add only `Harness ready.` to the session. Missing files are initialized. Approve the project hook if the client asks. Hooks do not run on user messages.

If startup hooks are unavailable, run `node shared/init-harness.mjs`. It creates a local copy of this README, `board.example.json`, and an editable `board.json` with placeholder values. Existing files are not replaced.

Run `node shared/init-harness.mjs --check` for a read-only setup check. An initialized checkout does not have a board connection until you configure and probe a target.

| Setting | Value |
| --- | --- |
| `ssh.host` | The board's Wi-Fi IPv4 address or DNS name. |
| `ssh.user` | The board account for SSH. |
| `ssh.port` | The board's SSH port. The default is `22`. |
| `ssh.configFile` | Optional OpenSSH config for this board. A relative path starts at the repository root. Both SSH and SCP use the file. |
| `adb.serial` | The USB serial from `adb devices -l`. |

Leave the unused transport unchanged. Git ignores the full `.local/` directory. Do not include these values in shared docs, build arguments, or app files.

Before SSH transfer, verify the board's SSH host key with the owner. Use the normal OpenSSH client to register the verified host key. Configure an SSH key for the board account. Use a dedicated key and a verified `UserKnownHostsFile` in the optional OpenSSH config. Keep private keys in your key store or a Git-ignored directory with restricted permissions. The project does not read or store passwords. If SSH asks for a password during initial setup, enter it only in the SSH client prompt.
