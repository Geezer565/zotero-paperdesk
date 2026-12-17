"""Build a reproducible PaperDesk XPI using only Python's standard library."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
PLUGIN_ID = "paperdesk@local.research"
FILES = (
    "manifest.json", "bootstrap.js", "logic.js", "storage.js", "ui.js",
    "engine.js", "providers.js", "profiles.js", "book.svg",
    "locale/en-US/paperdesk.ftl", "locale/zh-CN/paperdesk.ftl",
)
OUTPUT = "paperdesk.xpi"
LOCAL_URL = "https://paperdesk.invalid/updates.json"


def _json(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + "\n").encode()


def _digest(data):
    return hashlib.sha256(data).hexdigest()


def _link(path):
    # Junctions on Windows also allow a directory to point outside the project.
    attrs = getattr(path.lstat(), "st_file_attributes", 0)
    return path.is_symlink() or bool(attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def _sources(folder):
    if _link(folder) or not folder.is_dir():
        raise ValueError("addon/ must be a regular directory")
    directories = {p.as_posix() for f in FILES for p in Path(f).parents}
    found = {}
    for item in folder.rglob("*"):
        name = item.relative_to(folder).as_posix()
        if _link(item):
            raise ValueError(f"Links are not allowed in addon/: {name}")
        if item.is_dir() and name in directories:
            continue
        if name not in FILES or not item.is_file():
            raise ValueError(f"Unexpected addon entry: {name}")
        payload = item.read_text(encoding="utf-8-sig").encode("utf-8")
        if not payload.strip():
            raise ValueError(f"Empty addon file: {name}")
        found[name] = payload
    missing = sorted(set(FILES) - found.keys())
    if missing:
        raise ValueError("Missing addon file(s): " + ", ".join(missing))
    return found


def _package(files):
    # Store the small text bundle without platform-specific compression differences.
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as package:
        for name in FILES:
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            package.writestr(info, files[name], compress_type=zipfile.ZIP_STORED)
    return buf.getvalue()


def build(root=ROOT, repo=None, tag=None):
    """Return the exact release assets, or a standalone local build without updates."""
    if repo is not None and (
        not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?/[A-Za-z0-9_.-]{1,100}", repo)
        or repo.split("/")[1] in {".", ".."} or repo.endswith(".git")
    ):
        raise ValueError("Expected --repo OWNER/REPOSITORY, without a URL or .git suffix")
    files = _sources(root / "addon")
    manifest = json.loads(files["manifest.json"])
    app = manifest["applications"]["zotero"]
    version = manifest["version"]
    if manifest["manifest_version"] != 2 or app["id"] != PLUGIN_ID:
        raise ValueError("Unexpected manifest format or Zotero plugin ID")
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected a stable three-part version in manifest.json")
    if tag is not None and (not repo or tag != f"v{version}"):
        raise ValueError(f"Release builds require --repo and the exact tag v{version}")
    compatibility = {k: app[k] for k in ("strict_min_version", "strict_max_version")}
    if not all(compatibility.values()):
        raise ValueError("Declare Zotero compatibility in manifest.json")
    app["update_url"] = LOCAL_URL
    if repo:
        home = f"https://github.com/{repo}"
        manifest["homepage_url"] = home
        app["update_url"] = f"{home}/releases/latest/download/updates.json"
    files["manifest.json"] = _json(manifest)
    xpi = _package(files)
    assets = {OUTPUT: xpi}
    if repo:
        update = {
            "version": version,
            "update_link": f"{home}/releases/download/v{version}/{OUTPUT}",
            "update_hash": f"sha256:{_digest(xpi)}",
            "applications": {"zotero": compatibility},
        }
        assets["updates.json"] = _json({"addons": {PLUGIN_ID: {"updates": [update]}}})
    assets["SHA256SUMS"] = "".join(
        f"{_digest(data)}  {name}\n" for name, data in assets.items()
    ).encode("ascii")
    return assets


def write_assets(root, assets):
    dest = root / "dist"
    dest.mkdir(exist_ok=True)
    if _link(dest):
        raise ValueError("dist/ cannot be a symbolic link or junction")
    # Never leave a stale public update index beside a standalone local XPI.
    old = dest / "updates.json"
    if "updates.json" not in assets and old.exists():
        if _link(old) or PLUGIN_ID not in json.loads(old.read_bytes()).get("addons", {}):
            raise ValueError("Unrecognized dist/updates.json; move it before building locally")
        old.unlink()
    with tempfile.TemporaryDirectory(dir=dest) as stage:
        for name, data in assets.items():
            tmp = Path(stage) / name
            tmp.write_bytes(data)
            tmp.replace(dest / name)
            print(f"dist/{name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", help="GitHub OWNER/REPOSITORY for public release URLs")
    parser.add_argument("--tag", help="Check the Git tag against the plugin version")
    args = parser.parse_args()
    try:
        assets = build(ROOT, args.repo, args.tag)
        write_assets(ROOT, assets)
    except (OSError, KeyError, ValueError, TypeError) as exc:
        parser.error(str(exc))
    if not args.repo:
        print("Local build only. Online updates are disabled.")


if __name__ == "__main__":
    main()
