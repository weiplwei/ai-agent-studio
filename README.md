# AI Agent Studio（反重力版）

[English](./README.en.md)

将 Antigravity 的主 Agent、Subagents 与工具执行过程，转化为 **2.5D 等距视角 / 星愿浮岛** Q 版虚拟工作室。本地只读驱动，**零额外模型 Token 消耗**。

---

## 安装与使用

### 方式一：从插件市场一键安装（推荐）

1. 在 Antigravity 中打开 **AGY Market** 插件市场，搜索 **`AI Agent Studio`** 一键安装（也可直接填入仓库地址 `https://github.com/weiplwei/ai-agent-studio` 安装）。
2. 安装后无需手动启停：新对话开始实际任务时自动展开右侧栏面板（Sidecar 常驻保活），随 Antigravity 关闭自动优雅退出。
3. 也可随时通过侧栏「+」菜单、`[AI Agent Studio](sidecar://antigravity-studio/studio/)` 或浏览器 `http://127.0.0.1:4318` 打开。

### 方式二：源码安装 / 独立运行（Windows，Node.js ≥ 20）

```powershell
git clone https://github.com/weiplwei/ai-agent-studio.git
cd ai-agent-studio
.\scripts\install.ps1
.\scripts\install-antigravity-plugin.ps1   # 安装为原生插件（卸载：uninstall-antigravity-plugin.ps1）
```

如需脱离插件独立运行：使用 `.\scripts\start.ps1` 启动（默认 `http://127.0.0.1:4318`），`.\scripts\stop.ps1` 停止。

---

## 核心特性

- **双场景与四区浮岛**：支持 **2.5D 等距视角**（2.7K 手绘背景 / 经典矢量主题）与 **星愿浮岛**（`4F` 天台、`3F–1F` 主楼、`B1` 潮玩会所、`B2` 星梦宿舍），昼夜光照与四种天气随心切换，零角色克隆。
- **真实数据驱动 & 零额外消耗**：只读监听 `transcript.jsonl`、生命周期 `hooks.json` 与可选 `ConversationService`；所有渲染、寻路、脉冲协作连线与统计均在本地完成，绝不伪造进度、状态或 Token。
- **视觉精修 & 8 大节日自动装扮 (v1.2.0)**：浮岛四层插画增加离屏四边羽化与底部柔影，消除边缘矩形接缝；入夜自动切换深靛蓝半透明玻璃态 HUD；支持 **元旦、春节、元宵、端午、中秋、国庆、万圣、圣诞** 8 大公历/农历节日自动换装与氛围粒子（可一键预览，零 Token）；统一字号阶梯、高对比度反向缩放房间铭牌、弹窗细节打磨与历史会话状态一致性修复。
- **安全与数据可靠性加固 (v1.1.2)**：全部 `/api/*`、Hook 与 WebSocket 强制 256-bit 本地令牌鉴权，严格收紧 CORS（移除 `*.googleusercontent.com` 与通配 `localhost:*`），`/healthz` 无令牌仅返回最小健康状态，SSE 限制连接上限；插件用户数据自动迁移至 `~/.gemini/antigravity/studio-data` 并保留 `.bak` 自动回滚与 `.corrupt` 现场；Windows `git` 改用绝对路径解析并禁用 textconv，脱敏规则补齐 Stripe/`private_key_id`/`.env` 密钥格式。
- **CrossPet 立绘、人设与 8 只可拖拽萌宠 (v1.1.1)**：同步 [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet) 全部 **27 套 Q 版立绘**与 **19 张高清全身立绘**（员工详情支持原版立绘 / Q版切换与高清放大灯箱），内置 11 位常驻 AI 员工完整人设、6 套改性格皮肤口吻、13 个招牌摸鱼动作、55 对双人闲聊小剧场与 8 只高清萌宠，支持拖拽跨房跨楼层放置与 **12 枚**跨端纪念章（持久化至 `data/fun-stats.json`）。
- **中英文一键切换、极简规则 & 宿主守护加固 (v1.1.1)**：顶栏一键切换 **简体中文 / English**（覆盖全界面、画布、角色人设及 4,590+ 条原版英文台词与双人闲聊）；常驻插件规则精简至 ~70 tok；补全 `parentPid` 宿主退出守护与旧版 `host-bound` 服务鉴权交接，随 Antigravity 关闭自动退出并在升级后平滑切换新版本。
- **常驻节能与效率工具**：无本地操作 5 秒自动降频至 `15 FPS`，隐藏标签页自动暂停渲染与轮询；支持真实父子智能体协作脉冲连线、活跃员工一键定位、快捷键与 PNG 合影导出。
- **严格隔离的演示模式**：一键切换「演示」预览动画，数据完全隔离且不落盘。

---

## 常用操作与快捷键

- **鼠标**：拖动拎起空闲员工或萌宠（可拖到左侧楼层按钮跨层搬家）；点空白拖拽视角，滚轮缩放。
- **快捷键**：`F` 轮询聚焦活跃员工 · `R` 居中视角 · 浮岛模式按 `4 / M / 3 / 2 / 1 / B / D` 切楼层。
- **快捷栏**：点击底部 `📷 拍一张` 导出 PNG 合影；点击萌宠/空闲员工打开互动栏投喂、哄睡或摸鱼小剧场。

---

## 安全与限制说明

- **安全边界**：默认仅监听 `127.0.0.1`；Sidecar 跨源请求与 WebSocket 校验 `X-Sidecar-Token`；解析边界立即丢弃 `thinking` 私有推理，日志/参数/Diff 自动脱敏。
- **不绕过审批**：待授权仅显示提醒徽章，绝不代点或绕过 Antigravity 原生权限弹窗。
- **平台限制**：无 `ANTIGRAVITY_LS_ADDRESS` / `CSRF_TOKEN` 环境变量时禁用直接派发；无法从外部强制中止运行中的 Antigravity 会话；日志缺 Token 字段时如实标为「未知/不可用」。

---

## 开源协议

- **源代码**：[MIT License](./LICENSE)
- **角色立绘**（`crosspet`）：来自 [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet)，按 **CC BY-NC-SA 4.0** 单独授权（仅限非商用），详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
