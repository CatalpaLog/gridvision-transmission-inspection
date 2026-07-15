#!/usr/bin/env python3
"""Download the optional MPID dataset from the author's public Google Drive folder.

The dataset is not bundled with the system package. The user must explicitly
acknowledge the dataset's CC BY 4.0 terms before downloading.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

MPID_FOLDER_URL = "https://drive.google.com/drive/folders/1HfByI7MaTWUkrbozej27tye3aAKKJQMy?usp=sharing"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Download MPID from the official Google Drive folder")
    parser.add_argument("--dst", type=Path, default=Path("data/external/mpid"), help="Destination directory")
    parser.add_argument(
        "--confirm-license",
        action="store_true",
        help="Confirm that you reviewed and accept the MPID CC BY 4.0 attribution requirements",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not args.confirm_license:
        print(
            "Refusing to download. Review data/THIRD_PARTY_NOTICES.md and rerun with --confirm-license.",
            file=sys.stderr,
        )
        return 2

    try:
        import gdown  # type: ignore
    except ImportError:
        print("Missing dependency: gdown. Install it with: python -m pip install gdown", file=sys.stderr)
        return 3

    args.dst.mkdir(parents=True, exist_ok=True)
    print(f"Downloading MPID into: {args.dst.resolve()}")
    result = gdown.download_folder(url=MPID_FOLDER_URL, output=str(args.dst), quiet=False, use_cookies=False)
    if not result:
        print("Download returned no files. The upstream Google Drive structure or access policy may have changed.", file=sys.stderr)
        return 4

    print(f"Downloaded {len(result)} files. Preserve attribution and validate labels before use.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
