#!/usr/bin/env python3
"""Partial uploads to the current/ prefix of the R2 tile bucket (see deploy/upload-r2.sh).

The tile Worker (deploy/cloudflare-tiles) keys its edge cache by the revision of each object in
current/revisions.json, so this script uploads only the objects that differ from the local build and then
rewrites revisions.json, last, for exactly those objects:

    {"schema": 1, "files": {"climats.pmtiles": "<rev>", ...}, "dem": "<rev>"}

A revision is a short hash of the object's size and R2 ETag, both content hashes: identical bytes keep their
revision. Every dem/*.bin shares the one `dem` revision, a hash of all of their names, sizes and ETags, so any
added, changed or removed elevation file changes it.

Run through deploy/upload-r2.sh, which checks the branch and sets the credentials. Only the aws CLI and the
Python standard library are used. Nothing in R2 is deleted unless --delete is given, and the source of
--init-current never is.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

PREFIX = "current/"
REVISIONS = "revisions.json"
REVISIONS_CACHE_CONTROL = "public, max-age=60"
# The aws CLI's defaults (multipart_threshold, multipart_chunksize): single-part objects have the MD5 as ETag,
# larger ones the MD5 of their parts' MD5s and "-<parts>".
MIB = 1024 * 1024
THRESHOLD = 8 * MIB
CHUNK = 8 * MIB
REV_LEN = 12
CONTENT_TYPES = {".pmtiles": "application/vnd.pmtiles", ".bin": "application/octet-stream"}


@dataclass(frozen=True)
class Remote:
    size: int
    etag: str  # without quotes


def is_data(name: str) -> bool:
    """Objects the Worker reads: archives anywhere, and the elevation grid."""
    return name.endswith(".pmtiles") or (name.startswith("dem/") and name.endswith(".bin") and name.count("/") == 1)


def is_dem(name: str) -> bool:
    return name.startswith("dem/")


def revision(remote: Remote) -> str:
    return hashlib.sha256(f"{remote.size}:{remote.etag}".encode()).hexdigest()[:REV_LEN]


def dem_revision(remote: dict[str, Remote]) -> str | None:
    lines = sorted(f"{name}\t{r.size}\t{r.etag}" for name, r in remote.items() if is_dem(name))
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()[:REV_LEN] if lines else None


def local_etag(path: Path, chunk: int | None = None, threshold: int | None = None) -> str:
    """The ETag an S3-style upload of `path` gets, with parts of `chunk` bytes from `threshold` on."""
    chunk, threshold = chunk or CHUNK, threshold or THRESHOLD
    size = path.stat().st_size
    with path.open("rb") as f:
        if size < threshold:
            return hashlib.md5(f.read()).hexdigest()
        parts = []
        while block := f.read(chunk):
            parts.append(hashlib.md5(block).digest())
    return f"{hashlib.md5(b''.join(parts)).hexdigest()}-{len(parts)}"


def same_content(path: Path, remote: Remote | None) -> bool:
    """Whether the object holds the file's bytes, judged by size and ETag without downloading it.

    A multipart ETag depends on the part size; besides the CLI default, the smallest whole MiB giving the
    remote part count is tried. An ETag that cannot be reproduced counts as different, so the file is sent
    again: safe, only slower.
    """
    if remote is None:
        return False
    size = path.stat().st_size
    if size != remote.size:
        return False
    if "-" not in remote.etag:
        return local_etag(path, threshold=size + 1) == remote.etag
    parts = int(remote.etag.rsplit("-", 1)[1])
    chunks = [CHUNK]
    if parts > 0:
        guess = -(-size // parts)
        guess = -(-guess // MIB) * MIB
        if guess != CHUNK and -(-size // guess) == parts:
            chunks.append(guess)
    return any(local_etag(path, chunk=c, threshold=1) == remote.etag for c in chunks)


def parse_revisions(text: str | None) -> dict | None:
    if not text:
        return None
    try:
        data = json.loads(text)
    except ValueError:
        return None
    if not isinstance(data, dict) or data.get("schema") != 1 or not isinstance(data.get("files"), dict):
        return None
    files = {k: v for k, v in data["files"].items() if isinstance(k, str) and isinstance(v, str)}
    out = {"schema": 1, "files": files}
    if isinstance(data.get("dem"), str):
        out["dem"] = data["dem"]
    return out


def next_revisions(old: dict | None, remote: dict[str, Remote], touched: set[str]) -> dict:
    """revisions.json after uploading or deleting `touched`: only their entries (and `dem`) change.

    Without a valid old file every remote object gets its entry. Archives present in R2 but missing from the
    old file get one too, so an earlier interrupted run is completed.
    """
    files = dict(old["files"]) if old else {}
    for name, r in remote.items():
        if name.endswith(".pmtiles") and (name in touched or name not in files):
            files[name] = revision(r)
    for name in touched:
        if name.endswith(".pmtiles") and name not in remote:
            files.pop(name, None)
    out: dict = {"schema": 1, "files": dict(sorted(files.items()))}
    dem = (old or {}).get("dem")
    if old is None or "dem" not in old or any(is_dem(n) for n in touched):
        dem = dem_revision(remote)
    if dem:
        out["dem"] = dem
    return out


def plan(local: dict[str, Path], remote: dict[str, Remote], wanted: list[str] | None, delete: str, force: bool):
    """(uploads, deletions): local files to send and R2 objects to remove, by name below current/.

    `delete` is "" (never), "dem" (elevation files only) or "all" (every archive and elevation file).
    """
    names = sorted(local) if wanted is None else wanted
    uploads = [n for n in names if force or not same_content(local[n], remote.get(n))]
    gone = sorted(n for n in remote if n not in local and is_data(n))
    deletions = gone if delete == "all" else [n for n in gone if is_dem(n)] if delete == "dem" else []
    return uploads, deletions


def describe_changes(old: dict | None, new: dict) -> list[str]:
    old = old or {"files": {}}
    lines = []
    for name in sorted(set(old["files"]) | set(new["files"])):
        a, b = old["files"].get(name), new["files"].get(name)
        if a != b:
            lines.append(f"  {name}: {a or '-'} -> {b or '-'}")
    if old.get("dem") != new.get("dem"):
        lines.append(f"  dem: {old.get('dem') or '-'} -> {new.get('dem') or '-'}")
    return lines


class Bucket:
    def __init__(self, bucket: str, endpoint: str):
        self.bucket = bucket
        self.common = ["--endpoint-url", endpoint, "--region", "auto"]

    def aws(self, *args: str, capture: bool = True) -> str:
        cmd = ["aws", *args, *self.common]
        result = subprocess.run(cmd, check=True, text=True, stdout=subprocess.PIPE if capture else None)
        return result.stdout if capture else ""

    def list(self, prefix: str) -> dict[str, Remote]:
        out = self.aws("s3api", "list-objects-v2", "--bucket", self.bucket, "--prefix", prefix, "--output", "json")
        contents = (json.loads(out) if out.strip() else {}).get("Contents") or []
        return {o["Key"][len(prefix):]: Remote(int(o["Size"]), o["ETag"].strip('"')) for o in contents}

    def read(self, key: str) -> str | None:
        try:
            with tempfile.TemporaryDirectory() as tmp:
                dest = Path(tmp) / "object"
                subprocess.run(["aws", "s3api", "get-object", "--bucket", self.bucket, "--key", key, str(dest), *self.common],
                               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
                return dest.read_text()
        except subprocess.CalledProcessError as e:
            if "NoSuchKey" in (e.stderr or "") or "404" in (e.stderr or ""):
                return None
            sys.stderr.write(e.stderr or "")
            raise

    def upload(self, path: Path, key: str, content_type: str, cache_control: str | None = None):
        args = ["s3", "cp", str(path), f"s3://{self.bucket}/{key}", "--no-progress", "--content-type", content_type]
        if cache_control:
            args += ["--cache-control", cache_control]
        self.aws(*args, capture=False)

    def delete(self, key: str):
        self.aws("s3", "rm", f"s3://{self.bucket}/{key}", capture=False)

    def copy_prefix(self, source: str, dest: str):
        """Server-side copy (CopyObject / UploadPartCopy): nothing is downloaded."""
        self.aws("s3", "cp", f"s3://{self.bucket}/{source}", f"s3://{self.bucket}/{dest}", "--recursive", "--no-progress",
                 "--exclude", "*", "--include", "*.pmtiles", "--include", "dem/*.bin", capture=False)


def local_files(build: Path) -> dict[str, Path]:
    out = {}
    for path in sorted(build.rglob("*")):  # archives can be symlinks into another checkout
        name = path.relative_to(build).as_posix()
        if path.is_file() and is_data(name):
            out[name] = path
    return out


def resolve(args: list[str], build: Path, local: dict[str, Path], dem: bool) -> list[str] | None:
    """Names below current/ of the files given on the command line (relative to the build or not); None for all."""
    if not args and not dem:
        return None
    names = []
    root = os.path.abspath(build)
    for arg in args:
        # abspath, not resolve: archives can be symlinks into another checkout.
        path = os.path.abspath(arg)
        name = Path(os.path.relpath(path, root)).as_posix() if path.startswith(root + os.sep) else arg
        if name not in local:
            raise SystemExit(f"not in {build}: {arg} (give a path below it, such as climats.pmtiles or dem/123_456.bin)")
        names.append(name)
    if dem:
        names += [n for n in local if is_dem(n)]
    return sorted(set(names))


def write_revisions(bucket: Bucket, revisions: dict):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(revisions, f, separators=(",", ":"))
        f.write("\n")
    try:
        bucket.upload(Path(f.name), PREFIX + REVISIONS, "application/json", REVISIONS_CACHE_CONTROL)
    finally:
        os.unlink(f.name)


def init_current(bucket: Bucket, version: str, dry_run: bool) -> int:
    source = f"v/{version}/"
    existing = bucket.list(PREFIX)
    if existing:
        print(f"r2://{bucket.bucket}/{PREFIX} already holds {len(existing)} objects; use partial uploads instead", file=sys.stderr)
        return 1
    objects = {n: r for n, r in bucket.list(source).items() if is_data(n)}
    if not objects:
        print(f"nothing to copy in r2://{bucket.bucket}/{source}", file=sys.stderr)
        return 1
    print(f"copy {len(objects)} objects ({sum(r.size for r in objects.values()) / 1e9:.1f} GB) "
          f"r2://{bucket.bucket}/{source} -> {PREFIX}, server-side")
    if dry_run:
        print(f"dry run: initial revisions.json would list {sum(n.endswith('.pmtiles') for n in objects)} archives and dem")
        return 0
    bucket.copy_prefix(source, PREFIX)
    copied = bucket.list(PREFIX)
    missing = sorted(set(objects) - set(copied))
    if missing:
        print(f"copy incomplete, {len(missing)} missing (first: {missing[0]}); run again after removing current/", file=sys.stderr)
        return 1
    revisions = next_revisions(None, copied, set())
    write_revisions(bucket, revisions)
    print(f"wrote {PREFIX}{REVISIONS}: {len(revisions['files'])} archives, dem {revisions.get('dem')}")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--bucket", required=True)
    ap.add_argument("--endpoint", required=True)
    ap.add_argument("--build", default=".data/build")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--dem", action="store_true", help="every dem/*.bin, compared like the named files")
    ap.add_argument("--delete", action="store_true",
                    help="remove current/ objects missing locally: all of them without file arguments, else dem/ with --dem")
    ap.add_argument("--force", action="store_true", help="upload the selection even where R2 holds the same bytes")
    ap.add_argument("--init-current", metavar="VERSION", help="copy v/VERSION/ to an empty current/ instead")
    ap.add_argument("files", nargs="*")
    o = ap.parse_args(argv)
    bucket = Bucket(o.bucket, o.endpoint)
    if o.init_current:
        return init_current(bucket, o.init_current, o.dry_run)

    build = Path(o.build)
    local = local_files(build)
    wanted = resolve(o.files, build, local, o.dem)
    remote = {n: r for n, r in bucket.list(PREFIX).items() if is_data(n)}
    old_text = bucket.read(PREFIX + REVISIONS)
    old = parse_revisions(old_text)
    if old_text is not None and old is None:
        print(f"warning: {PREFIX}{REVISIONS} is invalid; it is rebuilt from the bucket listing", file=sys.stderr)
    if o.delete and o.files:
        raise SystemExit("--delete compares the whole build (or dem/ with --dem); do not name files")
    if not local:
        raise SystemExit(f"no *.pmtiles or dem/*.bin in {build}")
    uploads, deletions = plan(local, remote, wanted, ("dem" if o.dem else "all") if o.delete else "", o.force)
    print(f"{len(wanted if wanted is not None else local)} local files checked against r2://{o.bucket}/{PREFIX} "
          f"({len(remote)} objects): {len(uploads)} to upload, {len(deletions)} to delete")
    for name in uploads:
        print(f"  upload {'changed' if name in remote else 'new    '} {local[name].stat().st_size / 1e6:9.1f} MB  {name}")
    for name in deletions:
        print(f"  delete {name}")

    # Predicted ETags for the dry run: what this script's uploads produce with the CLI defaults.
    after = dict(remote)
    for name in uploads:
        after[name] = Remote(local[name].stat().st_size, local_etag(local[name]))
    for name in deletions:
        after.pop(name, None)
    touched = set(uploads) | set(deletions)
    predicted = next_revisions(old, after, touched)
    changes = describe_changes(old, predicted)
    print("revisions.json changes:" if changes else "revisions.json unchanged")
    for line in changes:
        print(line)
    if o.dry_run:
        print("dry run, nothing sent")
        return 0
    if not touched and old is not None and not changes:
        return 0

    for name in uploads:
        bucket.upload(local[name], PREFIX + name, CONTENT_TYPES[Path(name).suffix])
    for name in deletions:
        bucket.delete(PREFIX + name)
    # The listing, not the prediction: ETags are what R2 actually stored.
    after = {n: r for n, r in bucket.list(PREFIX).items() if is_data(n)}
    revisions = next_revisions(old, after, touched)
    write_revisions(bucket, revisions)  # last, so the Worker sees new revisions only with new data
    print(f"wrote {PREFIX}{REVISIONS}")
    print("\n".join(describe_changes(old, revisions)) or "  (no revision changed)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
