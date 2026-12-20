# 系统架构说明 (Architecture)

```text
+-----------------------------------------------------------------------+
|                       Antigravity Host Environment                    |
|  [transcript.jsonl (只读)]   [hooks.json -> POST]   [ConversationSvc] |
+------------+--------------------------+--------------------+----------+
             |                          |                    |
             v                          v                    v
+-----------------------------------------------------------------------+
|               packages/server (127.0.0.1:4318)                        |
|  TranscriptAdapter      HookAdapter (dedupe)    ConversationApiAdapter|
|             \                 |                    /                  |
|              +---------> StudioEventBus <---------+                   |
|                               |                                       |
|                         StudioEngine                                  |
|               [liveState]    vs    [demoState]  (完全隔离)            |
|                 |     \                                               |
|            JsonStore   GitAdapter (read-only)                         |
|            (data/*.json, history.jsonl)                               |
|                               |                                       |
|                     HTTP + WebSocket (/ws) + SSE                      |
+-------------------------------+---------------------------------------+
                                |
          +---------------------+---------------------+
          v                                           v
+---------------------------+           +-------------------------------+
|  Browser Studio UI        |           |  Antigravity MCP App          |
|  (packages/web/dist)      |           |  (packages/mcp-app)           |
|  2.5D Isometric Canvas    |           |  singlefile HTML (dist-single)|
|  A* Pathfinding + Chibi   |           |  Aux Pane + Global Sidebar    |
+---------------------------+           +-------------------------------+
```

## 关键模块职责

1. **统一事件总线与去重 (`StudioEventBus`)**
   - 接收来自 `TranscriptAdapter` 和 `HookAdapter` 的标准化 `StudioEvent`。
   - 基于 `dedupeKey` 维护容量为 6000 的滑动去重队列，防止同一工具调用被重复计入历史或重复触发经验计算。

2. **安全与脱敏边界 (`@studio/shared/redactor`)**
   - 在 JSON 解析阶段通过 `JSON.parse(..., reviver)` 立即移除全部私有推理键（`thinking` / `reasoning` / `reasoning_content` / `chain_of_thought` / `thought` 等）。
   - 在事件标准化与持久化写入前，统一剥离私有推理键并对 JSON 引号键名及文本中的 API Key、Bearer/Basic Token、CSRF Token、私钥块和凭据参数执行脱敏替换；嵌套超过 8 层时安全截断。
   - HTTP/WS 层校验环回 `Host` 与受信任 `Origin`（拒绝 `Origin: null` 与跨站访问），静态文件服务采用 `realpathSync` + `path.relative` 防穿越，Sidecar 模式支持 `X-Sidecar-Token` 常量时间校验。

3. **状态机与公平性映射 (`@studio/shared/state-machine`)**
   - 已知工具名（含 MCP 前缀工具如 `batch_search`/`read_slices`/`quick_outline`）映射为 `reading` / `coding` / `researching` / `testing` / `running_command` / `planning` / `awaiting_approval` / `submitting`。
   - 部门推断对短关键词使用词边界正则，避免 `"build"`/`"docker"` 等误分。
   - 未知工具名严格落入 `'processing'` 或 `'unknown'`。

4. **双容器状态隔离 (`StudioEngine`) & 本地娱乐隔离**
   - `live` 容器连接真实适配器与 `JsonStore`。
   - `demo` 容器完全驻留内存，切换模式或触发剧本事件均不会污染 `data/` 中的真实项目、任务、名册与时间线，亦不会写入本地纪念册或休息区互动统计。
   - 启动时回放历史 `transcript.jsonl` 标记 `isHistoricalReplay: true`，不会重复累加经验值、完成次数或追加重复历史记录。

5. **Sidecar / MCP App / 星愿浮岛四区架构**
   - `HostLivenessGuard` 绑定 Antigravity `/healthz` 与 stdio EOF 实现宿主退出自动回收。
   - `packages/mcp-app` 支持动态 CSP、`__STUDIO_BOOT__` 注入、`studio_mutate`/`studio_query` 代理以及精灵/背景/宠物/本地表情包的 Base64 回退。
   - 星愿浮岛包含 4 个严格互斥区域：主楼（3F/2F/1F）、4F 星愿天台花园、B1 潮玩会所、B2 星梦宿舍，零角色克隆；`scripts/package-plugin.mjs` 在发布包中自动校验全部背景与宠物资源并裁剪未引用的 CrossPet 姿势文件（保留 `LICENSE.md`）。
