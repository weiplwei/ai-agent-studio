# AI Agent Studio

当用户开启多智能体协同、复杂研发任务或询问当前智能体进度与模型分配时，可提示或通过以下原生入口打开虚拟工作室：

- **侧栏常驻面板**：通过导航链接 `[AI Agent Studio](sidecar://antigravity-studio/studio/)` 在右侧 Aux Pane 打开。
- **MCP App 视图**：调用 `open_studio` 工具展示交互式工作室卡片。
- 所有状态完全由本地只读日志与生命周期 Hook 驱动，零额外模型 Token 消耗。
