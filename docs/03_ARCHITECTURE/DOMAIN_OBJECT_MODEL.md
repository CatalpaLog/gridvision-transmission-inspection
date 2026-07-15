# 领域对象模型

## 1. 作业域

### InspectionTask
id、line、towerRange、team、drone、priority、plannedAt、sla、status、createdBy。

### RouteVersion
id、taskId、version、waypoints、noFlyChecks、weatherSnapshot、batteryEstimate、status。

### Material
id、taskId、waypointId、assetId、name、modality、imageUrl、sha256、width、height、capturedAt、sourceType、qcStatus、reviewStatus。

### Asset
id、line、tower、voltage、model、years、location、health、history、terrain、weatherZone。

## 2. 决策域

### Inference
id、materialId、modelId、modelVersion、modelStage、prediction、confidence、boxes、latencyMs、inputHash、createdAt。

### IssueAnnotation
id、materialId、inferenceId、box、source、modelLabel、modelScore、issueType、customName、location、reason、recommendedAction、operator、status。

### HumanDecision
id、issueIds、level、reason、operator、role、createdAt、approvalState。

### RuleRisk
id、assetId、ruleVersion、score、level、reasons、createdAt。

## 3. 交付域

### Report
id、taskId、version、issueIds、inferenceRefs、decisionRefs、gateResult、status、publishedBy、publishedAt。

### WorkOrder
id、reportId、issueId、level、slaDueAt、team、owner、status、action、beforeEvidence、afterEvidence、reinspectionResult、closedAt。

### AuditEvent
id、actor、role、action、objectType、objectId、before、after、reason、riskLevel、createdAt。

## 4. AI工程域

### DatasetVersion
id、name、version、manifest、annotationSpecVersion、split、preprocess、augmentations、versionHash、status。

### AnnotationJob
id、datasetVersion、source、assignee、reviewer、total、annotated、reviewed、status。

### TrainingJob
id、task、datasetVersion、modelConfig、params、environment、status、curves、runId。

### ExperimentRun
id、datasetVersion、codeCommit、params、metrics、artifacts、modelHash、tags、status。

### ModelVersion
id、name、version、task、runId、datasetVersion、modelHash、metrics、environment、stage、acceptance。

### BadCase
id、sampleKey、materialId、modelVersion、type、scene、defectClass、score、humanOutcome、reason、status、reflowJobId。

## 5. 不变量

1. Material必须属于一个任务作用域。
2. Inference的模型原始字段不可被人工更新。
3. HumanDecision必须引用完整IssueAnnotation。
4. PUBLISHED Report必须有通过的门禁结果。
5. WorkOrder必须引用正式问题和报告版本。
6. FROZEN DatasetVersion不可原位修改。
7. ModelVersion没有Run、数据版本和Hash时不能准入。
8. BadCase未审核时不能直接进入冻结训练版本。
