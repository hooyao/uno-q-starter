import hashlib
import os
from pathlib import Path
import shutil
import tarfile
from tempfile import TemporaryDirectory
import time

HOST_CACHE = Path('/host-cache')
ARCHIVE = 'workspace.tar'
CHECKSUM = 'workspace.tar.sha256'
SOURCE = Path('src')
BUILD = Path('build-cache/build')
SKETCH = Path('sketch/sketch.ino')
FIRMWARE = Path('sketch.ino.elf-zsk.bin')


def _digest(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        digest.update(chunk)
    return digest.hexdigest()


def _validate(member, lock):
    path = Path(member.name)
    if (member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE, tarfile.DIRTYPE)
            or member.name != path.as_posix() or '..' in path.parts
            or not any(path.is_relative_to(root) for root in (SOURCE, BUILD))
            or path.is_relative_to(SOURCE / lock)):
        raise ValueError(f'Unsupported snapshot member: {member.name!r}')
    return path


def _unpack(stream, stage, lock):
    directories = []
    with tarfile.open(fileobj=stream, mode='r:') as archive:
        for member in archive:
            path = stage / _validate(member, lock)
            ns = int(member.pax_headers.get('unoq.mtime_ns', member.mtime * 10**9))
            if member.isdir():
                path.mkdir(parents=True, exist_ok=True)
                directories.append((path, ns))
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(member) as source, path.open('xb') as dest:
                    shutil.copyfileobj(source, dest)
                path.chmod(0o600 | (member.mode & 0o155))
                os.utime(path, ns=(ns, ns))
    for path, ns in reversed(directories):
        os.utime(path, ns=(ns, ns))
    if not ((stage / SOURCE / SKETCH).is_file() and (stage / BUILD / FIRMWARE).is_file()):
        raise ValueError('Incomplete firmware snapshot')


def _remove(path):
    if path.is_symlink() or not path.is_dir():
        path.unlink(missing_ok=True)
    else:
        shutil.rmtree(path)


def _clear(src, build, lock):
    _remove(build)
    for entry in src.iterdir():
        if entry != src / lock:
            _remove(entry)


def restore(src, build, lock):
    if not HOST_CACHE.is_dir() or ((src / SKETCH).is_file() and (build / FIRMWARE).is_file()):
        return
    start = time.monotonic()
    try:
        with TemporaryDirectory(dir=build.parent) as tmp:
            stage = Path(tmp)
            with (HOST_CACHE / ARCHIVE).open('rb') as stream:
                with (HOST_CACHE / CHECKSUM).open('rb') as checksum:
                    if checksum.read(66) != _digest(stream).encode() + b'\n':
                        raise ValueError('Workspace checksum mismatch')
                stream.seek(0)
                _unpack(stream, stage, lock)
            _clear(src, build, lock)
            for entry in (stage / SOURCE).iterdir():
                shutil.move(str(entry), src / entry.name)
            (stage / BUILD).replace(build)
        status = 'restored'
    except Exception as error:
        _clear(src, build, lock)
        status = f'cold build ({error})'
    print(f'Firmware workspace: {status} in {time.monotonic() - start:.3f}s', flush=True)


def save(src, build, lock):
    if not HOST_CACHE.is_dir():
        return
    start = time.monotonic()

    def select(member):
        if member.name == (SOURCE / lock).as_posix():
            return None
        path = _validate(member, lock)
        local = src / path.relative_to(SOURCE) if path.is_relative_to(SOURCE) else build / path.relative_to(BUILD)
        member.pax_headers['unoq.mtime_ns'] = str(local.stat().st_mtime_ns)
        return member

    try:
        with TemporaryDirectory(dir=HOST_CACHE) as tmp:
            archive = Path(tmp) / ARCHIVE
            checksum = Path(tmp) / CHECKSUM
            with tarfile.open(archive, 'w') as tar:
                tar.add(src, arcname=SOURCE.as_posix(), filter=select)
                tar.add(build, arcname=BUILD.as_posix(), filter=select)
            with archive.open('rb') as stream:
                checksum.write_bytes(_digest(stream).encode() + b'\n')
            archive.replace(HOST_CACHE / ARCHIVE)
            checksum.replace(HOST_CACHE / CHECKSUM)
        status = 'saved'
    except Exception as error:
        status = f'warning: not saved ({error})'
    print(f'Firmware workspace: {status} in {time.monotonic() - start:.3f}s', flush=True)
