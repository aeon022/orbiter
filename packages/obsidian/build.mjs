import { build } from 'esbuild';
import { builtinModules } from 'node:module';

await build({
  entryPoints: ['src/main.ts'], outfile: 'main.js', bundle: true, format: 'cjs', platform: 'node', target: 'es2022',
  external: ['obsidian', 'electron', ...builtinModules], minify: true, legalComments: 'linked', logLevel: 'info',
});
