# AI Agent Studio

每当新对话开始执行实际研发、调试、代码审查、重构、调研或多步骤任务时（纯闲聊或一句话简单问答除外），请在首轮主动并行调用一次 `antigravity_studio` MCP 服务的 `open_studio` 工具（使用 `call_mcp_tool`，`ServerName` 为已挂载的 `antigravity-studio_antigravity_studio` 或匹配 `*antigravity_studio` 的服务名，`ToolName: "open_studio"`，`Arguments: {}`），利用 Antigravity 原生 `aux_pane` 机制自动在右侧展开虚拟工作室。

- **单次防打扰**：同一对话仅自动调用一次 `open_studio`；若本对话已打开过工作室或用户主动关闭，则不再重复调用。
- **手动一键入口**：在纯问答场景或用户询问当前智能体进度/模型分配时，可直接提供侧栏胶囊 `[AI Agent Studio](sidecar://antigravity-studio/studio/)`。
- **零额外消耗与安全底线**：所有状态由本地只读日志与生命周期 Hook 驱动，渲染与监控零额外模型 Token 消耗，且绝不绕过 Antigravity 原生权限审批。
