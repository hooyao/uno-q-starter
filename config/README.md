# Local board settings

Create `.local/` at the repository root. Copy `board.example.json` and this README into it for local reference. Copy the template to `.local/board.json` only if that file does not exist.

| Setting | Value |
| --- | --- |
| `ssh.host` | The board's Wi-Fi IPv4 address or DNS name. |
| `ssh.user` | The board account for SSH. |
| `ssh.port` | The board's SSH port. The default is `22`. |
| `ssh.configFile` | Optional OpenSSH config for this board. A relative path starts at the repository root. Both SSH and SCP use the file. |
| `adb.serial` | The USB serial from `adb devices -l`. |

Leave the unused transport unchanged. Git ignores the full `.local/` directory. Do not include these values in shared docs, build arguments, or app files.

Before SSH transfer, verify the board's SSH host key with the owner. Use the normal OpenSSH client to register the verified host key. Configure an SSH key for the board account. Use a dedicated key and a verified `UserKnownHostsFile` in the optional OpenSSH config. Keep private keys in your key store or a Git-ignored directory with restricted permissions. The project does not read or store passwords. If SSH asks for a password during initial setup, enter it only in the SSH client prompt.
