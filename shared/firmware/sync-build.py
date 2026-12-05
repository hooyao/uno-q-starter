import fcntl
import filecmp
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import time

from workspace_cache import restore, save

INPUT = Path('/input')
SRC = Path('/src')
BUILD = Path('/build-cache/build')
LOCK = Path('.uno-q.lock')


def inventory(root):
    entries = {}
    pending = [root]
    while pending:
        directory = pending.pop()
        for path in directory.iterdir():
            relative = path.relative_to(root)
            mode = path.lstat().st_mode
            if stat.S_ISDIR(mode):
                entries[relative] = 'directory'
                pending.append(path)
            elif stat.S_ISREG(mode):
                entries[relative] = 'file'
            else:
                raise ValueError(f'Unsupported path: {path}')
    return entries


def clear_build():
    if BUILD.exists():
        shutil.rmtree(BUILD)


def synchronize():
    inputs = inventory(INPUT)
    if LOCK in inputs:
        raise ValueError(f'Reserved input: {LOCK}')
    current = inventory(SRC)
    del current[LOCK]
    removed = [p for p, kind in current.items() if inputs.get(p) != kind]
    changed = {p for p, kind in inputs.items() if kind == 'file' and (
        current.get(p) != 'file' or not filecmp.cmp(INPUT / p, SRC / p, shallow=False)
    )}
    if removed or Path('sketch/sketch.yaml') in changed:
        # Clear the cache before updating sources so a retry still sees the change.
        clear_build()
        print('Firmware build cache reset.', flush=True)
    for p in sorted(removed, key=lambda p: len(p.parts), reverse=True):
        path = SRC / p
        if current[p] == 'directory':
            path.rmdir()
        else:
            path.unlink()

    for p, kind in inputs.items():
        dst = SRC / p
        if kind == 'directory':
            dst.mkdir(exist_ok=True)
        elif p in changed:
            shutil.copyfile(INPUT / p, dst)
    deleted = sum(current[p] == 'file' for p in removed)
    print(f'Firmware sync: changed={len(changed)} deleted={deleted}', flush=True)


def main():
    if len(sys.argv) != 1:
        sys.exit('Usage: python3 /tools/sync-build.py')
    for root in (INPUT, SRC):
        if not stat.S_ISDIR(root.lstat().st_mode):
            sys.exit(f'Expected directory: {root}')
    fd = os.open(SRC / LOCK, os.O_CREAT | os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            sys.exit(f'Expected regular file: {SRC / LOCK}')
        fcntl.flock(fd, fcntl.LOCK_EX)
        restore(SRC, BUILD, LOCK)
        synchronize()
        start = time.monotonic()
        result = subprocess.run(['sh', '/tools/compile.sh'], pass_fds=(fd,))
        print(f'Firmware compile: {time.monotonic() - start:.3f} seconds', flush=True)
        if result.returncode == 0:
            save(SRC, BUILD, LOCK)
        else:
            clear_build()
        return result.returncode
    finally:
        os.close(fd)


if __name__ == '__main__':
    sys.exit(main())
