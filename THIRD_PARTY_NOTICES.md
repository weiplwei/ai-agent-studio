# Third-Party Notices

## CrossPet Full Character Asset Pack (`packages/web/public/sprites/crosspet/`)

- **Source Project**: [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet)
- **Artwork License**: [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- **Full Original Notice**: See [`packages/web/public/sprites/crosspet/LICENSE.md`](packages/web/public/sprites/crosspet/LICENSE.md).

Includes the full upstream `characters/` directory (all 11 base AI characters, 16 alternate outfits / 27 playable sets, 27 `egg-*` crossover sets, and all pose `.webp` sprites).

### Character Attribution (per upstream `characters/LICENSE.md`)
- **Gemini (`gemini` / `gemini-magician` / `gemini-antigravity` / `gemini-navigator` / `gemini-winter`)**: Community Gemini-chan character design adapted by CrossPet; `gemini-antigravity` references the "Gemini 4 Carbon" design from Baidu Tieba `谷歌gemini吧` (author consented to non-commercial use); `gemini-winter` (and `egg-deepseek-winter`) community winter outfit adapted from `@Baizhi-Angelica` (`hagemi-pet-agy` #9/#18) and `@Gemini500` (`hagemi-pet-agy` #26), licensed under CC BY-NC-SA 4.0
- **Claude (`claude` / `claude-saint` / `claude-antlers`)**: Community character design adapted by CrossPet
- **DeepSeek (`deepseek` / `deepseek-hoodie` / `deepseek-knit` / `deepseek-pajamas` / `deepseek-winter` / `deepseek-gift`)**: Prototype 「溟月」 by **上善无形** (2025-06, CC BY-NC-SA 4.0); whale maid design by Bilibili **ZipZipPipe**
- **GPT (`gpt` / `gpt-astra` / `gpt-onesie` / `gpt-miracle`) / GLM / 千问 (`qwen` / `qwen-office`) / Kimi (`kimi` / `kimi-street`) / 豆包 (`doubao`) / MiniMax / 混元 (`hunyuan`) / Grok**: Original character designs by Bilibili **ZipZipPipe**, adapted and drawn by CrossPet (`kimi-street` street outfit references a viral internet meme of unknown author)

> **Non-Commercial & Share-Alike Notice**: Source code of AI Agent Studio is licensed under MIT, while the bundled CrossPet character sprite artwork, character persona definitions (`docs/prompts/台词/口吻表.md`), and per-character dialogue sets (`characters/*/character.json`, compiled into `packages/web/src/studio/crosspet-lore.generated.ts`) remain governed by **CC BY-NC-SA 4.0** (attribution required, non-commercial use only, derivatives shared under the same license).

## CrossPet Pair-Chat Dialogue Engine (`packages/web/src/studio/pair-chat.ts`)

- **Source Project**: [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet) (`app/web/pair-chat.js`)
- **Code License**: MIT License (Copyright (c) 2026 lokicorvus and CrossPet contributors)
- Adapted for local zero-token idle banter across all 11 base characters, 6 personality-changing skins, 3 crossover skin combos, and seasonal outfit compliments.

## CrossPet Full-Body Reference Portraits (`packages/web/public/sprites/portraits/`)

- **Source Project**: [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet) (unofficial community fan project)
  - 18 UR character & outfit portraits (`gpt`, `gpt-astra`, `gpt-onesie`, `claude`, `claude-saint`, `deepseek`, `deepseek-hoodie`, `deepseek-knit`, `deepseek-pajamas`, `deepseek-winter`, `gemini`, `gemini-magician`, `glm`, `qwen`, `grok`, `kimi`, `doubao`, `minimax`): sourced from upstream `art/抽卡/UR定妆/<id>.webp`
  - 1 Hunyuan full-body reference (`hunyuan.webp`): converted to WebP from upstream `art/任务/2026-12-25-混元-Q版试画/参考图/混元.png`
- **Community Character Design Attribution** (following upstream `characters/LICENSE.md`):
  - **DeepSeek**: Prototype 「溟月」 by **上善无形** (2025-06, CC BY-NC-SA 4.0); whale-maid design by Bilibili **ZipZipPipe**
  - **GPT / GLM / Qwen (千问) / Kimi / Doubao (豆包) / MiniMax / Hunyuan (混元) / Grok**: Original character designs by Bilibili **ZipZipPipe**, adapted for CrossPet
  - **Gemini / Claude**: Popular community Gemini-chan & Claude-chan character designs adapted by CrossPet
- **Non-Commercial & Takedown Notice**: These portraits are included strictly for **non-commercial** in-app staff profile display with attribution to CrossPet and the community creators above. Rights to third-party community designs remain with their respective original authors. If any original rights holder objects to inclusion, please open a GitHub issue and the corresponding artwork will be modified or removed promptly.
