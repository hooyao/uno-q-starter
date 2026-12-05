# Local board settings

Copy `board.example.json` to `.local/board.json` at the repository root. Do not replace an existing local file.

| Setting | Value |
| --- | --- |
| `ssh.host` | The board's Wi-Fi IPv4 address or DNS name. |
| `ssh.user` | The board account for SSH. |
| `ssh.port` | The board's SSH port. The default is `22`. |
| `adb.serial` | The USB serial from `adb devices -l`. |

Leave the unused transport unchanged. Git ignores the full `.local/` directory. Do not include these values in shared docs, build arguments, or app files.

Before SSH transfer, verify the board's SSH host key with the owner. Use the normal OpenSSH client to register the verified host key. Configure an SSH key for the board account. Keep private keys in your SSH client or key store. The project does not read or store passwords. If SSH asks for a password during initial setup, enter it only in the SSH client prompt.
