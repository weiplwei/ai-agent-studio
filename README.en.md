# AI Agent Studio (Antigravity Edition)

[中文](./README.md)

A **2.5D isometric / Starlight Dollhouse** multi-agent virtual studio for Google Antigravity. Read-only, locally rendered, **zero extra model token cost**.

---

## Installation & Usage

### Option 1: Install from Plugin Marketplace (Recommended)

1. Open **AGY Market** in Antigravity, search for **`AI Agent Studio`**, and install (or paste `https://github.com/weiplwei/ai-agent-studio`).
2. Zero manual startup: opening a real task automatically expands the Aux Pane once per conversation (resident Sidecar) and exits cleanly when Antigravity closes.
3. Also accessible anytime from the Aux Pane `+` menu, `[AI Agent Studio](sidecar://antigravity-studio/studio/)`, or `http://127.0.0.1:4318`.

### Option 2: Install from Source / Standalone (Windows, Node.js ≥ 20)

```powershell
git clone https://github.com/weiplwei/ai-agent-studio.git
cd ai-agent-studio
.\scripts\install.ps1
.\scripts\install-antigravity-plugin.ps1   # Uninstall: .\scripts\uninstall-antigravity-plugin.ps1
```

For standalone browser mode without the plugin: `.\scripts\start.ps1` (`http://127.0.0.1:4318`) / `.\scripts\stop.ps1`.

---

## Key Features

- **Dual Scenes & 4-Area Dollhouse**: Switch between **2.5D Isometric** (2.7K illustrated or vector themes) and **Starlight Dollhouse** (`4F` Roof, `3F–1F` Main Studio, `B1` Club, `B2` Dorm) with day/night lighting, 4 weather modes, and zero character cloning.
- **Real Data, Zero Fabrication**: Read-only `transcript.jsonl` tailing, `hooks.json` events, and optional `ConversationService` RPCs; never fabricates progress, states, or tokens.
- **Visual Polish, Night Glass HUD & 8 Auto Festivals (v1.2.0)**: Soft offscreen edge feathering + floating-island shadow eliminate backdrop seams; night scenes automatically switch the HUD to translucent deep-indigo glass; auto-activates 8 Gregorian/Lunar festivals (New Year, Lunar New Year, Lantern, Dragon Boat, Mid-Autumn, Golden Week, Halloween, Christmas) with CrossPet festival sprites, sky decor, and instant preview (zero tokens); adds legible typography scale, high-contrast inverse-zoom room plaques, modal polish, and historical state consistency fixes.
- **Security & Data Reliability Hardening (v1.1.2)**: Enforces 256-bit local API tokens across all `/api/*`, hooks, and WebSocket connections; tightens CORS (drops `*.googleusercontent.com` and wildcard `localhost:*`); minimizes unauthenticated `/healthz`; caps SSE clients; stores plugin user data in `~/.gemini/antigravity/studio-data` with automatic one-time migration and `.bak`/`.corrupt` recovery; resolves `git` via absolute system path with `--no-textconv`; expands secret redaction for Stripe, `private_key_id`, and `.env` patterns.
- **CrossPet Set, Full Portraits, Lore & 8 Draggable Pets (v1.1.1)**: Includes all **27** `lokicorvus/crosspet` chibi outfits plus **19** HD full-body reference portraits in the employee profile drawer (with Portrait/Chibi toggle and full-size lightbox), full character lore & 6 alt-persona skins, 13 signature idle actions, 55 canon pair-chat banters, and 8 HD studio pets with cross-floor drag-and-drop and **12** synced souvenirs (`data/fun-stats.json`).
- **One-Click ZH/EN Switcher, Slim Plugin Rules & Hardened Host Shutdown (v1.1.1)**: Switch between **简体中文 / English** right from the top HUD (UI, canvas labels, persona cards, and 4,590+ upstream English lines & pair-chat dialogues); trimmed always-on plugin rule down to ~70 tokens; watches parent PID + `/healthz` for clean exit on Antigravity close and hands off stale host-bound versions cleanly on upgrade.
- **Idle Pacing & Utilities**: Drops to `15 FPS` after 5s idle and pauses rendering/polling while hidden; adds pulsing parent-child subagent links, active agent cycling (`F`), floor shortcuts, and PNG snapshot export (`📷`).
- **Isolated Demo Mode**: Preview animations safely without touching live data or persistence.

---

## Controls & Shortcuts

- **Mouse**: Drag idle staff or pets (drop onto left floor buttons to move across floors); drag blank space to pan, scroll to zoom.
- **Keys**: `F` cycle active agents · `R` reset view · Dollhouse floors: `4 / M / 3 / 2 / 1 / B / D`.
- **Dock**: Click `📷` to export a PNG snapshot; click pets or idle staff for treats, naps, or lounge antics.

---

## Security & Limits

- **Loopback & Redaction**: Binds `127.0.0.1` by default, enforces `X-Sidecar-Token` for cross-origin/WS requests, strips private `thinking` at the parser boundary, and redacts secrets/URIs/JWTs.
- **No Approval Bypass**: Alerts on pending prompts only; never auto-confirms native Antigravity dialogs.
- **Platform Limits**: Direct dispatch is disabled when `ANTIGRAVITY_LS_ADDRESS`/`CSRF_TOKEN` are absent; running host conversations cannot be cancelled externally; missing token fields display honestly as unavailable.

---

## Licensing

- **Source Code**: [MIT License](./LICENSE)
- **Character Sprites** (`crosspet`): From [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet), licensed separately under **CC BY-NC-SA 4.0** (non-commercial only). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
