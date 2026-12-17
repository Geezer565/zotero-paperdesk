"""Exercise the build in temporary directories without accessing local profiles."""

import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build

REPO = "example/zotero-paperdesk"
EXPECTED = {
    "manifest.json", "bootstrap.js", "logic.js", "storage.js", "ui.js",
    "engine.js", "providers.js", "profiles.js", "book.svg",
    "locale/en-US/paperdesk.ftl", "locale/zh-CN/paperdesk.ftl",
}


class BuildTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.src = self.root / "addon"
        shutil.copytree(build.ROOT / "addon", self.src)
        self.manifest = self.src / "manifest.json"
        self.version = json.loads(self.manifest.read_bytes())["version"]

    def test_release_contract(self):
        original = self.manifest.read_bytes()
        assets = build.build(self.root, REPO, f"v{self.version}")
        self.assertEqual(set(assets), {"paperdesk.xpi", "updates.json", "SHA256SUMS"})
        with ZipFile(io.BytesIO(assets["paperdesk.xpi"])) as package:
            self.assertIsNone(package.testzip())
            self.assertCountEqual(package.namelist(), EXPECTED)
            app = json.loads(package.read("manifest.json"))["applications"]["zotero"]
        home = f"https://github.com/{REPO}/releases"
        self.assertEqual(app["update_url"], home + "/latest/download/updates.json")
        self.assertEqual(app["id"], "paperdesk@local.research")
        update, = json.loads(assets["updates.json"])["addons"][app["id"]]["updates"]
        self.assertEqual(update["version"], self.version)
        self.assertEqual(update["update_link"], f"{home}/download/v{self.version}/paperdesk.xpi")
        self.assertEqual(update["update_hash"], "sha256:" + hashlib.sha256(assets["paperdesk.xpi"]).hexdigest())
        limits = {k: app[k] for k in ("strict_min_version", "strict_max_version")}
        self.assertEqual(update["applications"]["zotero"], limits)
        self.assertEqual(self.manifest.read_bytes(), original)
        self.assertCountEqual(
            assets["SHA256SUMS"].decode().splitlines(),
            [f"{hashlib.sha256(assets[key]).hexdigest()}  {key}" for key in ("paperdesk.xpi", "updates.json")],
        )

    def test_local_cli_removes_stale_release_metadata(self):
        script = self.root / "build.py"
        shutil.copyfile(build.ROOT / "build.py", script)
        dest = self.root / "dist"
        subprocess.run([sys.executable, str(script), "--repo", REPO], check=True, capture_output=True)
        self.assertTrue((dest / "updates.json").exists())
        subprocess.run([sys.executable, str(script)], check=True, capture_output=True)
        self.assertFalse((dest / "updates.json").exists())
        with ZipFile(dest / "paperdesk.xpi") as bundle:
            obj = json.loads(bundle.read("manifest.json"))
        self.assertEqual(obj["applications"]["zotero"]["update_url"], "https://paperdesk.invalid/updates.json")
        self.assertNotIn(REPO, json.dumps(obj))

    def test_normalized_line_endings_and_reproducible_bytes(self):
        expected = build.build(self.root, REPO)
        for name in EXPECTED:
            path = self.src / name
            path.write_bytes(path.read_text(encoding="utf-8-sig").replace("\n", "\r\n").encode("utf-8"))
        self.assertEqual(expected, build.build(self.root, REPO))

    def test_exclude_other_files_and_reject_unlisted_input(self):
        (self.root / "private.txt").write_text("not part of the release")
        self.assertNotIn(b"not part of the release", build.build(self.root)["paperdesk.xpi"])
        extra = self.src / "locale" / "en-US" / ".env"
        extra.write_text("private")
        with self.assertRaisesRegex(ValueError, "Unexpected"):
            build.build(self.root)
        extra.unlink()
        (self.src / "engine.js").unlink()
        with self.assertRaisesRegex(ValueError, "Missing"):
            build.build(self.root)

    def test_invalid_release_parameters(self):
        for repo in ("", "../x", "owner/..", "owner/repo.git", "foo/bar/baz", "https://github.com/me/demo"):
            with self.subTest(repo=repo), self.assertRaises(ValueError):
                build.build(self.root, repo)
        with self.assertRaisesRegex(ValueError, "exact tag"):
            build.build(self.root, REPO, "v0.0.0-wrong-tag")
