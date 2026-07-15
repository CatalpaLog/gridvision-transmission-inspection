# 可选 MLOps 工程模板

本目录用于管理数据、训练、评测和模型制品的可复现工程流程，并提供DVC、Ultralytics与MLflow的适配配置。

1. 准备获得授权的 Ultralytics 数据集 YAML。
2. 安装 `inference_service/requirements-mlops.txt` 中需要的组件。
3. 修改 `params.yaml` 的数据路径。
4. 在项目根目录运行 `dvc repro -f mlops/dvc.yaml`，或直接调用训练/评测适配脚本。
5. 将真实评测结果同步回 AIOS 模型验收门禁，只有实际训练与独立评测结果可以进入模型准入结论。
