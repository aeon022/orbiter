import { build } from 'esbuild';
import { builtinModules } from 'node:module';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
await build({
  absWorkingDir: here, entryPoints: ['src/main.ts'], outfile: 'main.js', bundle: true, format: 'cjs', platform: 'node', target: 'es2022',
  external: ['obsidian', 'electron', ...builtinModules], minify: true, logLevel: 'info',
  // bundles citation-js (MIT) and citeproc-js (CPAL or AGPL, used under AGPL), hence the plugin's licence
  banner: { js: '/*! Orbiter for Obsidian. AGPL-3.0-or-later, source: https://github.com/aeon022/orbiter/tree/main/packages/obsidian */' },
});

// the admin offers these files for download, so ship them inside its package
const out = new URL('../admin/obsidian/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const file of ['main.js', 'manifest.json', 'LICENSE']) copyFileSync(new URL(file, import.meta.url), new URL(file, out));
