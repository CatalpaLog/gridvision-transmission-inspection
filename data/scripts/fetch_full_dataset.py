#!/usr/bin/env python3
"""Download the full CC BY 4.0 Insulator-Defect Detection dataset via dataset-tools.

The 17-image preview subset is already bundled. This command is opt-in because the full
archive is about 2.43 GB and users must confirm the attribution/license requirements.
"""
from __future__ import annotations
import argparse
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('--dst', default='data/external')
parser.add_argument('--confirm-license', action='store_true')
args=parser.parse_args()
if not args.confirm_license:
    raise SystemExit('请先阅读 data/THIRD_PARTY_NOTICES.md，并加 --confirm-license 确认遵守 CC BY 4.0。')
try:
    import dataset_tools as dtools
except ImportError as exc:
    raise SystemExit('请先执行: python -m pip install --upgrade dataset-tools') from exc
out=Path(args.dst).expanduser().resolve(); out.mkdir(parents=True,exist_ok=True)
print(f'Downloading to {out} ...')
dtools.download(dataset='Insulator-Defect Detection', dst_dir=str(out))
print('Download finished. Do not mix this full dataset into a frozen version before running QA and recording a new hash.')
