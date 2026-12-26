# AI Agent Studio (Antigravity Edition)

A living **2.5D isometric multi-agent virtual studio** for Google Antigravity — complete with a native Sidecar panel (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`), MCP App (`open_studio`), and lifecycle hooks that start with your tasks and exit automatically when Antigravity closes.

- **Zero Fabrication & Zero Extra Token Cost**: Driven strictly by read-only local `transcript.jsonl` tailing, official `hooks.json` events, and optional `ConversationService` RPCs. Private `thinking` fields are stripped at the parser boundary and sensitive credentials are automatically redacted.
- **2.5D Cozy Studio & 4-Area Starlight Dollhouse**: Toggle between **2.5D Isometric** (2.7K illustrated backdrops or classic vector themes across 12 rooms) and the **Starlight Dollhouse** (`4F` Roof Garden, `3F–1F` Main Studio, `B1` Recreation Club, `B2` Starlight Dorm with bedtime napping, wardrobe mirror, and souvenir cabinet). Features 8 HD studio pets; both idle staff and all 8 pets support grab-and-drop relocation across rooms and floors with zero character cloning, shake-dizzy feedback, species-specific treats, companion easter eggs, and live-only local placement persistence.
- **Lounge Antics Theater & Cross-Client Souvenirs**: Trigger bonk, supervisor whip, noodle dance, coax, and megaphone rally scenes (optionally reading local stickers from `~/Pictures/AI Agent` strictly read-only). All 12 souvenir badges (including `pet_carrier` and `pet_feeder`) and lounge stats persist to `data/fun-stats.json` (synced across Sidecar, MCP App, and Browser, preserved across upgrades, and isolated from Demo Mode).
- **Idle Pacing & Productivity Polish (v1.0.10)**: Automatically lowers canvas & CSS animation refresh to 15 FPS after 5s without local input and pauses rendering/polling while hidden, with time-accurate weather and confetti stepping. Adds pulsing real parent-child subagent collaboration arcs, one-click active agent cycling (`F`), floor shortcuts (`R`, `4/3/2/1/B/D/M`), and one-click PNG snapshot export (`📷`).
- **Hardened Security, Task Lifecycle & Accurate Monitoring (v1.0.8)**: Loopback-only host enforcement, strict cross-origin `X-Sidecar-Token` & WebSocket verification, no CORS headers on HTML entrypoints, expanded secret redaction (JWTs, credentialed URIs, provider prefixes, and parser-boundary `thinking` stripping), dispatched task lifecycle sync with dependencies & retry auto-escalation, cumulative session token accounting + latest context window display, staged + unstaged Git diff inspection with refresh, timeline severity/keyword filters, and passive concurrent file-conflict alerts.
- **CrossPet Character Pack (CC BY-NC-SA 4.0)**: Ships with the full `lokicorvus/crosspet` character sprite set (`Gemini` as executive second-in-command right below the Boss, plus `GPT`, `Claude`, `DeepSeek`, `Grok`, `Qwen`, `GLM`, `Doubao`, `Kimi`, and `MiniMax` assigned by Artificial Analysis capability profiles) with live outfit switching and a built-in vector chibi fallback.

## Installation & Usage

### Option 1: Install as an Antigravity Plugin (Recommended)
1. Install via **AGY Market** (search `AI Agent Studio`) or run `.\scripts\install-antigravity-plugin.ps1` on Windows.
2. Starting a coding, debugging, research, or multi-step task automatically opens the **AI Agent Studio** Aux Pane once per conversation via `open_studio` (native Sidecar keeps `restart_policy: "always"`). You can also open it anytime from the Aux Pane `+` menu or via `[AI Agent Studio](sidecar://antigravity-studio/studio/)`.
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
