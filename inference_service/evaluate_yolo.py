#!/usr/bin/env python3
"""Optional real Ultralytics validation adapter."""
from __future__ import annotations

import argparse
import json
import tempfile
from pathlib import Path



def normalized_dataset_yaml(data_path: Path) -> tuple[Path, Path | None]:
    try:
        import yaml
    except ImportError as exc:
        raise SystemExit("PyYAML is required by the Ultralytics adapter") from exc
    payload = yaml.safe_load(data_path.read_text(encoding="utf-8")) or {}
    root = Path(payload.get("path", "."))
    if not root.is_absolute():
        project_root = Path(__file__).resolve().parents[1]
        candidates = [project_root / root, data_path.parent / root, Path.cwd() / root]
        resolved = next((item.resolve() for item in candidates if item.exists()), None)
        if resolved is None:
            raise SystemExit(f"dataset root not found for path: {root}")
        payload["path"] = str(resolved)
    handle = tempfile.NamedTemporaryFile("w", suffix=".yaml", encoding="utf-8", delete=False)
    with handle:
        yaml.safe_dump(payload, handle, allow_unicode=True, sort_keys=False)
    return Path(handle.name), Path(handle.name)

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--data", required=True)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--split", default="test")
    parser.add_argument("--out", default="artifacts/metrics.json")
    args = parser.parse_args()

    data_path = Path(args.data).expanduser().resolve()
    if not data_path.exists():
        raise SystemExit(f"dataset yaml not found: {data_path}")
    runtime_data, temporary_data = normalized_dataset_yaml(data_path)

    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise SystemExit("ultralytics is not installed; use requirements-mlops.txt") from exc

    try:
        metrics = YOLO(args.model).val(data=str(runtime_data), imgsz=args.imgsz, split=args.split)
    finally:
        if temporary_data:
            temporary_data.unlink(missing_ok=True)
    box = getattr(metrics, "box", None)
    result = {
        "model": args.model,
        "data": args.data,
        "split": args.split,
        "precision": float(getattr(box, "mp", 0.0) or 0.0),
        "recall": float(getattr(box, "mr", 0.0) or 0.0),
        "map50": float(getattr(box, "map50", 0.0) or 0.0),
        "map50_95": float(getattr(box, "map", 0.0) or 0.0),
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "metrics": result, "output": str(out)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
