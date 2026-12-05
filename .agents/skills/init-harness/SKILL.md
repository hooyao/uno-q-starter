---
name: init-harness
description: Set up or check the ignored local files on a new checkout. Use if session initialization reports an error or `.local/board.json` is missing.
---

# Initialize local files

1. Run `node shared/init-harness.mjs`. The command creates missing `.local/` files and preserves existing settings.
2. Run `node shared/init-harness.mjs --check` to check the files without writing. A ready result does not verify a board connection.

Do not infer a board address or add SSH keys during setup. For board access, use [local board settings](../../../config/README.md).