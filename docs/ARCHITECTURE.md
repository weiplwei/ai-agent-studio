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
   - 在 JSON 解析阶段通过 `JSON.parse(..., reviver)` 立即移除 `thinking`。
   - 在事件标准化与持久化写入前，统一剥离私有推理键并对 API Key、Bearer Token、CSRF Token、私钥块和凭据参数执行脱敏替换。

3. **状态机与公平性映射 (`@studio/shared/state-machine`)**
   - 已知工具名精确映射为 `reading` / `coding` / `researching` / `testing` / `running_command` / `planning` / `awaiting_approval` / `submitting`。
   - 未知工具名严格落入 `'processing'` 或 `'unknown'`。

4. **双容器状态隔离 (`StudioEngine`)**
   - `live` 容器连接真实适配器与 `JsonStore`。
   - `demo` 容器完全驻留内存，切换模式或触发剧本事件均不会污染 `data/` 中的真实项目、任务、名册与时间线。
