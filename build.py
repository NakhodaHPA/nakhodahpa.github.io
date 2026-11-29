"""Assemble the Pages site with a verified viewer from a demo release."""

import argparse
import hashlib
import shutil
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VIEWER_FILES = {
    "index.html", "style.css", "dashboard.js", "sample-recording.json", "summary.json", "LICENSE",
    "fonts/cmunss.otf", "fonts/cmunsx.otf", "fonts/OFL.txt",
}
VIEWER_ICONS = {"favicon.png", "icons.css", "icons.png"}


def install_viewer(source, target):
    target.mkdir()
    with tarfile.open(source, "r:gz") as archive:
        available = {}
        for member in archive.getmembers():
            name = member.name.removeprefix("./")
            if member.isdir() and name in {".", "", "fonts"}:
                continue
            if not member.isfile() or name not in VIEWER_FILES | VIEWER_ICONS or name in available:
                raise ValueError(f"Unexpected archive member {name}.")
            available[name] = member
        if available.keys() not in (VIEWER_FILES, VIEWER_FILES | VIEWER_ICONS):
            raise ValueError("The viewer archive is incomplete.")
        for name, member in available.items():
            destination = target / name
            destination.parent.mkdir(exist_ok=True)
            with archive.extractfile(member) as content, destination.open("xb") as output:
                shutil.copyfileobj(content, output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("sha256", help="The SHA-256 digest recorded for the released viewer archive")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output directory.")
    with args.archive.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != args.sha256.lower():
            parser.error("The archive digest does not match the demo release.")
    with tempfile.TemporaryDirectory(dir=args.output.parent) as directory:
        candidate = Path(directory) / "site"
        candidate.mkdir()
        for file in (".nojekyll", "index.html"):
            shutil.copy2(ROOT / file, candidate)
        shutil.copytree(ROOT / "assets", candidate / "assets")
        shutil.copytree(ROOT / "teaser", candidate / "teaser",
                        ignore=shutil.ignore_patterns("*.py", "__pycache__"))
        install_viewer(args.archive, candidate / "replay")
        candidate.rename(args.output)


if __name__ == "__main__":
    main()
