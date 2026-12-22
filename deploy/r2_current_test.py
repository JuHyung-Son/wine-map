"""Tests of deploy/r2_current.py: python3 -m unittest discover -s deploy -p 'r2_current_test.py'"""

import contextlib
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import r2_current as rc


class FakeBucket:
    """An in-memory bucket with S3 ETags, recording writes in order."""

    def __init__(self, objects=None):
        self.bucket = "test"
        self.objects: dict[str, bytes] = dict(objects or {})
        self.writes: list[str] = []
        self.meta: dict[str, tuple] = {}

    def _etag(self, data: bytes) -> str:
        if len(data) < rc.THRESHOLD:
            return hashlib.md5(data).hexdigest()
        parts = [hashlib.md5(data[i:i + rc.CHUNK]).digest() for i in range(0, len(data), rc.CHUNK)]
        return f"{hashlib.md5(b''.join(parts)).hexdigest()}-{len(parts)}"

    def list(self, prefix):
        return {k[len(prefix):]: rc.Remote(len(v), self._etag(v)) for k, v in sorted(self.objects.items()) if k.startswith(prefix)}

    def read(self, key):
        data = self.objects.get(key)
        return None if data is None else data.decode()

    def upload(self, path, key, content_type, cache_control=None):
        self.objects[key] = Path(path).read_bytes()
        self.meta[key] = (content_type, cache_control)
        self.writes.append(key)

    def delete(self, key):
        del self.objects[key]
        self.writes.append(f"rm {key}")

    def copy_prefix(self, source, dest):
        for k, v in list(self.objects.items()):
            if k.startswith(source) and rc.is_data(k[len(source):]):
                self.objects[dest + k[len(source):]] = v
                self.writes.append(f"cp {k}")


@contextlib.contextmanager
def small_parts():
    """Multipart behaviour with 4-byte parts above 8 bytes, so that test files stay tiny."""
    with mock.patch.multiple(rc, MIB=4, CHUNK=4, THRESHOLD=8):
        yield


class Build:
    made: list = []

    def __init__(self, files):
        self.tmp = tempfile.TemporaryDirectory()
        Build.made.append(self.tmp)
        self.root = Path(self.tmp.name)
        for name, data in files.items():
            self.write(name, data)

    def write(self, name, data):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def remove(self, name):
        (self.root / name).unlink()


def run(bucket, build, *args):
    out = io.StringIO()
    with mock.patch.object(rc, "Bucket", lambda *_: bucket), contextlib.redirect_stdout(out):
        code = rc.main(["--bucket", "test", "--endpoint", "https://e", "--build", str(build.root), *args])
    return code, out.getvalue()


def revisions(bucket):
    return json.loads(bucket.objects["current/revisions.json"])


FILES = {
    "climats.pmtiles": b"climats v1",
    "france-terrain/beaujolais.pmtiles": b"beaujolais terrain v1, several parts",
    "dem/1_2.bin": b"dem a",
    "dem/3_4.bin": b"dem b",
}


class Etags(unittest.TestCase):
    def test_single_and_multipart(self):
        with tempfile.NamedTemporaryFile() as f:
            f.write(b"0123456789")
            f.flush()
            p = Path(f.name)
            self.assertEqual(rc.local_etag(p), hashlib.md5(b"0123456789").hexdigest())
            want = hashlib.md5(b"".join(hashlib.md5(c).digest() for c in (b"0123", b"4567", b"89"))).hexdigest() + "-3"
            self.assertEqual(rc.local_etag(p, chunk=4, threshold=8), want)
            with small_parts():
                self.assertTrue(rc.same_content(p, rc.Remote(10, want)))
                # Another part size with the same count is found too: 8-byte parts give two.
                two = hashlib.md5(b"".join(hashlib.md5(c).digest() for c in (b"01234567", b"89"))).hexdigest() + "-2"
                self.assertTrue(rc.same_content(p, rc.Remote(10, two)))
                self.assertFalse(rc.same_content(p, rc.Remote(10, "0" * 32 + "-3")))
                self.assertFalse(rc.same_content(p, rc.Remote(11, want)))
                self.assertFalse(rc.same_content(p, None))
            self.assertTrue(rc.same_content(p, rc.Remote(10, hashlib.md5(b"0123456789").hexdigest())))


