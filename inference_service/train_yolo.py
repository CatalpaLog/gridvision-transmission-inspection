#!/usr/bin/env python3
"""Optional real Ultralytics training adapter.

This script is intentionally not installed or started by default. It executes a real
Ultralytics training run only when the user provides an authorized dataset YAML.
"""
from __future__ import annotations

import argparse
import json
import os
import tempfile
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, help="Ultralytics dataset YAML")
    parser.add_argument("--model", default="yolo11n.pt")
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--name", default="power-inspection")
    parser.add_argument("--project", default="artifacts/ultralytics")
    parser.add_argument("--device", default=None)
    parser.add_argument("--seed", type=int, default=20260714)
    return parser.parse_args()



def normalized_dataset_yaml(data_path: Path) -> tuple[Path, Path | None]:
    """Return a runtime YAML whose dataset root is absolute.

    Ultralytics resolves a relative ``path`` against its global datasets directory.
    This product stores project-relative paths, so adapters normalize them at runtime
    without writing machine-specific absolute paths into the repository.
    """
    try:
        import yaml
    except ImportError as exc:
        raise SystemExit("PyYAML is required by the Ultralytics adapter") from exc
    payload = yaml.safe_load(data_path.read_text(encoding="utf-8")) or {}
    root = payload.get("path", ".")
    root_path = Path(root)
    if not root_path.is_absolute():
        project_root = Path(__file__).resolve().parents[1]
        candidates = [project_root / root_path, data_path.parent / root_path, Path.cwd() / root_path]
        resolved = next((item.resolve() for item in candidates if item.exists()), None)
        if resolved is None:
            raise SystemExit(f"dataset root not found for path: {root}")
        payload["path"] = str(resolved)
    handle = tempfile.NamedTemporaryFile("w", suffix=".yaml", encoding="utf-8", delete=False)
    with handle:
        yaml.safe_dump(payload, handle, allow_unicode=True, sort_keys=False)
    return Path(handle.name), Path(handle.name)

def main() -> None:
    args = parse_args()
    data_path = Path(args.data).expanduser().resolve()
    if not data_path.exists():
        raise SystemExit(f"dataset yaml not found: {data_path}")

    runtime_data, temporary_data = normalized_dataset_yaml(data_path)

    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise SystemExit("ultralytics is not installed; use requirements-mlops.txt") from exc

    mlflow = None
    if os.getenv("MLFLOW_TRACKING_URI"):
        try:
            import mlflow as mlflow_module
            mlflow = mlflow_module
            mlflow.set_tracking_uri(os.environ["MLFLOW_TRACKING_URI"])
            mlflow.set_experiment(os.getenv("MLFLOW_EXPERIMENT_NAME", "transmission-inspection-platform"))
        except ImportError:
            mlflow = None

    params = {
        "data": str(data_path), "model": args.model, "epochs": args.epochs,
        "imgsz": args.imgsz, "batch": args.batch, "device": args.device,
        "seed": args.seed,
    }

    run_context = mlflow.start_run(run_name=args.name) if mlflow else None
    try:
        if mlflow:
            mlflow.log_params({k: str(v) for k, v in params.items()})
        model = YOLO(args.model)
        result = model.train(
            data=str(runtime_data), epochs=args.epochs, imgsz=args.imgsz,
            batch=args.batch, project=args.project, name=args.name,
            device=args.device, seed=args.seed,
        )
        save_dir = Path(getattr(result, "save_dir", Path(args.project) / args.name))
        metrics = dict(getattr(result, "results_dict", {}) or {})
        normalized = {str(k): float(v) for k, v in metrics.items() if isinstance(v, (int, float))}
        if mlflow:
            mlflow.log_metrics(normalized)
            best = save_dir / "weights" / "best.pt"
            if best.exists():
                mlflow.log_artifact(str(best), artifact_path="model")
        print(json.dumps({"ok": True, "saveDir": str(save_dir), "metrics": normalized}, ensure_ascii=False))
    finally:
        if run_context:
            mlflow.end_run()
        if temporary_data:
            temporary_data.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
