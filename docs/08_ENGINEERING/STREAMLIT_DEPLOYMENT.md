# Streamlit 运行与部署

## 定位

`streamlit_app.py` 是输电巡检智能运营平台的独立业务入口，覆盖产品总览、数据与样本、智能复核、模型验收、报告门禁和整改工单。

该入口与 Vue/Node 运营工作台共享用户角色定义：

- 本地运行读取 `backend/data/auth-users.json`；
- 托管运行读取受保护的 `STREAMLIT_AUTH_USERS_JSON`；
- 页面范围根据登录角色过滤；
- 严重/危急问题、报告发布和工单派发由运维主管权限控制；
- 模型验收由 AI 管理员权限控制。

## 本地启动

Windows：

```powershell
.\start_streamlit.cmd
```

macOS / Linux：

```bash
./start_streamlit.sh
```

脚本首先生成固定体验账号的哈希认证记录，然后安装 Python 依赖并启动 Streamlit。

固定体验账号：`inspector`、`teamlead`、`manager`、`aiadmin`、`auditor`；统一密码：`123456`。


默认地址：`http://localhost:8501`。

手动启动：

```bash
npm run security:bootstrap
python -m pip install -r requirements.txt
python -m streamlit run streamlit_app.py
```

## 托管平台配置

公开体验环境从 `config/demo-accounts.json` 读取固定体验账号。私有部署可将配置模式切换为 private，并通过平台 Secret 提供独立认证记录：

```toml
STREAMLIT_AUTH_USERS_JSON = '''[
  {
    "id": "USR-MANAGER-001",
    "username": "manager",
    "displayName": "区域运维主管",
    "roleKey": "operations_manager",
    "active": true,
    "password": {
      "algorithm": "pbkdf2-sha256",
      "iterations": 210000,
      "salt": "generated-salt",
      "hash": "generated-hash"
    }
  }
]'''
```

仓库提供 `.streamlit/secrets.toml.example` 作为字段模板。真实 Salt、Hash、Token 和数据库凭据只能保存在托管平台 Secret 中。

## 会话与数据状态

- 系统基准图片和模型制品从仓库只读加载；
- 用户上传图片仅在当前 Streamlit 会话使用；
- 人工问题、报告和工单状态保存在 Session State；
- 页面刷新、会话结束或实例重启后，会话级状态不保证保留；
- 长期状态由 PostgreSQL、对象存储或业务 API 提供；
- 托管入口由平台访问控制、SSO 或反向代理提供额外边界。

## 资源控制

- 默认使用轻量区域候选模型，不在请求周期内执行训练；
- 模型报告和图像清单采用缓存读取；
- 上传文件受 Streamlit 配置与应用校验共同限制；
- 训练任务通过独立计算资源执行，训练产物写入模型制品目录或外部模型仓库。

## 版权

页面底部显示统一版权声明。原创产品设计、文档、界面、业务流程和自研代码的权利范围见根目录 `COPYRIGHT.md`；第三方软件与数据遵循各自许可。
