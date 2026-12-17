"""Exercise the build in temporary directories without accessing local profiles."""

import base64
import hashlib
import html
import io
import json
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build

REPO = "example/zotero-paperdesk"
ADDON = {
    "manifest.json", "bootstrap.js", "logic.js", "storage.js", "ui.js",
    "engine.js", "providers.js", "profiles.js", "book.svg",
    "locale/en-US/paperdesk.ftl", "locale/zh-CN/paperdesk.ftl",
}
EXPECTED = ADDON | {"slides.html"}


def hash_source(source):
    digest = hashlib.sha256(source.encode("utf-8")).digest()
    return "'sha256-" + base64.b64encode(digest).decode("ascii") + "'"


class BuildTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.src = self.root / "addon"
        shutil.copytree(build.ROOT / "addon", self.src)
        self.slides = self.root / "slides"
        shutil.copytree(build.ROOT / "slides", self.slides)
        self.manifest = self.src / "manifest.json"
        self.version = json.loads(self.manifest.read_bytes())["version"]

    def bundled_slides(self):
        assets = build.build(self.root)
        self.assertEqual(set(assets), {"paperdesk.xpi", "SHA256SUMS"})
        with ZipFile(io.BytesIO(assets["paperdesk.xpi"])) as package:
            self.assertCountEqual(package.namelist(), EXPECTED)
            return package.read("slides.html").decode("utf-8")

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
        self.assertEqual({p.name for p in dest.iterdir()}, {"paperdesk.xpi", "SHA256SUMS"})
        with ZipFile(dest / "paperdesk.xpi") as bundle:
            obj = json.loads(bundle.read("manifest.json"))
        self.assertEqual(obj["applications"]["zotero"]["update_url"], "https://paperdesk.invalid/updates.json")
        self.assertNotIn(REPO, json.dumps(obj))

    def test_normalized_line_endings_and_reproducible_bytes(self):
        expected = build.build(self.root, REPO)
        for folder, names in ((self.src, ADDON), (self.slides, build.SLIDE_FILES)):
            for name in names:
                path = folder / name
                path.write_bytes(path.read_text(encoding="utf-8-sig").replace("\n", "\r\n").encode("utf-8"))
        self.assertEqual(expected, build.build(self.root, REPO))

    def test_slide_bundle_is_self_contained_and_hashes_exact_inline_bytes(self):
        page = self.bundled_slides()
        source = (self.slides / "index.html").read_text(encoding="utf-8-sig")
        names = re.findall(r'<script src="([^"]+)"></script>', source)
        self.assertCountEqual(names, ["editor.js", "layout.js", "export.js", "vendor/pptxgen.bundle.js"])
        scripts = re.findall(r"<script>(.*?)</script>", page, re.S)
        self.assertEqual(len(scripts), len(names))
        for body, name in zip(scripts, names):
            lines = (self.slides / name).read_text(encoding="utf-8-sig").splitlines(keepends=True)
            original = "".join(line for line in lines if not line.lstrip().startswith("//# sourceMappingURL="))
            self.assertNotIn("sourceMappingURL=", body)
            self.assertEqual(body.replace("<\\/", "</"), original.replace("<\\/", "</"))
        style, = re.findall(r"<style>(.*?)</style>", page, re.S)
        policy, = re.findall(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', page)
        self.assertEqual(re.findall(r"'sha256-[^']+'", policy), [hash_source(style), *map(hash_source, scripts)])
        self.assertIn("default-src 'none'", policy)
        self.assertIn("connect-src 'none'", policy)
        self.assertIn("img-src data: blob:", policy)
        self.assertNotRegex(policy, r"unsafe-|https?:|[' ]self")
        self.assertLess(page.index(policy), page.index("<style>"))
        self.assertNotRegex(page, r'<script\s+src=|<link\s+rel="stylesheet"')
        self.assertEqual(page.count('<template id="paperdesk-import"></template>'), 1)
        self.assertNotIn("\r", page)

    def test_licenses_and_script_strings_cannot_terminate_elements(self):
        notice = 'A & B <em>"license"</em> </pre><script>alert(1)</script>'
        (self.slides / "vendor/NOTICE.txt").write_bytes(notice.encode())
        (self.slides / "editor.js").write_bytes(b'const marker = "</ScRiPt><p>test</p>";')
        page = self.bundled_slides()
        self.assertIn('<pre id="paperdesk-licenses" hidden>' + html.escape(notice) + '</pre>', page)
        self.assertEqual(page.lower().count("</script>"), 4)
        self.assertIn(r"<\/ScRiPt>", page)

    def test_slides_reject_unknown_and_missing_files(self):
        extra = self.slides / "vendor" / ".env"
        extra.write_text("private")
        with self.assertRaisesRegex(ValueError, "Unexpected"):
            build.build(self.root)
        extra.unlink()
        (self.slides / "vendor" / "NOTICE.txt").unlink()
        with self.assertRaisesRegex(ValueError, "Missing"):
            build.build(self.root)

    def test_slides_reject_symlinks(self):
        linked = self.slides / "editor.js"
        linked.unlink()
        try:
            linked.symlink_to(self.src / "ui.js")
        except (OSError, NotImplementedError):
            # On restricted Windows hosts, exercise the reparse-point branch instead.
            linked.touch()
            real_lstat = Path.lstat
            def attributes(path):
                if path == linked:
                    return SimpleNamespace(st_mode=stat.S_IFREG, st_file_attributes=stat.FILE_ATTRIBUTE_REPARSE_POINT)
                return real_lstat(path)
            with patch.object(Path, "lstat", attributes), self.assertRaisesRegex(ValueError, "Links"):
                build.build(self.root)
            return
        with self.assertRaisesRegex(ValueError, "Links"):
            build.build(self.root)

    def test_slides_reject_unapproved_resources_and_missing_import_slot(self):
        src = self.slides / "index.html"
        page = src.read_text(encoding="utf-8-sig")
        for injected in ('<script src="https://example.invalid/other.js"></script>',
                         '<script>run()</script>', '<img src="tracking.png">', '<button onclick="run()">'):
            src.write_text(page.replace("<body>", "<body>" + injected), encoding="utf-8")
            with self.subTest(injected=injected), self.assertRaises(ValueError):
                build.build(self.root)
        src.write_text(page.replace(build.IMPORT_SLOT, ""), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "import template"):
            build.build(self.root)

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
