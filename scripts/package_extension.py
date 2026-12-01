"""Zip the extension for the website download: `python scripts/package_extension.py`."""
import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC, OUT = ROOT / "extension", ROOT / "web" / "public" / "zhapto-extension.zip"

with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for d, _, files in os.walk(SRC):
        if Path(d).name == "tests" or "tests" in Path(d).relative_to(SRC).parts:
            continue
        for f in sorted(files):
            p = Path(d) / f
            z.write(p, Path("zhapto-extension") / p.relative_to(SRC))
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024} KB")
