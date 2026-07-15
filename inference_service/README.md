# 视觉模型服务

本目录提供三类可复现能力：

1. `infer.py`：区域候选模型推理；当模型制品不可用时切换到受控启发式回退。
2. `train_risk_baseline.py`：图像级风险分类基线训练与跨来源验证。
3. `train_region_detector.py`、`train_yolo.py`：目标检测基线训练。

## 推理

```bash
python inference_service/infer.py frontend/public/system-images/insulator_damage.jpg
```

输出包含输入哈希、模型标识、原始分数、候选框、耗时和回退状态。模型输出与人工结论由业务服务分层保存。

## 训练

```bash
python inference_service/train_risk_baseline.py
python inference_service/train_region_detector.py
python inference_service/train_yolo.py --data data/insulator-defect-detection-preview-v1/dataset.yaml --model yolo11n.yaml --epochs 2 --imgsz 320 --batch 4
```

训练制品统一写入 `mlops/artifacts/`，并由生命周期服务关联数据版本、Run、模型哈希和验收结论。
