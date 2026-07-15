#!/usr/bin/env python3
from __future__ import annotations

import hashlib
import json
import pickle
import time
from pathlib import Path

import cv2
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / 'data/insulator-defect-detection-preview-v1'
EVIDENCE = ROOT / 'data/power-inspection-evidence-v2'
OUT = ROOT / 'mlops/artifacts/region-detector'
OUT.mkdir(parents=True, exist_ok=True)
MODEL_FILE = OUT / 'gridvision-region-detector-v1.pkl'
REPORT_FILE = OUT / 'training_report.json'
PATCH_SIZE = 64
RANDOM_SEED = 20260714
LABELS = {0: 'background', 1: 'pollution-flashover', 2: 'broken'}


def image_path(sample: dict) -> Path:
    return ROOT / sample['imageUrl'].lstrip('/')


def crop_pct(image: np.ndarray, box: dict, pad: float = 0.25) -> np.ndarray:
    h, w = image.shape[:2]
    x = box['x'] / 100 * w
    y = box['y'] / 100 * h
    bw = box['w'] / 100 * w
    bh = box['h'] / 100 * h
    px, py = bw * pad, bh * pad
    x1, y1 = max(0, int(x - px)), max(0, int(y - py))
    x2, y2 = min(w, int(x + bw + px)), min(h, int(y + bh + py))
    return image[y1:y2, x1:x2]


