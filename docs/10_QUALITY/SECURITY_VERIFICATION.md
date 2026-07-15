# 安全与权限验证

## 验证命令

```bash
npm run check
```

## 验证结果

| 检查项 | 结果 |
|---|---|
| 本地安全配置初始化 | PASS |
| 敏感信息模式扫描 | PASS |
| `.gitignore` 安全规则 | PASS |
| 后端 JavaScript 语法 | PASS |
| 前端 ESLint | PASS |
| 数据清单与重复 Hash | PASS |
| 证据数据集完整性 | PASS |
| Vue/Vite 生产构建 | PASS，105 modules transformed |
| 未认证 API 阻断 | PASS |
| HttpOnly 会话与 CSRF | PASS |
| 五角色 RBAC | PASS |
| 班组数据范围 | PASS |
| 普通复核与高风险复核分离 | PASS |
| 模型验收权限 | PASS |
| 报告发布与工单门禁 | PASS |
| 审计链完整性 | PASS |
| Python Streamlit 语法 | PASS |

## 端到端覆盖

Smoke Test 使用随机端口创建隔离 API 进程，并完成：

1. 未登录请求返回 401；
2. 角色登录并获取服务端会话与 CSRF 令牌；
3. 班组长无法访问 AI 生命周期写接口；
4. 安全审计员无法创建任务；
5. 班组长无法确认严重或危急问题；
6. 运维主管完成高风险确认、报告发布和工单派发；
7. AI 管理员执行模型准入；
8. 业务对象按角色数据范围返回；
9. 审计事件生成 `previousHash` 与 `chainHash`；
10. 推理、素材、报告、工单和模型生命周期接口保持可用。

验证输出：

```text
smoke passed: authenticated RBAC, CSRF, scoped data, inference, review gate,
report, workorder, audit chain and model acceptance verified
```
