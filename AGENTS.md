# AGENTS.md — AI Agent Studio (Antigravity Edition) 维护与开发规范

本文档为在本仓库内工作的 AI Agent（以及人类开发者）提供架构约束、安全底线与长期维护指南。

## 1. 核心设计原则（不可违背）

1. **真实性铁律 (Zero Fabrication)**
   - **严禁伪造工作状态**：若无法判断 Agent 正在做什么，必须映射到 `'processing'` 或 `'unknown'`，不得捏造具体活动。
   - **严禁虚构完成度**：禁止根据运行时长推算百分比；仅当真实收到 `update_steps` 清单数据时才展示 `completed / total`。
   - **严禁伪造 Token 或模型切换**：缺少 Token 字段时展示 `tokenUsage.available = false`（「未知/不可用」）；缺少 `ConversationService` 环境变量时禁用直接派发按钮并说明原因。
   - **常驻员工与真实实例分离**：未绑定真实 `AgentInstance` 的常驻 `RosterEmployee` 必须显式显示 `boundAgentId: null`（空闲/待命）。

2. **安全与隐私底线 (Security & Redaction)**
   - **严禁泄露私有推理**：`transcript.jsonl` 中的 `thinking`（及 `reasoning` / `chain_of_thought` / `thought`）必须在解析边界立即丢弃，绝不存储、推送或展示。
   - **强制脱敏**：所有日志、工具参数、错误文本、Git Diff 必须经过 `@studio/shared` 的 `redactText` / `sanitizeRecord`。
   - **仅监听本地环回**：`http-ws-server.ts` 默认仅绑定 `127.0.0.1`。
   - **不绕过审批机制**：`approval.requested` 仅作为可视化提醒，绝不自动确认或绕过 Antigravity 原生权限弹窗。
   - **不破坏用户全局配置**：Antigravity 插件保留在 `plugin/antigravity-studio/`，仅在用户主动执行 `scripts/install-antigravity-plugin.ps1` 时安装。

3. **演示与真实模式严格隔离 (Live vs Demo Isolation)**
   - `StudioEngine` 内部将 `live` 与 `demo` 状态完全拆分为独立容器。
   - `JsonStore` 绝不将 `isDemo: true` 的数据写入 `data/` 持久化文件。

4. **零额外模型消耗**
   - 2.5D 渲染、A* 寻路、昼夜天气、休息区漫游、成就与经验值计算、日志增量解析均在本地完成，不得为驱动动画调用大模型。

---

## 2. 仓库架构

- `packages/shared` (`@studio/shared`): 类型系统 (`types.ts`)、12 部门与默认名册 (`departments.ts`)、工具-状态映射与模型解析 (`state-machine.ts`)、脱敏与 `thinking` 剥离 (`redactor.ts`)、可配置模型分工策略 (`model-router.ts`)、纯本地趣味成就计算 (`gamification.ts`)。
- `packages/server` (`@studio/server`): 原子 JSON/JSONL 存储 (`storage/json-store.ts`)、事件去重总线 (`core/event-bus.ts`)、宿主存活守护 (`core/host-liveness.ts`，在 `--host-bound` 模式下绑定 Antigravity `/healthz` 与 stdio EOF 自动退出)、核心状态引擎 (`core/studio-engine.ts`)、真实数据适配器（`transcript-adapter.ts`、`hook-adapter.ts`、`conversation-api-adapter.ts`、`git-adapter.ts`、`demo-adapter.ts`）、HTTP + WebSocket + SSE 服务 (`api/http-ws-server.ts`)。
- `packages/web` (`@studio/web`): React + Vite + Canvas 2.5D 等距视角 Q 版工作室引擎（`src/studio/*`）与辅助交互浮层（`src/components/*`）。支持标准 Web 构建与 `dist-single/index.html` 单文件 MCP App 构建。
- `packages/mcp-app` (`@studio/mcp-app`): 基于 `@modelcontextprotocol/sdk` 的 Stdio MCP Server，启动时自动检查并在需要时内嵌拉起生命周期绑定的工作室后端，向 Antigravity 暴露 `ui://antigravity-studio/app.html` 与 `open_studio`（支持 `aux_pane` 与 `global` 入口）。
- `plugin/antigravity-studio`: Antigravity 原生插件，包含 `hooks.json`、`hooks/forward-event.mjs`（严格 fail-open，未检测到工作室服务时在 `SessionStart`/`PreInvocation`/`PreToolUse` 自动拉起 `--host-bound` 服务）、`mcp_config.json` 与 `SKILL.md`。

---

## 3. 维护检查清单

任何后续修改完成后必须执行：
1. `npm run typecheck`
2. `npm run build`
3. `npm test`
4. 若修改了 `transcript-adapter.ts` 或 `redactor.ts`，务必检查测试是否覆盖 `thinking` 剥离与双层 JSON 参数解码（`unwrapArgValue`）。
