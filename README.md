[![Open in Streamlit](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://gridvision-transmission-inspection.streamlit.app)
# 输电巡检智能运营平台

> 面向输电线路无人机巡检作业的 AI 运营与交付平台，统一承载任务规划、素材治理、视觉推理、人工复核、模型验收、报告发布、整改工单和 Bad Case 回流。

平台以服务端业务状态机作为可信控制面，将 **模型原始输出、规则与资产风险、人工最终结论** 分层保存。所有关键动作均经过身份认证、角色授权、对象范围校验、状态门禁和审计记录。
## 在线体验

[进入 GridVision 输电巡检智能运营平台](https://gridvision-transmission-inspection.streamlit.app)

| 角色 | 用户名 | 密码 |
|---|---|---|
| 一线巡检员 | `inspector` | `123456` |
| 班组长 | `teamlead` | `123456` |
| 运维主管 | `manager` | `123456` |
| AI 管理员 | `aiadmin` | `123456` |
| 安全审计员 | `auditor` | `123456` |

在线环境使用公开示例数据，不包含真实业务信息。

## 目录

- [系统定位](#系统定位)
- [业务闭环](#业务闭环)
- [产品角色与权限](#产品角色与权限)
- [核心功能](#核心功能)
- [运行界面](#运行界面)
- [系统架构](#系统架构)
- [安全架构](#安全架构)
- [AI 与数据生命周期](#ai-与数据生命周期)
- [数据与模型](#数据与模型)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [本地运行](#本地运行)
- [Streamlit 入口](#streamlit-入口)
- [安全配置](#安全配置)
- [验证与质量检查](#验证与质量检查)
- [工程文档](#工程文档)
- [版权与许可](#版权与许可)

## 系统定位

输电巡检智能运营平台围绕“巡检数据如何形成可信业务结论”组织产品能力。视觉模型负责发现候选，业务规则负责识别资产风险与流程约束，专业人员负责确认问题、定级和处置。平台保留每一层决策的原始证据，避免模型结果被人工结论覆盖，也避免未通过验收的模型进入正式业务链路。

核心业务对象包括：

| 领域 | 核心对象 | 管理目标 |
|---|---|---|
| 巡检作业 | 任务、线路、航点、天气、禁飞约束 | 形成可执行、可追踪的作业计划 |
| 素材治理 | 可见光、红外、紫外、低照度图像及元数据 | 完成来源、Hash、质量和版本管理 |
| AI 分析 | 数据集、标注任务、训练 Run、模型版本、推理记录 | 保持数据、代码、模型和结果之间的血缘 |
| 专业复核 | 候选框、人工补框、问题部位、原因、等级和处置 | 形成独立、可解释的人工业务结论 |
| 交付运营 | 报告、整改工单、复验记录、Bad Case | 建立从发现到关闭的完整责任链 |
| 治理审计 | 角色、权限、规则、异常、审计事件 | 控制高风险动作并提供追责证据 |

## 业务闭环

![业务闭环](docs/03_ARCHITECTURE/diagrams/business-workflow.svg)

主链路由八个连续阶段组成：

1. 创建巡检任务并校验线路、航点、天气和禁飞约束；
2. 上传巡检素材，记录来源、文件 Hash、质量状态与设备上下文；
3. 调用视觉执行器生成候选框、类别分数、耗时与模型版本；
4. 专业人员复核候选，补充漏检、删除误检并形成结构化问题；
5. 服务端根据风险等级、证据完整性和角色权限执行状态门禁；
6. 通过门禁的问题进入正式报告，未闭环的高风险问题阻止报告发布；
7. 报告问题生成整改工单，完成派发、处理、证据上传、复验和关闭；
8. 误检、漏检和困难样本进入 Bad Case 池，并关联后续数据版本和模型复测。

## 产品角色与权限

平台提供五类内置角色。权限由服务端统一判断，前端导航仅反映当前用户可访问范围。

| 角色 | 数据范围 | 主要权限 | 明确限制 |
|---|---|---|---|
| 一线巡检员 | 所属班组任务与素材 | 查看任务、推进现场状态、上传素材、处理本人相关工单 | 不能执行模型治理、正式复核和报告发布 |
| 班组长 | 所属班组全量业务对象 | 创建任务、编辑航线、普通问题复核、准备报告、创建与处理工单 | 不能确认严重/危急问题，不能晋级模型 |
| 运维主管 | 区域全量业务对象 | 高风险复核、报告发布、高风险工单派发与关闭、规则审批、全域业务审计 | 不能修改模型训练事实或代替 AI 管理员完成模型晋级 |
| AI 管理员 | AI 工程与模型治理域 | 数据集、标注、Bad Case、模型验收、模型晋级、连接器和边缘节点管理 | 不能代替业务人员完成正式问题定级和报告签发 |
| 安全审计员 | 全域只读审计视图 | 查看审计、权限配置和已发布报告，导出审计证据 | 不具备任何业务写权限 |

高风险职责采用分离控制：模型验收与晋级由 AI 管理员负责；严重、危急问题确认和正式报告发布由运维主管负责；审计员只读。

## 核心功能

### 巡检任务与航线

- 任务创建、负责人和班组范围管理；
- 航点、线路、天气和禁飞约束校验；
- 待执行、执行中、待复核、已完成等状态流转；
- 异常中断、补拍和重新执行记录。

### 素材工作区

- 可见光、红外、紫外和低照度素材管理；
- 文件 Hash、来源、设备、时间和场景元数据；
- 图像格式、大小和真实文件签名校验；
- 原图、红外伪彩、细节增强和低照度辅助视图；
- 数据版本、父子派生关系和数据使用边界。

### 智能复核

- 服务端调用 Python 视觉执行器；
- 保存输入 Hash、模型版本、原始分数、候选框与推理耗时；
- 人工补框、删除误检、修改部位和问题类型；
- 问题原因、风险等级、处置要求和证据说明；
- AI 原始结果与人工结论分层留存。

### AI 工程中心

- 数据版本与标签结构管理；
- 标注任务、训练 Run、评测结果和模型制品；
- 图像风险分类、区域候选检测和 YOLO 目标检测流程；
- 指标阈值、场景切片和模型准入状态机；
- Bad Case 聚合、回流、复测与版本关联。

### 报告与工单

- 证据完整性、风险等级和模型状态门禁；
- 报告草稿、发布版本和责任人；
- 工单创建、派发、处理、整改证据、复验和关闭；
- 高风险问题未关闭时阻止正式发布；
- 报告、工单、问题和模型版本相互追溯。

### 规则、异常与审计

- 规则启停、审批和版本管理；
- 模型不可用、数据质量不足和外部连接器异常的降级路径；
- 关键动作记录身份、角色、对象、原因、前后状态和结果；
- 审计日志采用链式完整性校验，并按角色实施字段脱敏。

## 运行界面

### AI 工程与数据证据

<img src="docs/10_QUALITY/evidence/01-ai-engine-data-evidence.png" alt="AI工程与数据证据" width="100%" />

### 智能复核工作台

<img src="docs/10_QUALITY/evidence/02-review-night-current-material.png" alt="智能复核工作台" width="100%" />

### 模型门禁与 Bad Case

<img src="docs/10_QUALITY/evidence/05-model-gate-bad-cases.png" alt="模型门禁与Bad Case" width="100%" />

## 系统架构

![系统架构](docs/03_ARCHITECTURE/diagrams/system-architecture.svg)

系统分为四个主要层级：

| 层级 | 组成 | 职责 |
|---|---|---|
| 访问与交互层 | Vue 3 工作台、Streamlit 入口、工程连接器 | 角色化导航、图像交互、业务表单和状态展示 |
| 安全控制与业务服务层 | Node.js API、身份会话、RBAC、审计和状态机 | 认证、授权、输入校验、业务门禁和一致性写入 |
| AI 执行与模型治理层 | Python、OpenCV、scikit-learn、Ultralytics | 推理、训练、评测、模型准入和 Bad Case 回流 |
| 数据与制品层 | SQLite、文件目录、模型制品、版本清单和审计日志 | 保存业务事实、图像证据、模型文件与全链路血缘 |

浏览器不直接访问模型制品、数据库或外部平台密钥。关键状态只能通过业务 API 改写，服务端在每次写操作前依次完成认证、CSRF 校验、权限判断、对象范围判断和状态门禁。

## 安全架构

![安全架构](docs/03_ARCHITECTURE/diagrams/security-architecture.svg)

平台内置以下安全控制：

| 控制域 | 实现 |
|---|---|
| 密码存储 | PBKDF2-SHA256、随机盐、210000 次迭代，不保存明文密码 |
| 登录防护 | 登录限流、连续失败计数、临时账户锁定 |
| 会话安全 | 服务端随机会话、30 分钟默认有效期、HttpOnly、SameSite=Strict Cookie |
| CSRF 防护 | 写请求必须携带与服务端会话匹配的 `X-CSRF-Token` |
| CORS | 仅允许 `.env` 中声明的可信来源，并启用凭据模式 |
| 服务端授权 | 每个 API 请求执行角色权限与对象范围校验，忽略客户端传入的身份字段 |
| 文件安全 | 路径白名单、文件名净化、大小限制、MIME 与 JPEG/PNG/WEBP 魔数校验 |
| 响应安全 | `nosniff`、禁止 iframe、严格 Referrer Policy、Permissions Policy 和 no-store |
| 高风险操作 | 严重/危急复核、报告发布、模型晋级和高风险工单采用职责分离 |
| 审计完整性 | 审计事件包含前序 Hash 和 HMAC 链值，用于发现记录被改写或插入 |
| 密钥治理 | 审计密钥、外部服务 Token、数据库和上传内容排除在 Git 之外；固定体验账号仅用于公开样例环境 |

详细权限矩阵与安全边界见 [`docs/07_SECURITY/SECURITY_AND_AUDIT.md`](docs/07_SECURITY/SECURITY_AND_AUDIT.md)。安全问题报告流程见 [`SECURITY.md`](SECURITY.md)。

## AI 与数据生命周期

![AI 生命周期](docs/03_ARCHITECTURE/diagrams/ai-lifecycle.svg)

![数据血缘](docs/03_ARCHITECTURE/diagrams/data-lineage.svg)

平台的 AI 生命周期遵循以下不可逆事实链：

```text
原始素材 → 数据版本 → 标注版本 → 训练 Run → 模型制品与 Hash
         → 评测与场景切片 → 模型准入 → 推理记录 → 人工复核
         → 报告与工单 → Bad Case → 新数据版本与复测
```

模型准入由服务端状态机控制。评测指标、关键风险切片、数据版本或制品 Hash 不完整时，模型保持草稿或归档状态，不能进入正式业务放行链路。

## 数据与模型

项目内置可追溯的公开样本、标注和实际训练制品：

| 项目 | 数量或状态 |
|---|---|
| 独立原始图像 | 97 张 |
| 场景派生图像 | 36 张 |
| 可浏览数据样本 | 133 张 |
| 强框标注图像 | 17 张 |
| 目标对象 | 65 个 |
| 弱标签图像 | 47 张 |
| 待业务复核图像 | 33 张 |
| 图像风险分类基线 | Precision 91.67%、Recall 70.97%、F1 80.00% |
| 区域候选检测与 YOLO Run | 保存实际训练、评测和制品记录；未满足准入条件时保持 DRAFT/ARCHIVED |

数据来源、授权边界、派生关系和数据质量记录见：

- [`docs/05_DATA/DATA_CARD.md`](docs/05_DATA/DATA_CARD.md)
- [`docs/05_DATA/DATA_PROVENANCE_REGISTER.md`](docs/05_DATA/DATA_PROVENANCE_REGISTER.md)
- [`data/THIRD_PARTY_NOTICES.md`](data/THIRD_PARTY_NOTICES.md)

## 技术栈

| 范围 | 技术 |
|---|---|
| 前端 | Vue 3、Pinia、Vue Router、Vite、Canvas |
| 业务服务 | Node.js 原生 HTTP 服务、服务端状态机、RBAC、CSRF、审计链 |
| AI 与图像 | Python、OpenCV、NumPy、Pillow、scikit-learn、Ultralytics |
| 数据 | SQLite、JSON Manifest、文件与模型制品目录 |
| 独立入口 | Streamlit |
| 工程治理 | ESLint、Smoke Test、GitHub Actions、CodeQL、Dependabot、DVC 配置 |

## 项目结构

```text
.
├─ frontend/                    Vue 3 运营工作台
│  └─ src/
│     ├─ components/           登录、导航与通用组件
│     ├─ stores/               身份、任务与业务状态
│     ├─ services/             API、CSRF 与会话调用
│     └─ views/                19 个业务与治理页面
├─ backend/                    Node.js 业务 API
│  ├─ server.js                路由、权限、状态门禁与审计
│  ├─ security.js              身份、会话、RBAC、限流和数据范围
│  ├─ lifecycle.js             AI 生命周期状态机
│  └─ material-library.js      素材持久化与文件安全
├─ inference_service/          Python 推理、训练与评测脚本
├─ data/                       数据清单、公开样本与验证脚本
├─ mlops/                      模型制品、参数与 DVC 流程
├─ app-data/                   本地运行时数据库与上传目录
├─ docs/                       产品、PRD、架构、模型、数据和运营文档
├─ scripts/                    启动、初始化、安全检查和端到端验证
├─ streamlit_app.py            独立业务入口
├─ .env.example                安全配置模板
├─ SECURITY.md                 安全策略与漏洞报告方式
└─ README.md                   项目总览
```

## 本地运行

### 环境要求

- Node.js 22.5 或更高版本；
- npm；
- Python 3.10 或更高版本；
- Windows PowerShell、macOS Terminal 或 Linux Shell。

### Windows / VS Code

在 VS Code 中打开项目根目录，执行：

```powershell
.\start_vscode.cmd
```

启动器会完成：

1. 检查 Node.js、npm 和 Python 版本；
2. 检查 npm 锁文件是否包含非公开仓库；
3. 安装 Node 与 Python 依赖；
4. 生成本地安全配置和五类固定体验账号；
5. 初始化素材数据库；
6. 启动前端与业务 API。

平台内置五个固定体验账号，统一密码为 `123456`：

| 角色 | 用户名 | 权限范围 |
|---|---|---|
| 一线巡检员 | `inspector` | 本班组任务、素材与工单操作 |
| 班组长 | `teamlead` | 班组任务、AI复核、报告准备与工单协同 |
| 运维主管 | `manager` | 区域高风险复核、报告签发与工单闭环 |
| AI管理员 | `aiadmin` | 数据、标注、训练、模型验收与集成治理 |
| 安全审计员 | `auditor` | 审计、报告与权限记录只读查看 |

固定体验账号使用公开示例数据。密码不能在体验环境中修改，页面、接口、对象范围和高风险操作仍由服务端 RBAC、CSRF、会话与审计机制控制。

启动地址：

- Web：`http://localhost:5173`
- 局域网：使用终端中 Vite 输出的 `Network` 地址访问；前端通过同源代理连接 API。
- API 健康检查：`http://localhost:3001/api/health`
- 详细系统状态：登录后访问 `/api/system/status`

### 手动启动

```bash
npm ci --include=dev
python -m pip install -r inference_service/requirements.txt
npm run security:bootstrap
npm run materials:seed
npm run demo
```

恢复标准工作区：

```bash
npm run workspace:reset
```

该命令会重建本地素材数据库并清理用户上传内容。

## Streamlit 入口

Streamlit 入口复用同一认证用户文件和角色模型，覆盖产品总览、数据与样本、智能复核、模型验收、报告门禁和整改工单。

Windows：

```powershell
.\start_streamlit.cmd
```

macOS / Linux：

```bash
./start_streamlit.sh
```

手动运行：

```bash
npm run security:bootstrap
python -m pip install -r requirements.txt
python -m streamlit run streamlit_app.py
```

默认地址：`http://localhost:8501`。

托管环境可通过 Streamlit Secrets 或环境变量提供 `STREAMLIT_AUTH_USERS_JSON`。配置格式见 [`docs/08_ENGINEERING/STREAMLIT_DEPLOYMENT.md`](docs/08_ENGINEERING/STREAMLIT_DEPLOYMENT.md)。

## 安全配置

复制配置模板：

```bash
cp .env.example .env
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

主要配置项：

| 配置项 | 作用 | 本地默认值 |
|---|---|---|
| `AUTH_USERS_FILE` | 认证用户文件路径 | `backend/data/auth-users.json` |
| `AUTH_SESSION_MINUTES` | 会话有效时间 | `30` |
| `CORS_ALLOWED_ORIGINS` | 前后端分离部署时允许携带凭据访问 API 的来源 | 本机 5173 地址 |
| `COOKIE_SECURE` | 仅通过 HTTPS 发送会话 Cookie | 本地为 `0` |
| `TRUST_PROXY` | 是否信任反向代理转发的客户端 IP | `0` |
| `AUDIT_CHAIN_SECRET` | 审计链 HMAC 密钥 | 启动时在本地环境生成 |
| `MAX_REQUEST_BODY_BYTES` | JSON 请求体上限 | 配置文件定义 |
| `MAX_UPLOAD_BYTES` | 素材上传上限 | 配置文件定义 |

受控部署环境必须使用 HTTPS，并将 `COOKIE_SECURE=1`；前后端分离部署时，`CORS_ALLOWED_ORIGINS` 必须设置为实际前端域名；`AUDIT_CHAIN_SECRET` 必须由密钥管理服务提供并定期轮换。

## 验证与质量检查

执行完整检查：

```bash
npm run check
```

检查范围包括：

- 安全配置与敏感信息扫描；
- 后端语法和前端 Lint；
- 数据清单、证据集与来源完整性；
- 前端生产构建；
- 未认证访问阻断、CSRF、角色授权和数据范围；
- 素材上传、推理、复核、报告、工单和模型准入；
- 高风险职责分离；
- 审计链完整性。

独立安全检查：

```bash
npm run security:check
```

端到端 Smoke Test：

```bash
npm run smoke
```

## 工程文档

完整文档索引见 [`docs/README.md`](docs/README.md)。主要文档包括：

| 主题 | 文档 |
|---|---|
| 产品定位与信息架构 | [`docs/00_PRODUCT/PRODUCT_OVERVIEW.md`](docs/00_PRODUCT/PRODUCT_OVERVIEW.md) |
| 完整 PRD | [`docs/01_PRD/PRD.md`](docs/01_PRD/PRD.md) |
| 系统架构 | [`docs/03_ARCHITECTURE/SYSTEM_ARCHITECTURE.md`](docs/03_ARCHITECTURE/SYSTEM_ARCHITECTURE.md) |
| AI 与数据架构 | [`docs/03_ARCHITECTURE/AI_AND_DATA_ARCHITECTURE.md`](docs/03_ARCHITECTURE/AI_AND_DATA_ARCHITECTURE.md) |
| 模型准入门禁 | [`docs/04_AI_MODEL/MODEL_ACCEPTANCE_GATE.md`](docs/04_AI_MODEL/MODEL_ACCEPTANCE_GATE.md) |
| 数据治理 | [`docs/05_DATA/DATA_GOVERNANCE.md`](docs/05_DATA/DATA_GOVERNANCE.md) |
| 报告与工单 | [`docs/06_OPERATIONS/REPORT_AND_WORKORDER.md`](docs/06_OPERATIONS/REPORT_AND_WORKORDER.md) |
| 安全、权限与审计 | [`docs/07_SECURITY/SECURITY_AND_AUDIT.md`](docs/07_SECURITY/SECURITY_AND_AUDIT.md) |
| GitHub 仓库安全 | [`docs/07_SECURITY/GITHUB_REPOSITORY_SECURITY.md`](docs/07_SECURITY/GITHUB_REPOSITORY_SECURITY.md) |
| API 规格 | [`docs/08_ENGINEERING/API_SPEC.yaml`](docs/08_ENGINEERING/API_SPEC.yaml) |
| 数据库结构 | [`docs/08_ENGINEERING/DATABASE_SCHEMA.md`](docs/08_ENGINEERING/DATABASE_SCHEMA.md) |
| 质量验证 | [`docs/10_QUALITY/QUALITY_VERIFICATION.md`](docs/10_QUALITY/QUALITY_VERIFICATION.md) |

## 版权与许可

© 2026 CatalpaLog 版权所有。未经授权不得修改、复制、分发或商用。

原创产品设计、业务流程、文档、界面与自研代码的权利范围见 [`COPYRIGHT.md`](COPYRIGHT.md)。第三方开源依赖和数据资产继续遵循各自许可证及归因要求，详见 [`NOTICE`](NOTICE) 与 [`data/THIRD_PARTY_NOTICES.md`](data/THIRD_PARTY_NOTICES.md)。
