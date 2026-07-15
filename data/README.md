# 数据资产目录

## 数据结构

- `insulator-defect-detection-preview-v1/`：17张强框标注验证图像、65个对象、COCO/YOLO双格式和固定切分。
- `power-inspection-evidence-v2/`：97张独立图像、36张场景派生图，共133张可浏览样本。
- `source-evidence-raw/`：用于离线重建验证数据的原始证据素材。
- `external/`：通过授权确认脚本获取的外部完整数据。
- `scripts/`：数据构建、质量检查、下载和格式转换脚本。

## 常用命令

```bash
npm run data:rebuild
npm run data:validate
npm run data:build-evidence
npm run data:validate-evidence
```

## 质量原则

- 独立图片、派生图、强标注、弱标签和待复核样本分开统计。
- 图片使用SHA-256去重。
- 派生图保留父样本ID，不得跨训练、验证与测试切分。
- 弱标签不能与强标注检测指标混算。
- 数据来源与许可登记见 `THIRD_PARTY_NOTICES.md` 和 `catalog.json`。
