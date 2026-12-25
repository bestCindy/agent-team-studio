# Agent Team Studio

将现实团队的角色、专业能力、任务依赖、协作规则和交付标准抽象为可配置的 Agent Team，实现从需求到成果的端到端交付。

[打开 Studio](https://bestcindy.github.io/agent-team-studio/) · [Studio 研发团队](https://bestcindy.github.io/agent-team-studio/#studio-team) · [部署记录](https://github.com/bestCindy/agent-team-studio/actions/workflows/pages.yml) · [运行原理](RUNTIME.md)

## 使用

- 从模板或一段需求创建团队。点击流程节点，设置角色、技能、工具、交付物和验收标准，按需设置交接、退回、重试与人工审批。
- 在团队会话中提交任务，查看任务树、证据和返工记录。业务团队可先试用示例。真实调用需要自备模型密钥，部分工具还需要相应授权。
- Studio 研发团队固定使用本仓库 main。Task Manager 分流缺陷和新需求，产品经理澄清需求，技术架构师参与评估。高风险改动需独立评审和人工派工批准。通过代码评审、增量单测覆盖率检查和 E2E 后，由用户批准推送独立分支并创建 PR。不会自动合并。

## 本地开发

使用 Node.js 24、npm、Git 和 Bash。运行以下命令，在浏览器打开 http://127.0.0.1:4173 。

```sh
npm ci
npm start
```

本地服务使用内存 SQLite，进程退出后任务检查点清空。线上云端执行器仅连接正式服务。测试使用隔离仓库与模拟模型，无需真实密钥。

```sh
npm run test:unit
npm run test:e2e
npm test
npm run build:pages
```

## 代码与部署

[前端版本](https://bestcindy.github.io/agent-team-studio/revision.txt) · [Worker 地址](https://bestcindy.github.io/agent-team-studio/api-origin.txt)

GitHub Pages 提供网页。Cloudflare Workers 运行 LangGraph、LangChain、MCP 中转和执行器连接服务，D1 保存任务检查点。GitHub Actions 在隔离环境中运行研发任务。三个部分共用本仓库的代码。

### 首次部署

1. 在 Cloudflare 的 Workers 和 Pages 页面确认已注册 workers.dev 子域名。此项目会发布名为 `agent-team-studio-api` 的 Worker，并创建或复用 D1 数据库 `agent-team-studio-runs`。首次发布前确认没有其他应用占用这两个名称。
2. 在 GitHub 仓库的 [Actions 变量](https://github.com/bestCindy/agent-team-studio/settings/variables/actions) 添加 `CLOUDFLARE_ACCOUNT_ID`，填写目标 Cloudflare 账户 ID。
3. 在 Cloudflare 创建仅限目标账户、具备 Workers Scripts 编辑与 D1 编辑权限的 API 令牌。将它存入 [Actions 密钥](https://github.com/bestCindy/agent-team-studio/settings/secrets/actions) 的 `CLOUDFLARE_API_TOKEN`。令牌只用于部署。无需在 CI 配置个人模型密钥。
4. 将 Pages 发布来源设为 GitHub Actions。更新 main 或在 [Studio Pages](https://github.com/bestCindy/agent-team-studio/actions/workflows/pages.yml) 手动运行 main。PR 只构建和测试。
5. 工作流先应用数据库迁移和部署 Worker，再用样例团队执行一步、读回 D1 进度并撤销，核对执行器地址后发布网页。将 Worker 的 `/api/health` 返回的 revision 与网页版本、部署提交 SHA 核对。

### 运行与恢复

- 如果检查失败，工作流不会发布新网页。若 Worker 已更新，检查失败不会自动回滚后端。修复后重新运行或通过回退提交重新部署。数据库变更须兼容上一版本。
- 新数据库不含原服务的临时检查点。请在切换前结束进行中的任务。浏览器按站点保存团队和授权，换域名或设备后需重新配置。
- Studio Cloud 工作流仅允许本仓库 main 的手动调度，由有权限的维护者发起。连接码留空时仅自检。仅仓库维护者可以用自己的细粒度令牌连接本仓库，权限限定为该仓库的 Actions 读写。
- 切勿向聊天、源码或提交记录写入密钥。公开仓库的提交、PR 和工作流日志可供他人查看。真实执行时，选定源码和验证摘要会发送给 Studio 服务端及模型服务。
