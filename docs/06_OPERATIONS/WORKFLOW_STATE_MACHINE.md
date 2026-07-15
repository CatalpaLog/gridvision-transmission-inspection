# 工作流状态机

## 任务
任务创建 → 航线规划 → 素材接入 → AI复核 → 报告门禁 → 工单派发 → 现场整改 → 复验归档。

## 标注任务
QUEUED → ANNOTATING → REVIEW → COMPLETED；审核失败返回ANNOTATING。

## 模型
DRAFT → CANDIDATE → ACCEPTED → DEPLOYED → ARCHIVED。任一准入检查失败保持原状态。

## 报告
DRAFT → BLOCKED/READY → PUBLISHED → SUPERSEDED。已发布版本不可覆盖。

## 工单
CREATED → DISPATCHED → ARRIVED → RECTIFIED → REINSPECTION → CLOSED；超时进入ESCALATED。
