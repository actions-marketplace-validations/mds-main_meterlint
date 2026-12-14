import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const distDir = resolve(root, 'dist');
const docsDir = resolve(root, 'docs');

mkdirSync(distDir, { recursive: true });
mkdirSync(docsDir, { recursive: true });

const commonNodeOptions = {
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  sourcemap: false,
  minify: false,
  legalComments: 'none',
};

// 1. CLI binary (Node 20+, zero external deps)
await build({
  ...commonNodeOptions,
  entryPoints: [resolve(root, 'src/cli.ts')],
  outfile: resolve(distDir, 'cli.mjs'),
  banner: {
    js: '#!/usr/bin/env node',
  },
});
chmodSync(resolve(distDir, 'cli.mjs'), 0o755);

// 2. Full Node programmatic library
await build({
  ...commonNodeOptions,
  entryPoints: [resolve(root, 'src/index.ts')],
  outfile: resolve(distDir, 'index.mjs'),
});

// 3. Browser/Edge-safe core library (strictly browser platform, zero node:* imports)
await build({
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  sourcemap: false,
  minify: false,
  legalComments: 'none',
  entryPoints: [resolve(root, 'src/core/index.ts')],
  outfile: resolve(distDir, 'core.mjs'),
});

// 4. GitHub Action bundle (Node 20+, self-contained, zero runtime deps)
await build({
  ...commonNodeOptions,
  entryPoints: [resolve(root, 'src/action.ts')],
  outfile: resolve(distDir, 'action.mjs'),
  minify: true,
});

// 5. GitHub Pages interactive playground browser bundle
await build({
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  sourcemap: false,
  minify: true,
  legalComments: 'none',
  entryPoints: [resolve(root, 'src/core/index.ts')],
  outfile: resolve(docsDir, 'meterlint.browser.mjs'),
});

// 6. Emit TypeScript declarations into dist/types and create root .d.ts re-exports
execFileSync('npx', ['tsc', '--emitDeclarationOnly'], {
  cwd: root,
  stdio: 'inherit',
});

writeFileSync(
  resolve(distDir, 'index.d.ts'),
  "export * from './types/index.js';\n",
  'utf8',
);
writeFileSync(
  resolve(distDir, 'core.d.ts'),
  "export * from './types/core/index.js';\n",
  'utf8',
);

console.log('Built meterlint bundles (cli, index, core, action, playground) and declarations.');
