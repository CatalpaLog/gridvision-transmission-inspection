#!/usr/bin/env python3
"""Generate a deterministic image regression suite for the controlled CV fallback."""
from __future__ import annotations

import json
import random
import statistics
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

from infer import infer

RANDOM_SEED = 20260714


def make_case(path: Path, positive: bool, strength: int, decoy: bool, seed: int) -> None:
    rng = random.Random(seed)
    w, h = 640, 360
    img = Image.new("RGB", (w, h), (180, 215, 238))
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 230, w, h), fill=(103, 142, 94))
    draw.line((80, 210, 560, 150), fill=(30, 38, 48), width=5)
    draw.line((80, 235, 560, 175), fill=(30, 38, 48), width=5)
    cx, cy = 390, 170
    for i in range(9):
        x = cx + i * 14
        draw.ellipse((x, cy - 9, x + 20, cy + 9), fill=(210, 214, 220), outline=(70, 78, 88), width=2)
    if positive:
        radius = max(4, strength // 7)
        color = (220 + min(35, strength // 5), 45 + max(0, 80 - strength), 20)
        x = cx + rng.randint(30, 95)
        y = cy + rng.randint(-5, 5)
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)
        draw.line((x - radius, y, x + radius + 4, y + rng.randint(-5, 5)), fill=(110, 20, 15), width=2)
    if decoy:
        # Small orange safety marker: should usually be filtered by minimum-area handling.
        draw.rectangle((25, 310, 30, 316), fill=(244, 115, 20))
    img.save(path, quality=92)


def metrics(rows: list[dict], threshold: float) -> dict:
    tp = fp = tn = fn = 0
    for row in rows:
        pred = row["score"] >= threshold
        actual = row["actual"]
        if pred and actual: tp += 1
        elif pred and not actual: fp += 1
        elif not pred and not actual: tn += 1
        else: fn += 1
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"threshold": threshold, "tp": tp, "fp": fp, "tn": tn, "fn": fn, "precision": round(precision, 4), "recall": round(recall, 4), "f1": round(f1, 4)}


def main() -> None:
    rows: list[dict] = []
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for i in range(36):
            positive = i < 18
            strength = 25 + (i * 11) % 120
            decoy = i % 4 == 0
            path = root / f"case_{i:02d}.jpg"
            make_case(path, positive, strength, decoy, RANDOM_SEED + i)
            result = infer(path)
            rows.append({"id": path.stem, "actual": positive, "score": result["rawConfidence"], "latencyMs": result["latencyMs"]})

    curves = [metrics(rows, t) for t in (0.45, 0.55, 0.65, 0.75, 0.85)]
    recommended = max(curves, key=lambda r: (r["f1"], r["recall"]))
    output = {
        "benchmarkType": "deterministic_image_regression",
        "dataset": {"size": len(rows), "positive": sum(r["actual"] for r in rows), "negative": sum(not r["actual"] for r in rows), "seed": RANDOM_SEED},
        "model": "CV-Heuristic Fallback 1.0.0",
        "curves": curves,
        "recommendedThreshold": recommended["threshold"],
        "recommendedMetrics": recommended,
        "latencyMs": {
            "mean": round(statistics.mean(r["latencyMs"] for r in rows), 2),
            "p95": round(sorted(r["latencyMs"] for r in rows)[int(len(rows) * 0.95) - 1], 2),
            "max": round(max(r["latencyMs"] for r in rows), 2),
        },
        "evaluationScope": "确定性回归样本用于验证推理接口、阈值计算与时延回归，不纳入业务模型效果结论。",
    }
    out_path = Path(__file__).resolve().parents[1] / "backend" / "data" / "evaluation.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
