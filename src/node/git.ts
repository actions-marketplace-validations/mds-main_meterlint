import { execFileSync } from 'node:child_process';

const SAFE_GIT_REF = /^[a-zA-Z0-9._/@~^-]+$/;

export function getChangedFiles(rootDir: string, baseRef?: string): Set<string> {
  if (baseRef && !SAFE_GIT_REF.test(baseRef)) {
    throw new Error(`Invalid git ref: "${baseRef}"`);
  }

  const changed = new Set<string>();

  const runGit = (args: string[]): string => {
    try {
      return execFileSync('git', args, {
        cwd: rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      return '';
    }
  };

  if (baseRef) {
    const out = runGit(['diff', '--name-only', '--diff-filter=ACMRT', `${baseRef}...HEAD`]);
    for (const line of out.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed) changed.add(trimmed);
    }
  } else {
    // Working tree + staged + untracked files
    const unstaged = runGit(['diff', '--name-only', '--diff-filter=ACMRT']);
    const staged = runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMRT']);
    const untracked = runGit(['ls-files', '--others', '--exclude-standard']);
    for (const block of [unstaged, staged, untracked]) {
      for (const line of block.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) changed.add(trimmed);
      }
    }
  }

  return changed;
}
