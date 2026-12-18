import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORLD_BOUNDS } from '../packages/web/src/studio/iso-map.js';
import { BACKDROP_BOUNDS } from '../packages/web/src/studio/studio-backdrop.js';

describe('Illustrated 2.5D Studio Backdrops', () => {
  it('bundles lightweight valid WebP backdrops for all 3 studio themes', () => {
    const dir = path.resolve(process.cwd(), 'packages', 'web', 'public', 'studio-bg');
    for (const theme of ['warm_oak', 'mint_studio', 'sunset_loft'] as const) {
      const file = path.join(dir, `${theme}.webp`);
      expect(fs.existsSync(file), `${theme}.webp missing`).toBe(true);
      const buf = fs.readFileSync(file);
      expect(buf.length, `${theme}.webp too small`).toBeGreaterThan(20_000);
      expect(buf.length, `${theme}.webp exceeds 2.5 MB`).toBeLessThan(2_500_000);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      if (buf.subarray(12, 16).toString('ascii') === 'VP8X') {
        const width = 1 + buf.readUIntLE(24, 3);
        const height = 1 + buf.readUIntLE(27, 3);
        expect(width, `${theme}.webp should be HD >= 2000px`).toBeGreaterThanOrEqual(2000);
        expect(height).toBeGreaterThanOrEqual(1125);
      }
    }
  });

  it('aligns BACKDROP_BOUNDS cleanly with WORLD_BOUNDS in exact 16:9 aspect ratio', () => {
    expect(BACKDROP_BOUNDS.x).toBeLessThanOrEqual(WORLD_BOUNDS.minX);
    expect(BACKDROP_BOUNDS.y).toBeLessThanOrEqual(WORLD_BOUNDS.minY);
    expect(BACKDROP_BOUNDS.x + BACKDROP_BOUNDS.width).toBeGreaterThanOrEqual(WORLD_BOUNDS.maxX);
    expect(BACKDROP_BOUNDS.y + BACKDROP_BOUNDS.height).toBeGreaterThanOrEqual(WORLD_BOUNDS.maxY);

    const ratio = BACKDROP_BOUNDS.width / BACKDROP_BOUNDS.height;
    expect(Math.abs(ratio - 16 / 9)).toBeLessThan(0.01);
  });

  it('exposes studio_get_backdrop with strict theme allowlist in MCP server', () => {
    const mcpSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'packages', 'mcp-app', 'src', 'mcp-server.ts'),
      'utf8',
    );
    expect(mcpSrc).toContain('studio_get_backdrop');
    expect(mcpSrc).toContain("'warm_oak'");
    expect(mcpSrc).toContain("'mint_studio'");
    expect(mcpSrc).toContain("'sunset_loft'");
    expect(mcpSrc).toContain("'dollhouse_day'");
    expect(mcpSrc).toContain("'dollhouse_night'");
  });
});
