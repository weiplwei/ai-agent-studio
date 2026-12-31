import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginSrcDir = path.join(rootDir, 'plugin', 'antigravity-studio');
const distPluginDir = path.join(rootDir, 'dist-plugin');
const distReleaseDir = path.join(rootDir, 'dist-release');
const tarballPath = path.join(distReleaseDir, 'antigravity-studio.tar.gz');

const webDistDir = path.join(rootDir, 'packages', 'web', 'dist');
const webSingleHtml = path.join(rootDir, 'packages', 'web', 'dist-single', 'index.html');

if (!fs.existsSync(path.join(webDistDir, 'index.html')) || !fs.existsSync(webSingleHtml)) {
  throw new Error('Missing web build artifacts. Run `npm run build` before `npm run package:plugin`.');
}

const REQUIRED_BACKDROPS = [
  'warm_oak',
  'mint_studio',
  'sunset_loft',
  'dollhouse_day',
  'dollhouse_night',
  'dollhouse_club_day',
  'dollhouse_club_night',
  'dollhouse_roof_day',
  'dollhouse_roof_night',
  'dollhouse_dorm_day',
  'dollhouse_dorm_night',
];
const REQUIRED_PETS = [
  'shiba',
  'husky',
  'golden',
  'ragdoll',
  'calico',
  'british_blue',
  'orange_tabby',
  'penguin',
];
const REQUIRED_PORTRAITS = [
  'gpt',
  'gpt-astra',
  'gpt-onesie',
  'claude',
  'claude-saint',
  'deepseek',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'gemini',
  'gemini-magician',
  'glm',
  'qwen',
  'grok',
  'kimi',
  'doubao',
  'minimax',
  'hunyuan',
];
for (const theme of REQUIRED_BACKDROPS) {
  const f = path.join(webDistDir, 'studio-bg', `${theme}.webp`);
  if (!fs.existsSync(f)) {
    throw new Error(`Missing required backdrop asset in web dist: ${f}. Run \`npm run build\` first.`);
  }
}
for (const pet of REQUIRED_PETS) {
  const f = path.join(webDistDir, 'sprites', 'pets', `${pet}.webp`);
  if (!fs.existsSync(f)) {
    throw new Error(`Missing required pet sprite asset in web dist: ${f}. Run \`npm run build\` first.`);
  }
}
for (const portrait of REQUIRED_PORTRAITS) {
  const f = path.join(webDistDir, 'sprites', 'portraits', `${portrait}.webp`);
  if (!fs.existsSync(f)) {
    throw new Error(`Missing required portrait asset in web dist: ${f}. Run \`npm run build\` first.`);
  }
}

const ACTIVE_CROSSPET_DIRS = new Set([
  'gemini',
  'gemini-magician',
  'gemini-antigravity',
  'gemini-navigator',
  'gemini-winter',
  'claude',
  'claude-saint',
  'claude-antlers',
  'deepseek',
  'deepseek-hoodie',
  'deepseek-knit',
  'deepseek-pajamas',
  'deepseek-winter',
  'deepseek-gift',
  'gpt',
  'gpt-astra',
  'gpt-onesie',
  'gpt-miracle',
  'kimi',
  'kimi-street',
  'grok',
  'glm',
  'doubao',
  'qwen',
  'qwen-office',
  'minimax',
  'hunyuan',
]);
const ACTIVE_CROSSPET_POSES = new Set([
  'idle',
  'idle-blink',
  'idle-2',
  'writing',
  'reading',
  'reading-2',
  'searching',
  'running',
  'thinking',
  'delegating',
  'asking',
  'oops',
  'happy',
  'happy-2',
  'sleeping',
  'sleeping-2',
  'bye',
  'yawn',
  'drink',
  'stretch',
  'hum',
  'edge_left_peek',
  'edge_right_peek',
  'surprised',
  'roll_call',
  'dizzy',
  'sulk',
  'puffed',
  'annoyed',
  'swamped_left',
  'swamped_right',
  'redhot',
  'pat',
  'pat-2',
  'coaxed',
  'forgiven',
  'sorry',
  'proud',
  'float',
  'listening',
  'clawd',
  'eat',
  'slack',
  'swim',
  'conduct',
  'factcheck',
  'sass',
  'masked',
  'soldout',
  'starspin',
  'gift',
  'filming',
  'penguin_scarf',
  'fest_newyear',
  'fest_spring',
  'fest_lantern',
  'fest_dragonboat',
  'fest_midautumn',
  'fest_national',
  'fest_halloween',
  'fest_christmas',
]);

