#!/usr/bin/env python3
import hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
D=ROOT/'data/power-inspection-evidence-v2'
rows=json.loads((D/'manifest.json').read_text('utf-8'))
stats=json.loads((D/'stats.json').read_text('utf-8'))
errors=[]; hashes={}; ids=set()
for x in rows:
    if x['id'] in ids: errors.append(f'duplicate id {x["id"]}')
    ids.add(x['id'])
    p=ROOT/x['imageUrl'].lstrip('/')
    if not p.exists(): errors.append(f'missing {p}'); continue
    digest=hashlib.sha256(p.read_bytes()).hexdigest()
    if digest!=x['sha256']: errors.append(f'hash mismatch {x["id"]}')
    if x.get('role') != 'training_augmentation':
        if digest in hashes: errors.append(f'duplicate raw sha {x["id"]} {hashes[digest]}')
        hashes[digest]=x['id']
    if x.get('role') == 'training_augmentation' and x.get('split')!='train': errors.append(f'derived sample outside train {x["id"]}')
    if x.get('labelStrength')=='strong_box':
        for o in x.get('objects',[]):
            b=o.get('bboxPct',{})
            if any(float(b.get(k,0))<0 for k in ['x','y','w','h']) or float(b.get('x',0))+float(b.get('w',0))>100.1 or float(b.get('y',0))+float(b.get('h',0))>100.1: errors.append(f'bbox out of range {x["id"]}')
raw=[x for x in rows if x.get('role') != 'training_augmentation']
if len(raw)!=stats['rawIndependentImages']: errors.append('raw count mismatch')
if len(rows)!=stats['totalBrowsableSamples']: errors.append('total count mismatch')
report={'status':'PASS' if not errors else 'FAIL','rawIndependentImages':len(raw),'totalBrowsableSamples':len(rows),'duplicateRawSha':len(raw)-len(hashes),'errors':errors,'warnings':['正常/困难负样本仍少于生产训练建议量','跨来源弱标签必须经行业审核后才能进入正式验收']}
(D/'validation_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
sys.exit(1 if errors else 0)
