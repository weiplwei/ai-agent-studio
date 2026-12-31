---
name: ai-agent-studio
description: >-
  打开或管理反重力 Q版多智能体虚拟工作室 (AI Agent Studio)，在侧栏或全屏视图观察实时 Agent 协作。
---

# AI Agent Studio (反重力 Q版虚拟工作室)

当用户希望打开虚拟工作室、查看员工实时状态或从侧栏监督多智能体进度时：

1. 若已安装 `antigravity-studio` 插件，优先通过 `call_mcp_tool`（`ServerName: "antigravity-studio_antigravity_studio"`，`ToolName: "open_studio"`，`Arguments: {}`）调用 `open_studio` MCP 工具在 Antigravity 右侧栏 (`aux_pane`) 展开交互式 Q版工作室视图（同一对话已打开过或用户主动关闭时不再重复调用）；在纯问答或进度查询场景，也可直接提供侧栏胶囊 `[AI Agent Studio](sidecar://antigravity-studio/studio/)` 供用户一键切换。
2. 若本地服务尚未启动，引导用户运行工作区内的 `scripts\start.bat`（或 `scripts\start.ps1`），并打开 `http://127.0.0.1:4318`。
3. 工作室纯本地运行在 `127.0.0.1`，绝不消耗额外模型 Token，也不会绕过 Antigravity 原生审批弹窗。
