# 数据库与存储设计

## 1. 存储原则

- SQLite保存本地运行所需的结构化元数据。
- 图片、模型和评测制品保存在文件系统或对象存储。
- 数据库保存文件路径、Hash和业务关系，不将大图片默认写为BLOB。
- 生产部署可将SQLite替换为关系数据库，但领域对象和约束保持一致。

## 2. 当前SQLite表

### materials

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT PK | 素材ID |
| name | TEXT | 文件名/显示名 |
| image_url | TEXT | 后端静态路由 |
| source_type | TEXT | SYSTEM_ASSET/PUBLIC_DATASET/LOCAL_UPLOAD |
| source_name | TEXT | 内部批次或上传来源 |
| modality | TEXT | 可见光/红外热成像/紫外放电/低照度 |
| sha256 | TEXT UNIQUE | 文件Hash |
| width/height | INTEGER | 图像尺寸 |
| task_id | TEXT | 任务ID |
| waypoint_id | TEXT | 航点ID |
| dataset_sample_id | TEXT | 数据样本ID |
| split | TEXT | train/val/test/evidence |
| label_strength | TEXT | strong_box/weak_image/pending_review |
| risk_label | INTEGER | 0/1/NULL |
| qc_status | TEXT | 质检状态 |
| review_status | TEXT | 复核状态 |
| metadata_json | TEXT | 扩展元数据 |
| created_at/updated_at | TEXT | 时间 |

索引：sha256唯一索引、dataset_sample_id、source_type、modality、risk_label、review_status。

### material_events

| 字段 | 类型 | 说明 |
|---|---|---|
| id | INTEGER PK | 事件ID |
| material_id | TEXT | 关联素材 |
| event_type | TEXT | IMPORT/SELECT/INFER/REVIEW/RESET |
| operator | TEXT | 操作者 |
| payload_json | TEXT | 事件内容 |
| created_at | TEXT | 时间 |

## 3. 生产逻辑表建议

### inspection_tasks
id、line、tower_range、team、drone_id、priority、planned_at、sla_policy、status、created_by、created_at、updated_at。

### route_versions
id、task_id、version、waypoints_json、weather_snapshot_json、safety_checks_json、status、created_by、created_at。

### assets
id、line、tower、voltage、model、years、location、health、history_json、status。

### inferences
id、material_id、model_id、model_version、model_stage、prediction、confidence、boxes_json、latency_ms、input_sha256、created_at。

约束：模型原始字段只允许插入，不允许通过人工复核接口更新。

### issue_annotations
id、material_id、inference_id、box_json、source、model_label、model_score、issue_type、custom_name、location、reason、recommended_action、operator、annotation_complete、created_at、updated_at。

### human_decisions
id、task_id、issue_ids_json、level、reason、operator、role、approval_state、created_at。

### reports
id、task_id、version、issue_snapshot_json、inference_refs_json、decision_refs_json、gate_result_json、status、published_by、published_at、created_at。

唯一约束：(id, version)。发布后证据快照不可覆盖。

### work_orders
id、report_id、report_version、issue_id、level、sla_due_at、team、owner、status、action、before_evidence_json、after_evidence_json、reinspection_result、close_reason、created_at、updated_at。

### dataset_versions
id、name、version、manifest_path、annotation_spec_version、split_json、preprocess_json、augmentations_json、version_hash、status、reason、created_by、created_at。

唯一约束：(name, version)、version_hash。

### annotation_jobs
id、dataset_version_id、source、assignee、reviewer、total、annotated、reviewed、status、external_provider、external_task_id、created_at、updated_at。

### training_jobs
id、task_type、dataset_version_id、model_config、params_json、environment_json、status、current_epoch、epochs、curves_json、run_id、created_at、finished_at。

### experiment_runs
id、dataset_version_id、code_commit、params_json、metrics_json、artifacts_json、model_hash、tags_json、status、created_at。

### model_versions
id、name、version、task_type、run_id、dataset_version_id、model_hash、metrics_json、environment_json、stage、acceptance_json、created_at。

### bad_cases
id、material_id、sample_key、model_id、model_version、type、scene、defect_class、score、human_outcome、reason、status、annotation_job_id、created_at、updated_at。

### audit_events
id、actor、role、action、object_type、object_id、before_json、after_json、reason、risk_level、created_at。

## 4. 关键完整性约束

1. inference.material_id必须存在。
2. issue_annotations.inference_id可为空（人工补框），但material_id必须存在。
3. human_decisions只能引用annotation_complete=true的问题。
4. reports.status=PUBLISHED时gate_result.pass必须为true。
5. work_orders必须引用发布报告和正式问题。
6. dataset_versions.status=FROZEN后不允许更新manifest和split。
7. model_versions进入CANDIDATE/ACCEPTED前必须有run_id、dataset_version_id和model_hash。
8. Bad Case进入冻结版本前必须有审核记录。

## 5. 迁移与备份

- SQLite文件可随项目备份；上传文件目录与数据库必须成组迁移。
- 数据库记录相对路径，避免绑定单台电脑绝对路径。
- 生产环境使用定期备份、对象存储版本和数据库迁移工具。
- 删除数据按来源批次和Hash追踪全部衍生对象。
