#!/usr/bin/env python3
"""Validate the bundled public preview dataset and write a machine-readable report."""
from __future__ import annotations
import argparse, hashlib, json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--dataset', default=str(ROOT / 'data' / 'insulator-defect-detection-preview-v1'))
parser.add_argument('--output', default='')
args = parser.parse_args()
base = Path(args.dataset).expanduser().resolve()
manifest = json.loads((base / 'manifest.json').read_text(encoding='utf-8'))
errors=[]; warnings=[]; hashes=Counter(); split_members={}
for split in ('train','val','test'):
    p=base/'splits'/f'{split}.txt'
    split_members[split]=set(x.strip() for x in p.read_text(encoding='utf-8').splitlines() if x.strip()) if p.exists() else set()
    if not p.exists(): errors.append(f'missing split file: {p}')
for a in split_members:
    for b in split_members:
        if a < b:
            overlap=split_members[a] & split_members[b]
            if overlap: errors.append(f'split overlap {a}/{b}: {sorted(overlap)[:3]}')
for row in manifest:
    image=ROOT / row['imageUrl'].lstrip('/')
    mask=ROOT / row['maskUrl'].lstrip('/')
    label=base/'labels'/f"{row['id']}.txt"
    for kind,p in [('image',image),('mask',mask),('label',label)]:
        if not p.exists(): errors.append(f'missing {kind}: {p}')
    if image.exists():
        sha=hashlib.sha256(image.read_bytes()).hexdigest(); hashes[sha]+=1
        if sha != row['sha256']: errors.append(f'hash mismatch: {row["id"]}')
    for obj in row.get('objects',[]):
        box=obj.get('bboxPct',{})
        vals=[box.get(k) for k in ('x','y','w','h')]
        if not all(isinstance(v,(int,float)) for v in vals): errors.append(f'invalid box fields: {obj.get("id")}'); continue
        x,y,w,h=vals
        if w<=0 or h<=0 or x<0 or y<0 or x+w>100.001 or y+h>100.001: errors.append(f'out-of-range box: {obj.get("id")}')
    expected_full=f"data/insulator-defect-detection-preview-v1/images/{row['id']}.jpg"
    expected_local=f"images/{row['id']}.jpg"
    if not ({expected_full, expected_local} & split_members.get(row['split'], set())): errors.append(f'missing split membership: {row["id"]}')
if any(c>1 for c in hashes.values()): errors.append('duplicate image hashes detected')
normal=sum(not x.get('hasDefect') for x in manifest)
if normal < 5: warnings.append(f'normal samples are insufficient: {normal}')
if len(manifest)<100: warnings.append(f'dataset is a preview/regression subset, not training scale: {len(manifest)} images')
report={
  'dataset':str(base.relative_to(ROOT)), 'status':'PASS_WITH_WARNINGS' if not errors and warnings else ('PASS' if not errors else 'FAIL'),
  'images':len(manifest), 'objects':sum(len(x.get('objects',[])) for x in manifest),
  'splits':{k:len(v) for k,v in split_members.items()}, 'duplicateHashes':sum(c-1 for c in hashes.values() if c>1),
  'errors':errors, 'warnings':warnings
}
out=Path(args.output).expanduser().resolve() if args.output else base/'validation-report.json'
out.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
raise SystemExit(1 if errors else 0)
