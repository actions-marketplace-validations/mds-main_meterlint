import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  formatJson,
  formatMarkdown,
  formatPretty,
  formatSarif,
  METERLINT_VERSION,
  rules,
  scanDirectory,
  shouldFail,
  STARTER_CONFIG,
  type Severity,
} from './index.js';

const HELP_TEXT = `
meterlint v${METERLINT_VERSION} — Catch serverless, database, and AI bill-bombs before you deploy.

Usage:
  meterlint [directory] [options]

Options:
  -f, --format <fmt>    Output format: pretty | json | markdown | sarif (default: pretty)
  -o, --output <file>   Write output to a file instead of stdout
      --fail-on <sev>   Exit 1 if findings >= severity: critical | high | medium | low | none (default: high)
      --changed         Scan only git-modified / untracked files (or diff vs --base)
      --base <ref>      Git base ref for --changed (e.g. origin/main)
  -c, --config <file>   Path to .meterlint.json config file
      --list-rules      Print all built-in rules and exit
      --init            Create a starter .meterlint.json in the target directory
      --no-color        Disable ANSI colors in pretty output
  -v, --version         Print version and exit
  -h, --help            Show this help message
`.trim();

const VALID_FORMATS = new Set(['pretty', 'json', 'markdown', 'sarif']);
const VALID_FAIL_ON = new Set(['critical', 'high', 'medium', 'low', 'none']);

async function main(): Promise<void> {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        format: { type: 'string', short: 'f', default: 'pretty' },
        output: { type: 'string', short: 'o' },
        'fail-on': { type: 'string' },
        changed: { type: 'boolean', default: false },
        base: { type: 'string' },
        config: { type: 'string', short: 'c' },
        'list-rules': { type: 'boolean', default: false },
        init: { type: 'boolean', default: false },
        'no-color': { type: 'boolean', default: false },
        version: { type: 'boolean', short: 'v', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (err) {
    console.error(`meterlint: ${err instanceof Error ? err.message : String(err)}`);
    console.error('Run `meterlint --help` for usage.');
    process.exit(2);
  }

  const opts = parsed.values;
  const targetDir = resolve(parsed.positionals[0] ?? '.');

  if (opts.help) {
    console.log(HELP_TEXT);
    return;
  }

  if (opts.version) {
    console.log(METERLINT_VERSION);
    return;
  }

  if (opts['list-rules']) {
    for (const r of rules) {
      console.log(
        `${r.defaultSeverity.toUpperCase().padEnd(8)}  ${r.id.padEnd(42)}  ${r.title}`,
      );
    }
    return;
  }

  if (opts.init) {
    const outPath = resolve(targetDir, '.meterlint.json');
    await writeFile(outPath, `${STARTER_CONFIG}\n`, 'utf8');
    console.log(`Created ${outPath}`);
    return;
  }

  const format = opts.format ?? 'pretty';
  if (!VALID_FORMATS.has(format)) {
    console.error(`meterlint: invalid --format "${format}". Expected pretty | json | markdown | sarif.`);
    process.exit(2);
  }

  const failOnArg = opts['fail-on'];
  if (failOnArg && !VALID_FAIL_ON.has(failOnArg)) {
    console.error(
      `meterlint: invalid --fail-on "${failOnArg}". Expected critical | high | medium | low | none.`,
    );
    process.exit(2);
  }

  const result = await scanDirectory(targetDir, {
    ...(opts.config ? { configPath: opts.config } : {}),
    changedOnly: Boolean(opts.changed),
    ...(opts.base ? { baseRef: opts.base } : {}),
    ...(failOnArg ? { config: { failOn: failOnArg as Severity | 'none' } } : {}),
  });

  const useColor =
    !opts['no-color'] && !process.env.NO_COLOR && Boolean(process.stdout.isTTY);

  let rendered: string;
  switch (format) {
    case 'json':
      rendered = formatJson(result);
      break;
    case 'markdown':
      rendered = formatMarkdown(result);
      break;
    case 'sarif':
      rendered = formatSarif(result);
      break;
    default:
      rendered = formatPretty(result, { color: useColor });
      break;
  }

  if (opts.output) {
    await writeFile(resolve(opts.output), rendered, 'utf8');
  } else {
    process.stdout.write(rendered.endsWith('\n') ? rendered : `${rendered}\n`);
  }

  const effectiveFailOn = (failOnArg as Severity | 'none' | undefined) ?? 'high';
  if (shouldFail(result, effectiveFailOn)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`meterlint: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
});
