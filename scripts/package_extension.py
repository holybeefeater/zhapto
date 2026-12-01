"""Zip the extension.

    python scripts/package_extension.py          # site download (includes localhost for the demo replicas)
    python scripts/package_extension.py --store  # Chrome Web Store upload: store/zhapto-<version>.zip, no localhost

The store build removes the local-demo hosts so the listing asks only for the nine apps
(plus the per-site optional permission), which is what reviewers expect.
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "extension"
LOCAL = ("http://127.0.0.1/*", "http://localhost/*")


# Chrome Web Store limits checked at upload; fail here instead of in the dashboard.
LIMITS = {"name": 75, "short_name": 12, "description": 132}


def check_limits(manifest: dict) -> None:
    errors = [f"{k} is {len(manifest.get(k, ''))} characters (store limit {n})"
              for k, n in LIMITS.items() if len(manifest.get(k, "")) > n]
    if errors:
        raise SystemExit("manifest.json: " + "; ".join(errors))


def build(store: bool) -> Path:
    manifest = json.loads((SRC / "manifest.json").read_text())
    check_limits(manifest)
    if store:
        manifest["host_permissions"] = [h for h in manifest["host_permissions"] if h not in LOCAL]
        for cs in manifest["content_scripts"]:
            cs["matches"] = [m for m in cs["matches"] if m not in LOCAL]
        out = ROOT / "store" / f"zhapto-{manifest['version']}.zip"
        prefix = Path()
    else:
        out = ROOT / "web" / "public" / "zhapto-extension.zip"
        prefix = Path("zhapto-extension")
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(str(prefix / "manifest.json"), json.dumps(manifest, indent=2))
        for p in sorted(SRC.rglob("*")):
            rel = p.relative_to(SRC)
            if p.is_dir() or rel.parts[0] == "tests" or rel.name in ("manifest.json", "README.md"):
                continue
            z.write(p, prefix / rel)
    return out


if __name__ == "__main__":
    out = build("--store" in sys.argv)
    print(f"{out.relative_to(ROOT)}: {out.stat().st_size // 1024} KB")
