# AI Agent Studio — Antigravity Edition (反重力 Q版多智能体虚拟工作室)

将 Antigravity 的主 Agent、Subagents、多模型协作、任务分配与工具执行过程，转化为一个有生命力的 **2.5D 等距视角 Q版虚拟工作室**。

- 🏡 **不是冷冰冰的数据大屏**：采用《动物森友会》《星露谷物语》《开罗游戏》风格的暖色木质/鼠尾草/奶油色调，包含 12 个功能分区、Q 版大头员工、可自定义形象、昼夜窗景与天气、休息区与工作室小柴犬「Mochi」。
- 🔌 **真实 Antigravity 数据驱动**：通过只读增量监听本地 `~/.gemini/antigravity/brain/*/transcript.jsonl`、官方生命周期 `hooks.json` 与可选 `ConversationService` HTTP+JSON API 驱动角色行为，绝不伪造进度或泄露 `thinking` 私有推理。
- 🪶 **零额外 Token 消耗**：所有场景渲染、A* 寻路、休息活动、天气与趣味经验计算 100% 在本地运行。

---

## 快速上手 (Windows)

### 0. 另一台 Windows PC 快速部署
在任意新电脑上只需 3 条命令即可完成安装并接入本机 Antigravity（Node.js >= 20）：
```powershell
git clone https://github.com/weiplwei/ai-agent-studio.git
cd ai-agent-studio
.\scripts\install.ps1
.\scripts\install-antigravity-plugin.ps1
```
安装脚本会自动按当前克隆目录生成插件路径配置，之后打开 Antigravity 或运行任务即可自动拉起工作室。

### 1. 一键安装与构建
双击运行或执行：
```powershell
.\scripts\install.ps1
```
（或直接双击 `scripts\install.bat`）

### 2. 一键启动与打开浏览器
```powershell
.\scripts\start.ps1
```
（或双击 `scripts\start.bat`；加 `-NoBrowser` 参数可仅后台启动服务）

默认仅在本地回环地址监听：`http://127.0.0.1:4318`

### 3. 一键停止
```powershell
.\scripts\stop.ps1
```
（或双击 `scripts\stop.bat`）

### 4. 推荐：安装为 Antigravity 原生插件（任务启动自动拉起，反重力关闭自动退出）
```powershell
.\scripts\install-antigravity-plugin.ps1
```
安装后即可告别手动启停脚本：
- **自动随任务/客户端拉起**：无论是 Antigravity 启动 MCP 服务，还是任意任务触发 `SessionStart` / `PreInvocation` / `PreToolUse` Hook，都会自动在后台拉起 `http://127.0.0.1:4318` 工作室服务（防并发锁 + 严格 fail-open，绝不拖慢 Antigravity）。
- **随反重力关闭自动退出**：通过 `HostLivenessGuard` 绑定 Antigravity Language Server `/healthz` 与 MCP stdio 通道；当 Antigravity 关闭或禁用插件时，工作室后台服务自动优雅退出，不留孤儿进程。
- **侧栏与全屏视图**：可在 Antigravity 侧栏「+」菜单或左侧全局导航打开 **AI Agent Studio** MCP App 视图，也可随时用浏览器打开 `http://127.0.0.1:4318`。
- 随时可通过 `.\scripts\uninstall-antigravity-plugin.ps1` 干净卸载。

---

## 已实现功能清单

- **真实数据接入层**：
  - `TranscriptAdapter`：增量只读监听本地 `brain/<id>/.system_generated/logs/transcript.jsonl`，识别模型、Token、工具调用、文件修改、`invoke_subagent` 父子关系链接、`ERROR` 与 `CANCELED`。
  - `HookAdapter`：`POST /api/hooks/event` 接收 Antigravity `hooks.json` 实时事件并去重。
  - `ConversationApiAdapter`：当进程环境变量包含 `ANTIGRAVITY_LS_ADDRESS` 与 `ANTIGRAVITY_CSRF_TOKEN` 时自动对接官方 `ConversationService`。
  - `inspectGitWorkspace`：按项目工作区执行只读 `git status/diff/log` 检查并自动脱敏。
- **2.5D Q版虚拟工作室**：
  - 12 个房间（老板办公室、总指挥中心 HQ、会议室、架构设计部、软件开发部、创意设计部、情报研究部、测试与 QA 部、代码审查与安全部、文档与知识部、运维与部署部、温馨休息区）。
  - 9 种岗位服饰与配饰预设，完整搭载 [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet) 全套 `characters/` 角色立绘与全部换装（`Gemini`、`Claude`、`DeepSeek`、`GPT`、`Kimi`、`Grok`、`GLM`、`豆包`、`千问`、`MiniMax` 及全套多服饰与节日/休息姿态，依 **CC BY-NC-SA 4.0** 协议授权，详见 [THIRD_PARTY_NOTICES.md](file:///d:/AI/AI%20Agent%20Studio/THIRD_PARTY_NOTICES.md)），并保留「矢量 Q版小人」作为可切换外观；支持在「员工与装扮」中直接切换各角色服饰与自定义名称/部门/性格标签。
  - A* 网格寻路、拖拽平移、滚轮缩放、点击员工打开详情抽屉、父子 Subagent 协同连线。
  - 昼夜光照（自动/清晨/白昼/傍晚/夜间）、窗外天气（晴朗/樱吹雪/细雨/初雪）、低性能模式（24FPS + 后台降频至 5FPS）、减少动效模式与静音开关。
- **多模型分工与项目管理**：
  - 可配置三档模型路由策略（高能力 `pro` / 均衡 `flash` / 快速 `flash_lite`）及重试升级规则（`config/model-routing.default.json`）。
  - 多项目自动发现、切换、归档与脱敏 JSON 导出；任务依赖管理与并发文件冲突告警。
- **严格隔离的演示模式**：
  - 可一键切换到「演示模式」，带醒目顶部横幅提示，完全隔离于真实数据与磁盘持久化。

---

## 暂不支持 / 平台限制说明（如实披露）

1. **独立浏览器模式下直接新建 Antigravity 会话**：当以普通桌面窗口直接运行服务端、未注入 `ANTIGRAVITY_LS_ADDRESS` 与 `ANTIGRAVITY_CSRF_TOKEN` 时，老板办公室的「直接派发真实会话」按钮会诚实禁用并说明原因（可改用 Antigravity 插件的 MCP App 侧栏视图发起，或一键复制提示词）。
2. **从外部强制中止正在运行的 Antigravity 会话**：`ConversationService` 当前未公开取消运行中会话的官方 RPC，因此工作室只能取消本地排队中的任务；正在执行的 Antigravity 会话需在 Antigravity 客户端内停止。
3. **直接点击通过安全授权弹窗**：为严守安全底线，工作室仅在检测到 `ask_question` 等交互时显示黄色 `!` 提醒，绝不绕过或代理 Antigravity 原生权限审批。
4. **部分外部工具/子会话的 Token 统计**：若对应 JSONL 记录中未写入 `input_tokens` / `output_tokens` 字段，界面会明确标注「未知/不可用」。

---

## 后续扩展建议

1. 增加自定义家具拖拽排版保存（持久化房间道具坐标）。
2. 为 `ConversationService` 补充项目过滤与多标签联动筛选。
3. 接入更多平台适配器（如本地 Ollama / OpenAI-compatible 网关日志适配器），复用同一 `StudioEvent` 标准总线。