class Revisions(unittest.TestCase):
    def test_revision_depends_only_on_content(self):
        a = rc.Remote(10, "abc")
        self.assertEqual(rc.revision(a), rc.revision(rc.Remote(10, "abc")))
        self.assertNotEqual(rc.revision(a), rc.revision(rc.Remote(10, "abd")))
        self.assertRegex(rc.revision(a), r"^[0-9a-f]{12}$")

    def test_dem_revision_changes_with_any_file(self):
        base = {"dem/1_2.bin": rc.Remote(5, "a"), "dem/3_4.bin": rc.Remote(5, "b"), "x.pmtiles": rc.Remote(1, "x")}
        rev = rc.dem_revision(base)
        self.assertEqual(rev, rc.dem_revision(dict(reversed(base.items()))))
        self.assertEqual(rev, rc.dem_revision({**base, "x.pmtiles": rc.Remote(2, "y")}))
        self.assertNotEqual(rev, rc.dem_revision({**base, "dem/1_2.bin": rc.Remote(5, "c")}))
        self.assertNotEqual(rev, rc.dem_revision({**base, "dem/5_6.bin": rc.Remote(5, "d")}))
        self.assertNotEqual(rev, rc.dem_revision({k: v for k, v in base.items() if k != "dem/3_4.bin"}))
        self.assertIsNone(rc.dem_revision({"x.pmtiles": rc.Remote(1, "x")}))

    def test_next_revisions_changes_only_touched_entries(self):
        remote = {"a.pmtiles": rc.Remote(1, "a2"), "b.pmtiles": rc.Remote(1, "b2"), "dem/1_2.bin": rc.Remote(1, "d2")}
        old = {"schema": 1, "files": {"a.pmtiles": "old-a", "b.pmtiles": "old-b", "gone.pmtiles": "old-g"}, "dem": "old-d"}
        new = rc.next_revisions(old, remote, {"a.pmtiles"})
        self.assertEqual(new, {"schema": 1, "files": {"a.pmtiles": rc.revision(remote["a.pmtiles"]), "b.pmtiles": "old-b", "gone.pmtiles": "old-g"}, "dem": "old-d"})
        new = rc.next_revisions(old, remote, {"gone.pmtiles", "dem/9_9.bin"})
        self.assertNotIn("gone.pmtiles", new["files"])
        self.assertEqual(new["dem"], rc.dem_revision(remote))
        full = rc.next_revisions(None, remote, set())
        self.assertEqual(set(full["files"]), {"a.pmtiles", "b.pmtiles"})
        self.assertEqual(full["dem"], rc.dem_revision(remote))

    def test_parse_revisions(self):
        self.assertIsNone(rc.parse_revisions(None))
        self.assertIsNone(rc.parse_revisions("{"))
        self.assertIsNone(rc.parse_revisions('{"schema": 2, "files": {}}'))
        self.assertEqual(rc.parse_revisions('{"schema": 1, "files": {"a.pmtiles": "x", "b": 1}, "dem": "d"}'),
                         {"schema": 1, "files": {"a.pmtiles": "x"}, "dem": "d"})


