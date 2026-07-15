# 需求追溯矩阵

| 需求ID | 业务目标 | 产品能力 | 页面/接口 | 数据对象 | 验收证据 |
|---|---|---|---|---|---|
| RQ-001 | 防止对象错绑 | 任务作用域与素材绑定 | 巡检任务、素材工作区 | task/material/asset | Smoke Test素材上下文 |
| RQ-002 | 提高采集质量 | 航线与采集策略 | 航线规划 | route/waypoint | 禁飞与续航校验 |
| RQ-003 | 降低重复数据 | Hash与重复检查 | 素材与数据资产 | material.sha256 | 数据质量报告 |
| RQ-004 | 支持多采集模态 | 模态字段与素材上传 | AI复核工作台 | material.modality | 上传持久化检查 |
| RQ-005 | 防止显示模式换图 | 当前素材Canvas处理 | 图片复核画布 | materialId/viewMode | E2E夜间模式一致性 |
| RQ-006 | 保留模型证据 | 原始输出只读 | AI复核、推理API | inference | 输入Hash/版本/分数 |
| RQ-007 | 支持人工纠错 | 补框、移动、删除 | 复核画布 | annotation | 浏览器回归截图 |
| RQ-008 | 说明具体问题 | 结构化问题表单 | 复核画布 | issue | E2E字段检查 |
| RQ-009 | 阻止空泛风险 | 问题说明门禁 | 复核/人工决策API | issue | HTTP 400 |
| RQ-010 | 明确人工责任 | 角色定级与理由 | AI复核工作台 | decision | 审计事件 |
| RQ-011 | 防止错误报告 | 报告质量门禁 | 巡检报告 | report | 发布门禁Smoke |
| RQ-012 | 保留报告历史 | 不可覆盖版本 | 巡检报告 | reportVersion | 版本状态机 |
| RQ-013 | 形成整改闭环 | 工单与复验 | 整改工单 | workOrder | 派发/关闭接口 |
| RQ-014 | 管理数据资产 | 冻结数据版本 | 模型与数据验收 | datasetVersion | 数据版本Hash |
| RQ-015 | 防止标签污染 | 标注与审核分离 | 标注审核 | annotationJob | 状态推进 |
| RQ-016 | 支持真实训练证据 | 训练任务与曲线 | 训练任务 | trainingJob | YOLO Run与曲线 |
| RQ-017 | 支持实验决策 | Run A/B对比 | 实验追踪 | experimentRun | 对比提示 |
| RQ-018 | 统一模型制品 | 模型注册 | 模型验收 | modelVersion | 模型Hash |
| RQ-019 | 防止不合格模型上线 | 模型准入门禁 | 模型验收API | acceptance | HTTP 409 |
| RQ-020 | 沉淀失败样本 | Bad Case中心 | 模型验收 | badCase | 11张Bad Case图片 |
| RQ-021 | 支持数据回流 | 回流标注任务 | Bad Case/标注审核 | badCase/annotationJob | 回流状态 |
| RQ-022 | 保护第三方凭据 | 服务端连接器 | 部署集成 | connector | 浏览器无密钥 |
| RQ-023 | 支持故障处理 | 异常降级 | 异常降级中心 | fallbackPlan | 降级状态 |
| RQ-024 | 防止旧进程干扰 | 启动端口检查 | demo脚本 | runtime | 端口冲突提示 |
| RQ-025 | 保留用户素材 | 非破坏性启动 | 素材库/启动脚本 | SQLite/uploads | seed不删除上传 |
| RQ-026 | 保证中文可读 | UTF-8解码与回退 | 推理输出 | processOutput | E2E replacementChar=0 |
| RQ-027 | 支持审计复盘 | 全链路事件 | 权限与安全审计 | auditEvent | 操作者/前后状态 |
| RQ-028 | 支持业务测量 | 指标与价值模型 | 运营驾驶舱 | metricDefinition | 指标口径文档 |
