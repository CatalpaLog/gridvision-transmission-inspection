# 业务标签规范

## 模型标签
assetClass、defectClass、bbox、modelScore、modelVersion、inputHash。

## 人工问题标签
issueType、customIssueName、issuePart、riskReason、recommendation、humanGrade、reviewer、reviewedAt。

## 业务执行标签
isCritical、requiresDualReview、slaHours、workOrderType、responsibleTeam、reinspectionRequired、reportGate。

## 规则

- 自定义问题名称不能替代问题部位和风险原因。
- 人工等级独立保存，不写回模型分数。
- 弱标签在完成审核前不能直接进入强监督训练集。
- 标准类型变更需要标签规范新版本。