class Main(unittest.TestCase):
    def setUp(self):
        self.build = Build(FILES)
        self.bucket = FakeBucket()
        self.parts = small_parts()
        self.parts.__enter__()
        self.assertEqual(run(self.bucket, self.build)[0], 0)  # the first upload sends everything
        self.first = revisions(self.bucket)
        self.bucket.writes.clear()

    def tearDown(self):
        self.parts.__exit__(None, None, None)

    def test_first_upload(self):
        self.assertEqual(set(self.first["files"]), {"climats.pmtiles", "france-terrain/beaujolais.pmtiles"})
        self.assertIn("dem", self.first)
        self.assertEqual(self.bucket.meta["current/revisions.json"], ("application/json", "public, max-age=60"))
        self.assertEqual(self.bucket.meta["current/climats.pmtiles"][0], "application/vnd.pmtiles")
        self.assertEqual(self.bucket.meta["current/dem/1_2.bin"][0], "application/octet-stream")

    def test_unchanged_build_sends_nothing(self):
        code, out = run(self.bucket, self.build)
        self.assertEqual((code, self.bucket.writes), (0, []))
        self.assertIn("0 to upload", out)

    def test_changed_archive_alone_is_sent_then_revisions(self):
        self.build.write("climats.pmtiles", b"climats v2!")
        code, out = run(self.bucket, self.build, "--dry-run")
        self.assertEqual((code, self.bucket.writes), (0, []))
        self.assertIn("upload changed", out)
        self.assertIn("climats.pmtiles: ", out)
        self.assertNotIn("beaujolais.pmtiles:", out)
        self.assertEqual(run(self.bucket, self.build)[0], 0)
        self.assertEqual(self.bucket.writes, ["current/climats.pmtiles", "current/revisions.json"])
        new = revisions(self.bucket)
        self.assertNotEqual(new["files"]["climats.pmtiles"], self.first["files"]["climats.pmtiles"])
        self.assertEqual(new["files"]["france-terrain/beaujolais.pmtiles"], self.first["files"]["france-terrain/beaujolais.pmtiles"])
        self.assertEqual(new["dem"], self.first["dem"])

    def test_dry_run_predicts_the_revisions_written(self):
        self.build.write("france-terrain/beaujolais.pmtiles", b"beaujolais terrain v2, several more parts")
        _, out = run(self.bucket, self.build, "--dry-run")
        run(self.bucket, self.build)
        self.assertIn(revisions(self.bucket)["files"]["france-terrain/beaujolais.pmtiles"], out)

    def test_identical_bytes_keep_their_revision(self):
        self.assertEqual(run(self.bucket, self.build, "--force", "climats.pmtiles")[0], 0)
        self.assertEqual(self.bucket.writes, ["current/climats.pmtiles", "current/revisions.json"])
        self.assertEqual(revisions(self.bucket), self.first)

    def test_named_files_only(self):
        self.build.write("climats.pmtiles", b"climats v2!")
        self.build.write("dem/1_2.bin", b"dem a v2")
        run(self.bucket, self.build, str(self.build.root / "climats.pmtiles"))
        self.assertEqual(self.bucket.writes, ["current/climats.pmtiles", "current/revisions.json"])
        self.assertEqual(revisions(self.bucket)["dem"], self.first["dem"])
        self.bucket.writes.clear()
        run(self.bucket, self.build, "--dem")
        self.assertEqual(self.bucket.writes, ["current/dem/1_2.bin", "current/revisions.json"])
        self.assertNotEqual(revisions(self.bucket)["dem"], self.first["dem"])
        with self.assertRaises(SystemExit):
            run(self.bucket, self.build, "missing.pmtiles")

    def test_new_dem_file_bumps_dem(self):
        self.build.write("dem/5_6.bin", b"dem c")
        run(self.bucket, self.build)
        self.assertEqual(self.bucket.writes, ["current/dem/5_6.bin", "current/revisions.json"])
        self.assertNotEqual(revisions(self.bucket)["dem"], self.first["dem"])
        self.assertEqual(revisions(self.bucket)["files"], self.first["files"])

    def test_files_missing_locally_are_kept_unless_delete(self):
        self.build.remove("climats.pmtiles")
        self.build.remove("dem/3_4.bin")
        run(self.bucket, self.build)
        self.assertEqual(self.bucket.writes, [])
        self.assertIn("current/climats.pmtiles", self.bucket.objects)
        run(self.bucket, self.build, "--dem", "--delete")
        self.assertEqual(self.bucket.writes, ["rm current/dem/3_4.bin", "current/revisions.json"])
        self.assertIn("current/climats.pmtiles", self.bucket.objects)
        self.bucket.writes.clear()
        run(self.bucket, self.build, "--delete")
        self.assertEqual(self.bucket.writes, ["rm current/climats.pmtiles", "current/revisions.json"])
        self.assertNotIn("climats.pmtiles", revisions(self.bucket)["files"])
        with self.assertRaises(SystemExit):
            run(self.bucket, self.build, "--delete", "climats.pmtiles")

    def test_invalid_revisions_are_rebuilt(self):
        self.bucket.objects["current/revisions.json"] = b"{"
        out = io.StringIO()
        with contextlib.redirect_stderr(out):
            run(self.bucket, self.build)
        self.assertIn("invalid", out.getvalue())
        self.assertEqual(revisions(self.bucket), self.first)


class InitCurrent(unittest.TestCase):
    def test_copies_inside_the_bucket_and_writes_revisions(self):
        source = {f"v/old/{k}": v for k, v in FILES.items()}
        bucket = FakeBucket({**source, "v/old/notes.txt": b"x", "climats.pmtiles": b"root"})
        build = Build({})
        code, out = run(bucket, build, "--init-current", "old", "--dry-run")
        self.assertEqual((code, bucket.writes), (0, []))
        self.assertEqual(run(bucket, build, "--init-current", "old")[0], 0)
        self.assertEqual(bucket.writes[-1], "current/revisions.json")
        self.assertTrue(all(w.startswith("cp v/old/") for w in bucket.writes[:-1]))
        self.assertNotIn("current/notes.txt", bucket.objects)
        for k, v in source.items():
            self.assertEqual(bucket.objects[k], v)  # the source stays
            self.assertEqual(bucket.objects["current/" + k[len("v/old/"):]], v)
        self.assertEqual(set(revisions(bucket)["files"]), {"climats.pmtiles", "france-terrain/beaujolais.pmtiles"})
        # A build equal to the copy then sends nothing.
        bucket.writes.clear()
        same = Build(FILES)
        self.assertEqual(run(bucket, same)[0], 0)
        self.assertEqual(bucket.writes, [])

    def test_refuses_a_filled_current(self):
        bucket = FakeBucket({"v/old/climats.pmtiles": b"a", "current/climats.pmtiles": b"b"})
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(run(bucket, Build({}), "--init-current", "old")[0], 1)
        self.assertEqual(bucket.writes, [])


def tearDownModule():
    for tmp in Build.made:
        tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
