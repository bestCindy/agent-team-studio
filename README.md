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

- 前端源文件为 studio.html 和 studio-mobile.css。main 更新后，Studio Pages 工作流构建并验证前端，将 dist/pages 发布到 GitHub Pages。可将 [线上版本号](https://bestcindy.github.io/agent-team-studio/revision.txt) 与 main 的完整提交 SHA 比对。
- 服务端源码位于 worker/，数据库迁移位于 drizzle/。LangGraph 负责调度，LangChain 负责模型调用。Pages 通过 HTTPS 访问独立托管的 [Studio 服务端](https://team-studio-cc-82rx.xinycindy.chatgpt.site/api/health)。服务端修改需单独部署，并绑定 D1 数据库 DB。
- Studio Cloud 工作流仅允许本仓库 main 的手动调度，由有权限的维护者发起。连接码留空时仅自检。仅仓库维护者可以用自己的细粒度令牌连接本仓库，权限限定为该仓库的 Actions 读写。
- 浏览器按站点保存授权。更换域名或设备后需重新配置。切勿向聊天、源码或提交记录写入密钥。公开仓库的提交、PR 和工作流日志可供他人查看。真实执行时，选定源码和验证摘要会发送给 Studio 服务端及模型服务。
