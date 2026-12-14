import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

describe('Zero-dependency & browser-safety invariants', () => {
  it('package.json has zero runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
    expect(Object.keys(pkg.dependencies ?? {})).toHaveLength(0);
  });

  it('browser-safe core bundle contains zero node:* imports', () => {
    const coreBundle = readFileSync(resolve(ROOT, 'dist/core.mjs'), 'utf8');
    expect(coreBundle).not.toMatch(/from\s+["']node:/);
    expect(coreBundle).not.toMatch(/require\(["']node:/);

    const browserBundle = readFileSync(resolve(ROOT, 'docs/meterlint.browser.mjs'), 'utf8');
    expect(browserBundle).not.toMatch(/from\s+["']node:/);
  });

  it('CLI and GitHub Action bundles contain zero external non-node imports', () => {
    for (const rel of ['dist/cli.mjs', 'dist/action.mjs']) {
      const bundle = readFileSync(resolve(ROOT, rel), 'utf8');
      const imports = [...bundle.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]!);
      for (const spec of imports) {
        expect(spec.startsWith('node:')).toBe(true);
      }
    }
  });
});
