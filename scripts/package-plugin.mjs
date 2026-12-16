import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const rootDir = path.resolve(import.meta.dirname, '..');
const pluginSrcDir = path.join(rootDir, 'plugin', 'antigravity-studio');
const distPluginDir = path.join(rootDir, 'dist-plugin');
const distReleaseDir = path.join(rootDir, 'dist-release');
const tarballPath = path.join(distReleaseDir, 'antigravity-studio.tar.gz');

const webDistDir = path.join(rootDir, 'packages', 'web', 'dist');
const webSingleHtml = path.join(rootDir, 'packages', 'web', 'dist-single', 'index.html');

if (!fs.existsSync(path.join(webDistDir, 'index.html')) || !fs.existsSync(webSingleHtml)) {
  throw new Error('Missing web build artifacts. Run `npm run build` before `npm run package:plugin`.');
}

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
    target: 'node22',
    banner: { js: esmCreateRequireBanner },
    logLevel: 'warning',
  }),
  build({
    entryPoints: [path.join(rootDir, 'packages', 'server', 'src', 'sidecar-entry.ts')],
    outfile: path.join(distPluginDir, 'sidecars', 'studio', 'main.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    banner: { js: esmCreateRequireBanner },
    logLevel: 'warning',
  }),
  build({
    entryPoints: [path.join(rootDir, 'packages', 'mcp-app', 'src', 'mcp-server.ts')],
    outfile: path.join(distPluginDir, 'dist', 'mcp-server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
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
