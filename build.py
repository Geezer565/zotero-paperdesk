"""Build a reproducible PaperDesk XPI using only Python's standard library."""

import argparse
import base64
import hashlib
import html
from html.parser import HTMLParser
import io
import json
from pathlib import Path
import re
import stat
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
PLUGIN_ID = "paperdesk@local.research"
ADDON_FILES = (
    "manifest.json", "bootstrap.js", "logic.js", "storage.js", "ui.js",
    "engine.js", "providers.js", "profiles.js", "book.svg",
    "locale/en-US/paperdesk.ftl", "locale/zh-CN/paperdesk.ftl",
)
FILES = ADDON_FILES + ("slides.html",)
SLIDE_SCRIPTS = ("vendor/pptxgen.bundle.js", "layout.js", "export.js", "editor.js")
SLIDE_FILES = ("index.html", "style.css", "vendor/NOTICE.txt") + SLIDE_SCRIPTS
IMPORT_SLOT = '<template id="paperdesk-import"></template>'
OUTPUT = "paperdesk.xpi"
LOCAL_URL = "https://paperdesk.invalid/updates.json"


def _json(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + "\n").encode()


def _digest(data):
    return hashlib.sha256(data).hexdigest()


def _link(path):
    # Junctions on Windows also allow a directory to point outside the project.
    metadata = path.lstat()
    attrs = getattr(metadata, "st_file_attributes", 0)
    return stat.S_ISLNK(metadata.st_mode) or bool(attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def _sources(folder, allowed=ADDON_FILES):
    if not folder.is_dir() or _link(folder):
        raise ValueError(f"{folder.name}/ must be a regular directory")
    directories = {p.as_posix() for f in allowed for p in Path(f).parents}
    found = {}
    for item in folder.rglob("*"):
        name = item.relative_to(folder).as_posix()
        if _link(item):
            raise ValueError(f"Links are not allowed in {folder.name}/: {name}")
        if item.is_dir() and name in directories:
            continue
        if name not in allowed or not item.is_file():
            raise ValueError(f"Unexpected {folder.name} entry: {name}")
        payload = item.read_text(encoding="utf-8-sig").encode("utf-8")
        if not payload.strip():
            raise ValueError(f"Empty {folder.name} file: {name}")
        found[name] = payload
    missing = sorted(set(allowed) - found.keys())
    if missing:
        raise ValueError(f"Missing {folder.name} file(s): " + ", ".join(missing))
    return found


def _csp_hash(text):
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    return "'sha256-" + base64.b64encode(digest).decode("ascii") + "'"


class _SlideTemplate(HTMLParser):
    """Collect approved template tags without reserializing the document."""

    def __init__(self):
        super().__init__()
        self.scripts = []
        self.styles = []
        self.policies = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        raw = self.get_starttag_text()
        if tag == "script" and set(attrs) == {"src"} and attrs["src"] in SLIDE_SCRIPTS:
            self.scripts.append((raw + "</script>", attrs["src"]))
        elif tag == "link" and attrs == {"rel": "stylesheet", "href": "style.css"}:
            self.styles.append(raw)
        elif tag == "meta" and "http-equiv" in attrs:
            if (attrs["http-equiv"] or "").lower() != "content-security-policy":
                raise ValueError("Unexpected slide metadata")
            self.policies.append(raw)
        elif (tag in {"script", "style", "link", "base", "iframe", "embed", "object"}
              or any(k.startswith("on") or k in {"src", "srcset", "style", "poster", "xlink:href"} for k in attrs)
              or ("href" in attrs and not (attrs["href"] or "").startswith("#"))):
            raise ValueError(f"Unexpected slide resource or inline code in <{tag}>")


def _slides_html(folder):
    files = _sources(folder, SLIDE_FILES)
    page = files["index.html"].decode()
    template = _SlideTemplate()
    template.feed(page)
    template.close()
    if (sorted(name for _, name in template.scripts) != sorted(SLIDE_SCRIPTS)
            or len(template.styles) != 1 or len(template.policies) != 1
            or page.count(IMPORT_SLOT) != 1 or page.count("</body>") != 1):
        raise ValueError("Missing or duplicated slide asset, import template, policy, or body")
    style = files["style.css"].decode()
    if re.search(r"""@import\b|url\(\s*['"]?(?!['"\s]|data:|blob:|#)""", style, re.I):
        raise ValueError("External references are not allowed in slides/style.css")
    # Escape closing tags before hashing. Hash the exact UTF-8 text seen by the browser.
    style = re.sub(r"</(?=style)", r"<\\/", style, flags=re.I)
    replacements = {template.styles[0]: "<style>" + style + "</style>"}
    hashes = []
    for tag, name in template.scripts:
        script = re.sub(r"</(?=script)", r"<\\/", files[name].decode(), flags=re.I)
        # Source maps are development assets, never fetched by the standalone editor.
        script = re.sub(r"(?m)^[ \t]*//[#@][ \t]*sourceMappingURL=.*(?:\n|\Z)", "", script)
        hashes.append(_csp_hash(script))
        replacements[tag] = "<script>" + script + "</script>"
    policy = (
        "default-src 'none'; connect-src 'none'; object-src 'none'; "
        "base-uri 'none'; form-action 'none'; img-src data: blob:; "
        f"style-src {_csp_hash(style)}; script-src {' '.join(hashes)}"
    )
    replacements[template.policies[0]] = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
    notice = html.escape(files["vendor/NOTICE.txt"].decode())
    replacements["</body>"] = f'<pre id="paperdesk-licenses" hidden>{notice}</pre>\n</body>'
    if any(page.count(tag) != 1 for tag in replacements):
        raise ValueError("Unexpected or duplicated slide template tag")
    if page.index(template.policies[0]) > min(page.index(tag) for tag in replacements):
        raise ValueError("Slide CSP must precede all scripts and styles")
    # Replace tags in one pass so script strings cannot become new placeholders.
    pattern = "|".join(map(re.escape, replacements))
    result = re.sub(pattern, lambda m: replacements[m.group()], page)
    if result.count(IMPORT_SLOT) != 1:
        raise ValueError("Ambiguous slide import target")
    return result.encode("utf-8")


def _package(files):
    # Store text without platform-specific compression differences.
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
    files["slides.html"] = _slides_html(root / "slides")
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
