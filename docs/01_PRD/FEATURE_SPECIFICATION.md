# 核心功能规格

## 1. 巡检任务

### 输入
线路、杆塔范围、计划时间、班组、机型、优先级、任务目标和SLA。

### 核心交互
- 创建草稿并校验必填项。
- 按优先级、状态、线路和班组筛选。
- 查看任务时间线、关联航线、素材、报告和工单。
- 回退、作废和归档必须填写原因。

### 业务规则
- 任务ID是对象隔离主键。
- 已归档任务不可新增业务结论。
- 已发布报告的任务回退需主管审批。

## 2. 航线规划

### 输入
杆塔坐标、地形、禁飞区、天气、无人机、续航和相机配置。

### 输出
航点序列、飞行高度、安全距离、拍摄角度、采集模态和补飞建议。

### 异常
禁飞冲突、续航不足、天气不适航和资产缺失时禁止提交，并给出调整建议。

## 3. 素材与数据资产

### 素材类型
可见光、红外热成像、紫外放电和低照度。

### 元数据
materialId、taskId、waypointId、assetId、modality、filename、imageUrl、sha256、width、height、capturedAt、sourceType、split、labelStrength、qcStatus、reviewStatus。

### 质检
- 文件完整性和MIME。
- Hash重复。
- 尺寸、模糊、曝光和方向。
- 任务/航点/资产绑定完整性。

### 持久化
SQLite保存元数据，文件系统保存图片。上传后立即生成素材ID和Hash；普通启动不清除。

## 4. AI复核工作台

### 页面结构
1. 当前素材和上传入口。
2. 素材工作区。
3. 图片复核画布。
4. 模型原始输出。
5. 规则与资产风险。
6. 人工最终结论。
7. 正式定级和决策时间线。

### 推理输入
materialId、datasetSampleId、ROI、operator。

### 推理输出
prediction、confidence、suggestedLevel、boxes、model、modelVersion、modelStage、latencyMs、input.sha256、limitations。

### 图像模式
- 原始图像：原像素。
- 红外伪彩：对当前图像进行色阶转换，不产生温度值。
- 细节增强：对比度和边缘增强。
- 低照度增强：Gamma和暗部提升。
- 夜间模拟：曝光下降、蓝黑色调、暗角和传感器噪声，可调强度。

### 人工标注
- 点击模型框进入说明。
- 开启人工补框后在实际图像区域拖拽。
- 框坐标按图像真实显示区域计算，排除黑色留白。
- 可移动、删除、清空和ROI复算。

### 问题字段
- 问题类型：必填。
- 自定义问题名称：选择自定义时必填。
- 问题部位：必填。
- 异常现象与风险原因：必填，最多300字。
- 建议处置：可选，报告发布前按规则检查。

### 门禁
所有有效框完成说明后才允许正式定级；服务端对annotations重复校验。

## 5. 报告门禁

### 检查项
任务、资产、素材、模型血缘、人工复核、问题字段、等级权限、建议处置、报告版本和审计事件。

### 状态
DRAFT、PENDING_REVIEW、PUBLISHED、WITHDRAWN、ARCHIVED。

### 行为
- 检查失败返回逐项原因。
- 发布生成新版本并锁定引用证据。
- 撤回不删除历史版本。

## 6. 整改工单

### 字段
workOrderId、issueId、reportId/version、level、slaDueAt、team、owner、status、arrivalAt、action、beforeEvidence、afterEvidence、reinspectionResult、closeReason。

### 状态
DISPATCHED → ACCEPTED → ON_SITE → PROCESSING → REINSPECTION → CLOSED；复验失败回到PROCESSING。

## 7. 数据版本

### 快照内容
图片清单、标签、标注规范、切分、预处理、增强、来源批次、Hash、创建人、原因和状态。

### 规则
冻结后不可修改；任何新增样本、标签修正或切分变化生成新版本。

## 8. 标注审核

状态：QUEUED → ANNOTATING → REVIEW → COMPLETED。标注和审核人员分离；Bad Case回流记录来源模型、失败类型和回流原因。

## 9. 训练与实验

### 训练任务
记录任务类型、数据版本、模型配置、Epoch、Batch、输入尺寸、随机种子、队列、环境和状态。

### 训练监控
展示Precision、Recall、F1/mAP、Loss、当前Epoch、模型Hash和Run ID。训练完成不等于模型准入。

### Run对比
对比数据版本、代码、参数、模型Hash、指标和标签；口径不一致时给出不可直接比较提示。

## 10. 模型注册与准入

模型记录task、stage、runId、datasetVersion、modelHash、metrics、environment和acceptance。准入检查失败时返回409，并显示失败项、实际值和阈值。

## 11. Bad Case

类型：FN、FP、LABEL_ISSUE。记录样本、场景、类别、等级、模型分数、版本、失败原因和状态。可进入复核或生成标注任务。

## 12. 连接器与环境

页面以业务能力展示标注、训练、实验、评测和版本连接器。浏览器不接收第三方密钥；连接器由服务端执行健康检测和ID映射。
