import type { IgnoreDirective } from '../types.js';

export interface CronEntry {
  schedule: string;
  line: number;
  source: string;
}

/**
 * Estimates the minimum interval in minutes between consecutive executions
 * of a standard 5-field cron expression (`min hour dom mon dow`).
 * Returns null if the expression cannot be parsed cleanly.
 */
export function getCronMinIntervalMinutes(expr: string): number | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;

  const [minuteField, hourField] = parts;
  if (!minuteField || !hourField) return null;

  // Every minute: `* * * * *` or `*/1 * * * *`
  if (minuteField === '*' || minuteField === '*/1') {
    return 1;
  }

  // Step minutes: `*/N * * * *`
  const stepMatch = /^\*\/(\d+)$/.exec(minuteField);
  if (stepMatch) {
    const n = Number(stepMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  // Comma-separated minutes within every hour: `0,5,10 * * * *`
  if (hourField === '*' && /^[\d,]+$/.test(minuteField)) {
    const mins = minuteField
      .split(',')
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 59)
      .sort((a, b) => a - b);
    if (mins.length >= 2) {
      let minGap = 60;
      for (let i = 1; i < mins.length; i++) {
        minGap = Math.min(minGap, mins[i]! - mins[i - 1]!);
      }
      // Wrap-around gap across hour boundary
      minGap = Math.min(minGap, 60 - mins[mins.length - 1]! + mins[0]!);
      return minGap;
    }
    if (mins.length === 1) return 60;
  }

  // Hourly or less frequent
  return 60;
}

/**
 * Extracts cron schedules from vercel.json, wrangler.toml, or netlify.toml
 * with exact 1-based line numbers.
 */
export function extractCronEntries(filePath: string, content: string): CronEntry[] {
  const entries: CronEntry[] = [];
  const lower = filePath.toLowerCase();
  const lines = content.split(/\r?\n/);

  if (lower.endsWith('vercel.json')) {
    for (let i = 0; i < lines.length; i++) {
      const match = /"schedule"\s*:\s*"([^"]+)"/.exec(lines[i]!);
      if (match?.[1]) {
        entries.push({ schedule: match[1], line: i + 1, source: 'vercel.json' });
      }
    }
    return entries;
  }

  if (lower.endsWith('wrangler.toml') || lower.endsWith('wrangler.jsonc') || lower.endsWith('wrangler.json')) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (/^\s*#/.test(line)) continue;
      // Match crons = ["* * * * *", "*/5 * * * *"]
      if (/\bcrons\b/.test(line)) {
        const quoted = line.matchAll(/["']([^"']+)["']/g);
        for (const m of quoted) {
          if (m[1] && m[1].trim().split(/\s+/).length === 5) {
            entries.push({ schedule: m[1].trim(), line: i + 1, source: 'wrangler' });
          }
        }
      }
    }
    return entries;
  }

  if (lower.endsWith('netlify.toml')) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (/^\s*#/.test(line)) continue;
      const match = /\bschedule\s*=\s*["']([^"']+)["']/.exec(line);
      if (match?.[1]) {
        entries.push({ schedule: match[1].trim(), line: i + 1, source: 'netlify.toml' });
      }
    }
    return entries;
  }

  return entries;
}

/**
 * Strips SQL line (`--`) and block (`/* ... *\/`) comments while preserving newlines,
 * and extracts `meterlint-ignore` directives from SQL comments.
 */
export function stripSqlComments(sql: string): {
  cleaned: string;
  ignores: IgnoreDirective[];
} {
  const ignores: IgnoreDirective[] = [];
  const out: string[] = [];
  let i = 0;
  let line = 1;

  while (i < sql.length) {
    const ch = sql[i]!;
    const next = sql[i + 1] ?? '';

    if (ch === '-' && next === '-') {
      const start = i;
      while (i < sql.length && sql[i] !== '\n') i++;
      const comment = sql.slice(start, i);
      const match = /meterlint-ignore(?:-next-line)?(?:\s+([^\n]+))?/i.exec(comment);
      if (match) {
        const raw = match[1]?.split(':')[0]?.trim() ?? '';
        const rules = raw
          ? raw
              .split(/[\s,]+/)
              .map((r) => r.trim())
              .filter((r) => r.includes('/'))
          : [];
        ignores.push({ line, fileLevel: false, rules });
      }
      out.push(' ');
      continue;
    }

    if (ch === '/' && next === '*') {
      const startLine = line;
      const start = i;
      i += 2;
      while (i < sql.length) {
        if (sql[i] === '*' && sql[i + 1] === '/') {
          i += 2;
          break;
        }
        if (sql[i] === '\n') {
          line++;
          out.push('\n');
        }
        i++;
      }
      const comment = sql.slice(start, i);
      const match = /meterlint-ignore(?:-next-line)?(?:\s+([^\n*]+))?/i.exec(comment);
      if (match) {
        const raw = match[1]?.split(':')[0]?.trim() ?? '';
        const rules = raw
          ? raw
              .split(/[\s,]+/)
              .map((r) => r.trim())
              .filter((r) => r.includes('/'))
          : [];
        ignores.push({ line: startLine, fileLevel: false, rules });
      }
      out.push(' ');
      continue;
    }

    if (ch === '\n') line++;
    out.push(ch);
    i++;
  }

  return { cleaned: out.join(''), ignores };
}
