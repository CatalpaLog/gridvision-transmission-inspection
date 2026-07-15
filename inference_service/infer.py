#!/usr/bin/env python3
"""Local image inference adapter for the transmission inspection platform.

The packaged development baseline produces candidate regions from image pixels. Model scores,
business rules and human decisions remain independent throughout the workflow.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pickle
import sys
import time
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
REGION_MODEL = ROOT / 'mlops/artifacts/region-detector/gridvision-region-detector-v1.pkl'
MODEL_NAME = 'GridVision Region Detector'
MODEL_VERSION = '1.0.0'

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def bbox_percent(x: int, y: int, w: int, h: int, width: int, height: int) -> dict:
    return {
        'x': round(x / width * 100, 2), 'y': round(y / height * 100, 2),
        'w': round(w / width * 100, 2), 'h': round(h / height * 100, 2),
    }


def heuristic_fallback(image: np.ndarray) -> list[dict]:
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    red1 = cv2.inRange(hsv, np.array([0, 105, 105]), np.array([13, 255, 255]))
    red2 = cv2.inRange(hsv, np.array([168, 105, 105]), np.array([179, 255, 255]))
    orange = cv2.inRange(hsv, np.array([14, 120, 115]), np.array([32, 255, 255]))
    mask = cv2.bitwise_or(cv2.bitwise_or(red1, red2), orange)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8), iterations=2)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    rows = []
    h, w = image.shape[:2]
    for contour in contours:
        area = float(cv2.contourArea(contour))
        if area < max(30.0, w * h * 0.00035):
            continue
        x, y, bw, bh = cv2.boundingRect(contour)
        score = clamp(0.48 + area / max(1, w * h) * 10, 0.0, 0.92)
        rows.append({'x': x, 'y': y, 'w': bw, 'h': bh, 'label': '异常候选区域', 'score': score})
    return sorted(rows, key=lambda row: row['score'], reverse=True)[:8]


def infer(image_path: Path, roi: tuple[float, float, float, float] | None = None) -> dict:
    started = time.perf_counter()
    raw = image_path.read_bytes()
    image_hash = hashlib.sha256(raw).hexdigest()
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError('unsupported_or_corrupted_image')

    full_h, full_w = image.shape[:2]
    offset_x = offset_y = 0
    working = image
    if roi:
        rx, ry, rw, rh = roi
        x1 = int(clamp(rx, 0, 100) / 100 * full_w)
        y1 = int(clamp(ry, 0, 100) / 100 * full_h)
        x2 = int(clamp(rx + rw, 0, 100) / 100 * full_w)
        y2 = int(clamp(ry + rh, 0, 100) / 100 * full_h)
        if x2 - x1 >= 8 and y2 - y1 >= 8:
            working = image[y1:y2, x1:x2]
            offset_x, offset_y = x1, y1

    provider = 'gridvision_region_detector'
    model_stage = 'DEVELOPMENT'
    try:
        from train_region_detector import detect  # local module, shared inference implementation
        payload = pickle.loads(REGION_MODEL.read_bytes())
        predictions = detect(payload['model'], working, float(payload.get('scoreThreshold', 0.70)))
        model_hash = hashlib.sha256(REGION_MODEL.read_bytes()).hexdigest()
    except Exception:
        predictions = heuristic_fallback(working)
        provider = 'local_cv_fallback'
        model_hash = 'fallback-no-artifact'

    label_map = {'pollution-flashover': '疑似污闪区域', 'broken': '疑似破损区域'}
    boxes = []
    for index, row in enumerate(predictions):
        pct = bbox_percent(row['x'] + offset_x, row['y'] + offset_y, row['w'], row['h'], full_w, full_h)
        score = float(row['score'])
        boxes.append({
            'id': f'MODEL-{index + 1:03d}', **pct,
            'label': label_map.get(row.get('label'), row.get('label', '异常候选区域')),
            'source': '模型推理', 'rawConfidence': round(score, 4), 'confidence': round(score * 100, 1),
        })

    gray = cv2.cvtColor(working, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 80, 170)
    edge_density = float(np.count_nonzero(edges)) / float(max(1, edges.size))
    max_score = boxes[0]['rawConfidence'] if boxes else clamp(0.08 + edge_density * 0.9, 0.05, 0.42)
    prediction = '发现异常候选区域' if boxes else '未发现明确异常'
    suggested_level = '严重' if max_score >= 0.82 else '一般' if max_score >= 0.62 else '不建议定级'

    return {
        'provider': provider,
        'modelStage': model_stage,
        'isProductionModel': False,
        'model': MODEL_NAME,
        'modelVersion': MODEL_VERSION,
        'modelHash': model_hash,
        'prediction': prediction,
        'rawConfidence': round(float(max_score), 4),
        'confidence': round(float(max_score) * 100, 1),
        'suggestedLevel': suggested_level,
        'boxes': boxes,
        'evidence': {'edgeDensity': round(edge_density, 6), 'detectedRegions': len(boxes)},
        'input': {'sha256': image_hash, 'width': full_w, 'height': full_h, 'roi': roi},
        'latencyMs': round((time.perf_counter() - started) * 1000, 2),
        'limitations': [
            '当前版本用于绝缘子污闪与破损区域的开发验证，适用类别和场景范围受训练数据约束',
            '复杂背景、低照度、遮挡和跨设备数据需按场景切片独立验收',
            '模型输出仅作为复核候选，正式缺陷等级由具备权限的运检人员确认',
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('image')
    parser.add_argument('--roi', default='')
    args = parser.parse_args()
    roi = None
    if args.roi:
        parts = [float(x) for x in args.roi.split(',')]
        if len(parts) == 4:
            roi = tuple(parts)
    try:
        print(json.dumps({'ok': True, 'inference': infer(Path(args.image), roi)}, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
