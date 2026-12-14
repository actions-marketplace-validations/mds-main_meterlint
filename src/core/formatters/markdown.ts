import type { ScanResult, Severity } from '../types.js';

export const PR_COMMENT_MARKER = '<!-- meterlint-pr-comment -->';

function severityEmoji(severity: Severity): string {
  switch (severity) {
    case 'critical':
      return 'CRITICAL';
    case 'high':
      return 'HIGH';
    case 'medium':
      return 'MEDIUM';
    case 'low':
      return 'LOW';
  }
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function formatMarkdown(result: ScanResult): string {
  const { summary, findings } = result;
  const lines: string[] = [
    PR_COMMENT_MARKER,
    `### meterlint Bill-Risk Report — Score: **${summary.score}/100**`,
    '',
    `Scanned **${summary.filesScanned}** files in **${result.durationMs}ms** · ` +
      `**${summary.bySeverity.critical}** critical · ` +
      `**${summary.bySeverity.high}** high · ` +
      `**${summary.bySeverity.medium}** medium · ` +
      `**${summary.bySeverity.low}** low`,
    '',
  ];

  if (findings.length === 0) {
    lines.push('No metered bill-bomb or Denial-of-Wallet risks detected.');
    return lines.join('\n');
  }

  lines.push('| Severity | Rule | Location | Finding |');
  lines.push('| --- | --- | --- | --- |');
  for (const f of findings.slice(0, 50)) {
    lines.push(
      `| **${severityEmoji(f.severity)}** | \`${f.ruleId}\` | \`${escapeCell(f.file)}:${f.line}\` | ${escapeCell(f.message)} |`,
    );
  }

  if (findings.length > 50) {
    lines.push('');
    lines.push(`_Showing first 50 of ${findings.length} findings._`);
  }

  lines.push('');
  lines.push('<details><summary>Remediation tips</summary>');
  lines.push('');
  const seen = new Set<string>();
  for (const f of findings) {
    if (seen.has(f.ruleId)) continue;
    seen.add(f.ruleId);
    lines.push(`- **\`${f.ruleId}\`**: ${f.fix}`);
  }
  lines.push('');
  lines.push('</details>');

  return lines.join('\n');
}
