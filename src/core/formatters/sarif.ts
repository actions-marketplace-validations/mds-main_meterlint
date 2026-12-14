import { ALL_RULES } from '../rules/index.js';
import type { ScanResult, Severity } from '../types.js';

function toSarifLevel(severity: Severity): 'error' | 'warning' | 'note' {
  if (severity === 'critical' || severity === 'high') return 'error';
  if (severity === 'medium') return 'warning';
  return 'note';
}

function toSecurityScore(severity: Severity): string {
  switch (severity) {
    case 'critical':
      return '9.0';
    case 'high':
      return '7.5';
    case 'medium':
      return '5.0';
    case 'low':
      return '2.5';
  }
}

export function formatSarif(result: ScanResult): string {
  const sarif = {
    $schema:
      'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'meterlint',
            version: result.version,
            informationUri: 'https://github.com/mds-main/meterlint',
            rules: ALL_RULES.map((rule) => ({
              id: rule.id,
              name: rule.id.replace(/[^a-zA-Z0-9]/g, ''),
              shortDescription: { text: rule.title },
              fullDescription: { text: `${rule.description} ${rule.costImpact}` },
              help: {
                text: rule.defaultFix,
                markdown: `**Cost Impact:** ${rule.costImpact}\n\n**Fix:** ${rule.defaultFix}`,
              },
              defaultConfiguration: {
                level: toSarifLevel(rule.defaultSeverity),
              },
              properties: {
                tags: ['finops', 'cost', 'denial-of-wallet', rule.category],
                'security-severity': toSecurityScore(rule.defaultSeverity),
              },
            })),
          },
        },
        results: result.findings.map((f) => ({
          ruleId: f.ruleId,
          level: toSarifLevel(f.severity),
          message: {
            text: `${f.message} Fix: ${f.fix}`,
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: {
                  uri: f.file,
                },
                region: {
                  startLine: Math.max(1, f.line),
                  startColumn: Math.max(1, f.column),
                },
              },
            },
          ],
        })),
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}