fs.rmSync(distPluginDir, { recursive: true, force: true });
fs.mkdirSync(distPluginDir, { recursive: true });
fs.mkdirSync(distReleaseDir, { recursive: true });

const esmCreateRequireBanner =
  "import { createRequire as __bundledCreateRequire } from 'node:module'; const require = __bundledCreateRequire(import.meta.url);";

console.log('[package:plugin] Bundling self-contained server, sidecar, and MCP server with esbuild...');

await Promise.all([
  build({
    entryPoints: [path.join(rootDir, 'packages', 'server', 'src', 'cli.ts')],
    outfile: path.join(distPluginDir, 'dist', 'server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    banner: { js: esmCreateRequireBanner },
    logLevel: 'warning',
  }),
  build({
    entryPoints: [path.join(rootDir, 'packages', 'server', 'src', 'sidecar-entry.ts')],
    outfile: path.join(distPluginDir, 'sidecars', 'studio', 'main.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    banner: { js: esmCreateRequireBanner },
    logLevel: 'warning',
  }),
  build({
    entryPoints: [path.join(rootDir, 'packages', 'mcp-app', 'src', 'mcp-server.ts')],
    outfile: path.join(distPluginDir, 'dist', 'mcp-server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    banner: { js: esmCreateRequireBanner },
    logLevel: 'warning',
  }),
]);

console.log('[package:plugin] Copying plugin manifests, docs, config, and full web + CrossPet assets...');

const copyDirDereferenced = (src, dest) => {
  fs.cpSync(src, dest, { recursive: true, force: true, dereference: true });
};

copyDirDereferenced(pluginSrcDir, distPluginDir);
// Remove repo-only helper if present
fs.rmSync(path.join(distPluginDir, 'hooks', 'studio-paths.json'), { force: true });

for (const docFile of ['README.md', 'README.en.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  const src = path.join(rootDir, docFile);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distPluginDir, docFile));
  }
}

copyDirDereferenced(path.join(rootDir, 'config'), path.join(distPluginDir, 'config'));
copyDirDereferenced(webDistDir, path.join(distPluginDir, 'web'));

// Prune unreferenced CrossPet directories (e.g. egg-*) and unused pose files inside the release bundle only
// while preserving LICENSE.md (CC BY-NC-SA 4.0) and leaving source assets untouched in git.
const bundledCrosspetDir = path.join(distPluginDir, 'web', 'sprites', 'crosspet');
let prunedFiles = 0;
let prunedDirs = 0;
if (fs.existsSync(bundledCrosspetDir)) {
  for (const entry of fs.readdirSync(bundledCrosspetDir, { withFileTypes: true })) {
    const entryPath = path.join(bundledCrosspetDir, entry.name);
    if (entry.isDirectory()) {
      if (!ACTIVE_CROSSPET_DIRS.has(entry.name)) {
        fs.rmSync(entryPath, { recursive: true, force: true });
        prunedDirs += 1;
        continue;
      }
      for (const file of fs.readdirSync(entryPath, { withFileTypes: true })) {
        if (!file.isFile()) continue;
        const ext = path.extname(file.name).toLowerCase();
        const base = path.basename(file.name, ext);
        if (ext !== '.webp' || !ACTIVE_CROSSPET_POSES.has(base)) {
          fs.rmSync(path.join(entryPath, file.name), { force: true });
          prunedFiles += 1;
        }
      }
    }
  }
}
console.log(`[package:plugin] Pruned ${prunedDirs} unused CrossPet dirs and ${prunedFiles} unused pose/meta files (LICENSE.md preserved).`);
fs.mkdirSync(path.join(distPluginDir, 'web', 'dist-single'), { recursive: true });
fs.copyFileSync(webSingleHtml, path.join(distPluginDir, 'web', 'dist-single', 'index.html'));
// Static self-contained view entrypoint inside sidecars/studio/ for SafeContentFrame & AGY Market validation
const sidecarSingleHtml = fs
  .readFileSync(webSingleHtml, 'utf8')
  .replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'))?/gi, '');
fs.writeFileSync(path.join(distPluginDir, 'sidecars', 'studio', 'index.html'), sidecarSingleHtml, 'utf8');

console.log('[package:plugin] Creating antigravity-studio.tar.gz...');
fs.rmSync(tarballPath, { force: true });
execFileSync('tar', ['-czf', tarballPath, '-C', distPluginDir, '.'], { stdio: 'inherit' });

const stat = fs.statSync(tarballPath);
console.log(`[package:plugin] Done: ${tarballPath} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
