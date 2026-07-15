# 输电巡检智能运营平台文档中心

本目录是产品、业务、AI 模型、数据治理、系统架构、安全控制、工程实施和运营管理的统一事实源。平台围绕“任务—素材—模型分析—人工复核—报告门禁—整改工单—复验归档—Bad Case 回流”主链路建设。

## 文档结构

| 目录 | 内容 |
|---|---|
| `00_PRODUCT` | 产品定位、信息架构、利益相关者与指标体系 |
| `01_PRD` | PRD、功能规格、用户故事、验收标准、异常场景与路线图 |
| `02_RESEARCH` | 领域研究、角色模型、用户旅程、研究计划与证据矩阵 |
| `03_ARCHITECTURE` | 产品架构、系统架构、AI 数据架构、领域对象与架构图 |
| `04_AI_MODEL` | 模型组合、实验设计、评测、准入门禁、成本与时延 |
| `05_DATA` | 数据卡、质量、标签、版本、授权和血缘治理 |
| `06_OPERATIONS` | 工作流状态机、报告工单和运行手册 |
| `07_SECURITY` | 身份认证、RBAC、审计、AI 风险与安全边界 |
| `08_ENGINEERING` | API、数据库、部署、Streamlit 配置与质量策略 |
| `09_BUSINESS` | 试点计划、价值衡量、商业模式和产品成熟度 |
| `10_QUALITY` | 端到端验证、发布检查和证据文件 |

## 核心架构图

- [系统架构](03_ARCHITECTURE/diagrams/system-architecture.svg)
- [身份、权限与审计安全架构](03_ARCHITECTURE/diagrams/security-architecture.svg)
- [GitHub 仓库安全配置](07_SECURITY/GITHUB_REPOSITORY_SECURITY.md)
- [安全与权限验证](10_QUALITY/SECURITY_VERIFICATION.md)
- [业务闭环](03_ARCHITECTURE/diagrams/business-workflow.svg)
- [AI 生命周期](03_ARCHITECTURE/diagrams/ai-lifecycle.svg)
- [数据血缘](03_ARCHITECTURE/diagrams/data-lineage.svg)
- [决策分层](03_ARCHITECTURE/diagrams/decision-layers.svg)

## 核心事实

- 97 张独立原始图像、36 张派生场景图像，共 133 张可浏览数据样本；
- 17 张强框标注图像、65 个目标对象；47 张弱标签图像；33 张待业务复核图像；
- 训练与评测包含图像风险分类、区域候选检测和 YOLO 目标检测 Run；
- 模型原始输出、规则风险和人工结论三层分离；
- 模型未通过准入门禁时不能进入候选、受控部署或报告自动放行；
- 所有关键写操作执行认证、CSRF、角色权限、对象范围、状态门禁和链式审计。

## 版权与知识产权

原创产品设计、业务流程、文档、界面与自研代码的版权声明见项目根目录 [`COPYRIGHT.md`](../COPYRIGHT.md)。第三方开源软件和数据资产继续遵循各自许可及归因要求。
