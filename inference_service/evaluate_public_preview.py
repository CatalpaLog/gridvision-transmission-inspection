#!/usr/bin/env python3
from __future__ import annotations
import json, statistics, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from infer import infer

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'/'insulator-defect-detection-preview-v1'
manifest=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))
rows=[]; tp=fp=tn=fn=0; latencies=[]; object_hits=0; defect_objects=0

def iou(a,b):
    ax1,ay1,aw,ah=a; bx1,by1,bw,bh=b
    ax2,ay2=ax1+aw,ay1+ah; bx2,by2=bx1+bw,by1+bh
    ix=max(0,min(ax2,bx2)-max(ax1,bx1)); iy=max(0,min(ay2,by2)-max(ay1,by1))
    inter=ix*iy
    return inter/max(1e-9,aw*ah+bw*bh-inter)

for item in manifest:
    image_path=ROOT/item['imageUrl'].replace('/data/','data/')
    result=infer(image_path)
    pred=bool(result['boxes']); truth=bool(item['hasDefect'])
    if truth and pred: tp+=1
    elif truth and not pred: fn+=1
    elif not truth and pred: fp+=1
    else: tn+=1
    gt=[o['bboxPct'] for o in item['objects'] if o['label']!='insulator']
    preds=[b for b in result['boxes']]
    hits=0
    for g in gt:
        defect_objects+=1
        gb=[g['x'],g['y'],g['w'],g['h']]
        if any(iou(gb,[p['x'],p['y'],p['w'],p['h']])>=0.10 for p in preds): hits+=1
    object_hits+=hits
    latencies.append(float(result['latencyMs']))
    rows.append({
        'sampleId':item['id'],'split':item['split'],'groundTruthDefect':truth,'defectClasses':item['defectClasses'],
        'predictedDefect':pred,'rawConfidence':result['rawConfidence'],'latencyMs':result['latencyMs'],
        'predictedBoxes':result['boxes'],'groundTruthBoxes':gt,'matchedDefectObjectsAtIoU0.10':hits,
        'classificationOutcome':'TP' if truth and pred else 'FN' if truth else 'FP' if pred else 'TN'
    })
precision=tp/(tp+fp) if tp+fp else 0; recall=tp/(tp+fn) if tp+fn else 0
f1=2*precision*recall/(precision+recall) if precision+recall else 0
sorted_lat=sorted(latencies); p95=sorted_lat[min(len(sorted_lat)-1,max(0,int(len(sorted_lat)*.95)-1))]
report={
    'runId':'RUN-PUBLIC-PREVIEW-CV-001','datasetVersion':'v1.0.0-public-preview','model':'CV-Heuristic Fallback 1.0.0',
    'generatedAt':'2026-07-14','evaluationType':'image-level defect presence + weak object overlap baseline',
    'sampleCount':len(rows),'confusion':{'tp':tp,'fp':fp,'tn':tn,'fn':fn},
    'metrics':{'precision':round(precision,4),'recall':round(recall,4),'f1':round(f1,4),'objectHitRateAtIoU0.10':round(object_hits/defect_objects,4) if defect_objects else 0,'meanLatencyMs':round(statistics.mean(latencies),2),'p95LatencyMs':round(p95,2)},
    'rows':rows,
    'conclusion':'固定强标注集回归结果显示，召回率与目标定位命中率未达到模型准入阈值；该模型保持开发阶段，误检与漏检样本进入困难样本治理。'
}
out=ROOT/'backend'/'data'/'public-preview-evaluation.json'; out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:report[k] for k in ['runId','sampleCount','confusion','metrics','conclusion']},ensure_ascii=False,indent=2))
