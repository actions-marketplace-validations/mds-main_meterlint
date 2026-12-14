import type { ScanResult, Severity } from '../types.js';

export interface PrettyOptions {
  color?: boolean;
}

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  magenta: '\x1b[35m',
};

function severityBadge(severity: Severity, color: boolean): string {
  const label = severity.toUpperCase().padEnd(8);
  if (!color) return `[${label.trim()}]`;
  switch (severity) {
    case 'critical':
      return `${ANSI.bold}${ANSI.red}${label}${ANSI.reset}`;
    case 'high':
      return `${ANSI.bold}${ANSI.magenta}${label}${ANSI.reset}`;
    case 'medium':
      return `${ANSI.yellow}${label}${ANSI.reset}`;
    case 'low':
      return `${ANSI.cyan}${label}${ANSI.reset}`;
  }
}

export function formatPretty(result: ScanResult, options?: PrettyOptions): string {
  const color = options?.color ?? true;
  const c = (code: string, text: string): string => (color ? `${code}${text}${ANSI.reset}` : text);
  const lines: string[] = [];

  lines.push('');
  lines.push(
    `${c(ANSI.bold, 'meterlint')} ${c(ANSI.dim, `v${result.version}`)}  ${c(
      ANSI.dim,
      `scanned ${result.summary.filesScanned} files in ${result.durationMs}ms`,
    )}`,
  );

  const scoreColor =
    result.summary.score >= 85 ? ANSI.green : result.summary.score >= 60 ? ANSI.yellow : ANSI.red;
  lines.push(
    `Bill-Risk Score: ${c(ANSI.bold + scoreColor, `${result.summary.score}/100`)}  ` +
      `(${result.summary.bySeverity.critical} critical, ${result.summary.bySeverity.high} high, ` +
      `${result.summary.bySeverity.medium} medium, ${result.summary.bySeverity.low} low)`,
  );
  lines.push('');

  if (result.findings.length === 0) {
    lines.push(c(ANSI.green, 'No metered bill-bomb or Denial-of-Wallet risks detected.'));
    lines.push('');
    return lines.join('\n');
  }

  for (const f of result.findings) {
    const loc = `${f.file}:${f.line}:${f.column}`;
    lines.push(`${severityBadge(f.severity, color)}  ${c(ANSI.bold, f.ruleId)}  ${c(ANSI.cyan, loc)}`);
    lines.push(`  ${f.message}`);
    if (f.snippet) {
      lines.push(`  ${c(ANSI.dim, `> ${f.snippet.slice(0, 120)}`)}`);
    }
    lines.push(`  ${c(ANSI.dim, 'Impact:')} ${f.costImpact}`);
    lines.push(`  ${c(ANSI.green, 'Fix:')}    ${f.fix}`);
    lines.push('');
  }

  return lines.join('\n');
}