def feature(patch: np.ndarray) -> np.ndarray:
    patch = cv2.resize(patch, (PATCH_SIZE, PATCH_SIZE), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(patch, cv2.COLOR_BGR2GRAY)
    hog = cv2.HOGDescriptor((64, 64), (16, 16), (8, 8), (8, 8), 9).compute(gray).ravel()
    hsv = cv2.cvtColor(patch, cv2.COLOR_BGR2HSV)
    hist = []
    for ch, bins, rng in [(0, 18, [0, 180]), (1, 16, [0, 256]), (2, 16, [0, 256])]:
        row = cv2.calcHist([hsv], [ch], None, [bins], rng).ravel()
        row = row / (row.sum() + 1e-8)
        hist.extend(row.tolist())
    edges = cv2.Canny(gray, 70, 160)
    stats = np.array([
        gray.mean() / 255,
        gray.std() / 128,
        edges.mean() / 255,
        np.percentile(gray, 10) / 255,
        np.percentile(gray, 90) / 255,
    ], dtype=np.float32)
    return np.concatenate([hog.astype(np.float32), np.array(hist, dtype=np.float32), stats])


def iou(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> float:
    ax1, ay1, aw, ah = a; bx1, by1, bw, bh = b
    ax2, ay2, bx2, by2 = ax1 + aw, ay1 + ah, bx1 + bw, by1 + bh
    ix1, iy1, ix2, iy2 = max(ax1, bx1), max(ay1, by1), min(ax2, bx2), min(ay2, by2)
    inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    return inter / max(1, aw * ah + bw * bh - inter)


def nms(rows: list[dict], threshold: float = 0.25) -> list[dict]:
    kept = []
    for row in sorted(rows, key=lambda x: x['score'], reverse=True):
        box = (row['x'], row['y'], row['w'], row['h'])
        if all(iou(box, (k['x'], k['y'], k['w'], k['h'])) < threshold for k in kept):
            kept.append(row)
        if len(kept) >= 12:
            break
    return kept


def candidates(image: np.ndarray) -> list[tuple[int, int, int, int]]:
    h, w = image.shape[:2]
    min_side = min(h, w)
    rows: list[tuple[int, int, int, int]] = []
    # Coarse multi-scale windows keep the baseline deterministic and lightweight.
    for scale in (0.07, 0.11, 0.17):
        base = max(14, int(min_side * scale))
        for ratio in (0.7, 1.0, 1.4):
            bw = max(12, int(base * ratio)); bh = max(12, int(base / ratio))
            for y in range(0, max(1, h - bh + 1), max(10, bh)):
                for x in range(0, max(1, w - bw + 1), max(10, bw)):
                    rows.append((x, y, bw, bh))
    # Edge and warm-color connected components add content-aware proposals.
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    edge = cv2.dilate(cv2.Canny(gray, 60, 150), np.ones((3,3), np.uint8), iterations=1)
    warm = cv2.inRange(hsv, np.array([0,70,60]), np.array([35,255,255]))
    for mask in (edge, warm):
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:80]:
            x, y, bw, bh = cv2.boundingRect(contour)
            if bw * bh < 40 or bw > w * 0.6 or bh > h * 0.6:
                continue
            pad = max(3, int(max(bw, bh) * 0.35))
            x1, y1 = max(0, x-pad), max(0, y-pad)
            x2, y2 = min(w, x+bw+pad), min(h, y+bh+pad)
            rows.append((x1, y1, x2-x1, y2-y1))
    seen = set(); unique = []
    for row in rows:
        key = tuple(int(round(v/4)*4) for v in row)
        if key not in seen and row[2] >= 8 and row[3] >= 8:
            seen.add(key); unique.append(row)
    return unique[:450]


def detect(model: Pipeline, image: np.ndarray, threshold: float = 0.70) -> list[dict]:
    rows = []
    batch_boxes = candidates(image)
    feats = np.stack([feature(image[y:y+h, x:x+w]) for x, y, w, h in batch_boxes])
    probs = model.predict_proba(feats)
    classes = list(model.classes_)
    for box, pr in zip(batch_boxes, probs):
        idx = int(np.argmax(pr)); cls = int(classes[idx]); score = float(pr[idx])
        if cls == 0 or score < threshold:
            continue
        x, y, w, h = box
        rows.append({'x': x, 'y': y, 'w': w, 'h': h, 'classId': cls, 'label': LABELS[cls], 'score': score})
    return nms(rows)


def gt_boxes(sample: dict, image: np.ndarray) -> list[dict]:
    h, w = image.shape[:2]
    rows = []
    for obj in sample.get('objects', []):
        if int(obj.get('classId', 0)) not in (1, 2):
            continue
        b = obj['bboxPct']
        rows.append({'x': int(b['x']/100*w), 'y': int(b['y']/100*h), 'w': max(1, int(b['w']/100*w)), 'h': max(1, int(b['h']/100*h)), 'classId': int(obj['classId'])})
    return rows


def evaluate_detection(model: Pipeline, samples: list[dict], threshold: float = 0.70) -> dict:
    tp = fp = fn = 0; latencies = []; rows = []
    for sample in samples:
        image = cv2.imread(str(image_path(sample)))
        start = time.perf_counter(); pred = detect(model, image, threshold); latencies.append((time.perf_counter()-start)*1000)
        gt = gt_boxes(sample, image); used = set(); matched = 0
        for p in pred:
            best_i, best_j = 0.0, -1
            for j, g in enumerate(gt):
                if j in used or p['classId'] != g['classId']:
                    continue
                score = iou((p['x'],p['y'],p['w'],p['h']), (g['x'],g['y'],g['w'],g['h']))
                if score > best_i: best_i, best_j = score, j
            if best_i >= 0.10:
                used.add(best_j); tp += 1; matched += 1
            else: fp += 1
        fn += max(0, len(gt)-matched)
        rows.append({'sampleId': sample['id'], 'gt': len(gt), 'pred': len(pred), 'matched': matched})
    precision = tp / max(1, tp+fp); recall = tp / max(1, tp+fn); f1 = 2*precision*recall/max(1e-9,precision+recall)
    return {'samples':len(samples),'tp':tp,'fp':fp,'fn':fn,'precision':round(precision,4),'recall':round(recall,4),'f1':round(f1,4),'meanLatencyMs':round(float(np.mean(latencies)),2),'p95LatencyMs':round(float(np.percentile(latencies,95)),2),'iouThreshold':0.10,'scoreThreshold':threshold,'rows':rows}


def main() -> None:
    rng = np.random.default_rng(RANDOM_SEED)
    manifest = json.loads((DATASET/'manifest.json').read_text('utf-8'))
    train_samples = [x for x in manifest if x['split'] == 'train']
    val_samples = [x for x in manifest if x['split'] == 'val']
    test_samples = [x for x in manifest if x['split'] == 'test']
    X, y = [], []
    size_bank = []
    for sample in train_samples:
        image = cv2.imread(str(image_path(sample))); h,w=image.shape[:2]
        positives=[]
        for obj in sample.get('objects', []):
            cls=int(obj.get('classId',0))
            if cls not in (1,2): continue
            patch=crop_pct(image,obj['bboxPct']);
            if patch.size == 0: continue
            X.append(feature(patch)); y.append(cls); positives.append(obj['bboxPct'])
            size_bank.append((max(10,int(obj['bboxPct']['w']/100*w)),max(10,int(obj['bboxPct']['h']/100*h))))
        # Three negative patches per positive, sampled away from defect boxes.
        for _ in range(max(8, len(positives)*3)):
            bw,bh=size_bank[int(rng.integers(0,len(size_bank)))] if size_bank else (24,24)
            x=int(rng.integers(0,max(1,w-bw))); yy=int(rng.integers(0,max(1,h-bh)))
            if any(iou((x,yy,bw,bh),(int(b['x']/100*w),int(b['y']/100*h),max(1,int(b['w']/100*w)),max(1,int(b['h']/100*h))))>0.05 for b in positives):
                continue
            X.append(feature(image[yy:yy+bh,x:x+bw])); y.append(0)
    X=np.stack(X); y=np.array(y,dtype=int)
    model=Pipeline([('scale',StandardScaler()),('clf',LogisticRegression(max_iter=4000,class_weight='balanced',C=0.5,random_state=RANDOM_SEED))])
    model.fit(X,y)
    payload={'model':model,'labels':LABELS,'patchSize':PATCH_SIZE,'scoreThreshold':0.70,'createdAt':'2026-07-14','datasetVersion':'idid-preview-v1','feature':'HOG+HSV+edge'}
    MODEL_FILE.write_bytes(pickle.dumps(payload))
    model_hash=hashlib.sha256(MODEL_FILE.read_bytes()).hexdigest()
    report={'runId':'RUN-GRIDVISION-REGION-001','modelName':'GridVision Region Detector','modelVersion':'1.0.0','modelHash':model_hash,'task':'object_detection','training':{'images':len(train_samples),'patches':len(y),'classDistribution':{LABELS[int(k)]:int(v) for k,v in zip(*np.unique(y,return_counts=True))}},'validation':evaluate_detection(model,val_samples),'test':evaluate_detection(model,test_samples),'limitations':['训练集规模较小，仅覆盖绝缘子污闪与破损区域','跨线路、不同传感器和复杂天气仍需独立验收','部署前需使用更大规模强标注数据训练深度检测模型']}
    REPORT_FILE.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'ok':True,'model':str(MODEL_FILE.relative_to(ROOT)),'report':str(REPORT_FILE.relative_to(ROOT)),'metrics':report['test']},ensure_ascii=False))

if __name__=='__main__': main()
