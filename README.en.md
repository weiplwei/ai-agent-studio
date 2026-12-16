# AI Agent Studio (Antigravity Edition)

A living **2.5D isometric multi-agent virtual studio** for Google Antigravity — complete with a native Sidecar panel (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`), MCP App (`open_studio`), and lifecycle hooks that start with your tasks and exit automatically when Antigravity closes.

- **Zero Fabrication & Zero Extra Token Cost**: Driven strictly by read-only local `transcript.jsonl` tailing, official `hooks.json` events, and optional `ConversationService` RPCs. Private `thinking` fields are stripped at the parser boundary and sensitive credentials are automatically redacted.
- **2.5D Cozy Studio Scene**: Warm honey-oak floorboards, industrial steel-framed glass partitions, sunlit windows, ergonomic dual-monitor desks, foosball table, vending machine, pinball & arcade cabinets, and a cozy break lounge with Mochi the office Shiba.
- **CrossPet Character Pack (CC BY-NC-SA 4.0)**: Ships with the full `lokicorvus/crosspet` character sprite set (`Gemini` as executive second-in-command right below the Boss, plus `GPT`, `Claude`, `DeepSeek`, `Grok`, `Qwen`, `GLM`, `Doubao`, `Kimi`, and `MiniMax` assigned by Artificial Analysis capability profiles) with live outfit switching and a built-in vector chibi fallback.

## Installation & Usage

### Option 1: Install as an Antigravity Plugin (Recommended)
1. Install via **AGY Market** (search `AI Agent Studio`) or run `.\scripts\install-antigravity-plugin.ps1` on Windows.
2. Open the **AI Agent Studio** tab from the Aux Pane `+` menu, click the `[AI Agent Studio](sidecar://antigravity-studio/studio/)` link, or run `open_studio`.
3. Standalone browser access is also available at `http://127.0.0.1:4318` whenever Antigravity or a task is running.

### Option 2: Run Standalone on Windows
```powershell
git clone https://github.com/weiplwei/ai-agent-studio.git
cd ai-agent-studio
.\scripts\install.ps1
.\scripts\start.ps1
```

## Licensing

- **Source Code**: Licensed under the **MIT License** ([`LICENSE`](./LICENSE)).
- **Character Sprites (`web/sprites/crosspet/` / `packages/web/public/sprites/crosspet/`)**: Sourced from [`lokicorvus/crosspet`](https://github.com/lokicorvus/crosspet) and licensed separately under **CC BY-NC-SA 4.0** (attribution required, non-commercial use only, share-alike). See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
