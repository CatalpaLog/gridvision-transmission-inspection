# GitHub 仓库安全配置

源代码仓库包含 `CODEOWNERS`、CodeQL、Dependabot 和安全质量检查工作流。仓库创建后，在 GitHub Settings 中完成以下配置。

## 1. 分支保护

路径：`Settings → Branches → Add branch protection rule`

分支名称模式：

```text
main
```

启用：

- Require a pull request before merging；
- Require approvals：1；
- Dismiss stale pull request approvals when new commits are pushed；
- Require review from Code Owners；
- Require status checks to pass before merging；
- Require branches to be up to date before merging；
- Require conversation resolution before merging；
- Block force pushes；
- Block branch deletion。

必需检查：

```text
Security and Quality Check / verify
CodeQL / Analyze JavaScript and TypeScript
```

## 2. 代码与密钥安全

路径：`Settings → Code security and analysis`

启用：

- Dependency graph；
- Dependabot alerts；
- Dependabot security updates；
- Secret scanning；
- Push protection；
- Code scanning default setup，或保留仓库中的 CodeQL Advanced Setup。

仓库已包含：

```text
.github/dependabot.yml
.github/workflows/codeql.yml
.github/workflows/security-check.yml
.github/CODEOWNERS
```

## 3. Actions 权限

路径：`Settings → Actions → General`

- Workflow permissions 设置为 `Read repository contents permission`；
- 仅在确有需要的工作流中通过 YAML 声明更高权限；
- 不允许来自 Fork 的工作流自动获得写 Token；
- 第三方 Action 固定到可信主版本，并由 Dependabot 跟踪更新。

## 4. 环境与 Secret

路径：`Settings → Secrets and variables → Actions`

以下值只存放在 GitHub Secrets 或部署平台 Secret：

```text
AUDIT_CHAIN_SECRET
数据库连接串
对象存储密钥
CVAT_TOKEN
模型平台 Token
部署凭据
```

仓库不提交：

```text
.env
.security/
backend/data/auth-users.json
app-data/*.db
app-data/materials/uploads/*
.streamlit/secrets.toml
*.pem
*.key
```

## 5. 安全响应

- 启用 Private vulnerability reporting；
- 安全问题通过 Security Advisory 私密报告；
- 不在公开 Issue 中粘贴 Token、Cookie、凭据、个人数据或完整日志；
- 泄露的密钥立即轮换，并从 Git 历史中清除。

官方参考：

- https://docs.github.com/en/code-security/code-scanning/creating-an-advanced-setup-for-code-scanning
- https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuration-options-for-the-dependabot.yml-file
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
- https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection
