import { stripSqlComments } from '../../parser/config-parsers.js';
import type { Rule } from '../../types.js';
import { isJsTsFile, isSqlFile } from '../helpers.js';

const SELECT_STAR_REGEX = /\bSELECT\s+\*\s+FROM\b/i;

export const dbSelectStar: Rule = {
  id: 'db/select-star',
  title: 'SELECT * fetches unused wide/TOAST columns over metered egress',
  category: 'db',
  defaultSeverity: 'medium',
  description:
    'Flags `SELECT * FROM` in `.sql` files and tagged SQL template literals (e.g. Neon, Drizzle, Postgres.js).',
  costImpact:
    'Fetching unused `jsonb`, `text`, or vector embedding columns inflates database network egress, Neon compute RAM, and RSC payload sizes.',
  defaultFix: 'Project only the explicit columns needed by the caller (e.g. `SELECT id, title, created_at FROM ...`).',
  matchFile: (p) => isSqlFile(p) || isJsTsFile(p),
  check(ctx) {
    if (isSqlFile(ctx.file.path)) {
      const { cleaned } = stripSqlComments(ctx.file.content);
      const lines = cleaned.split(/\r?\n/);
      const rawLines = ctx.file.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (SELECT_STAR_REGEX.test(lines[i]!)) {
          ctx.report({
            line: i + 1,
            message: '`SELECT * FROM` pulls all columns including large TOAST/JSONB fields over metered egress.',
            snippet: (rawLines[i] ?? '').trim(),
          });
        }
      }
      return;
    }

    const script = ctx.getScript();
    for (const tpl of script.taggedTemplates) {
      if (!/^(?:sql|raw|prisma|query)$/i.test(tpl.tag)) continue;
      if (SELECT_STAR_REGEX.test(tpl.content)) {
        ctx.report({
          line: tpl.line,
          column: tpl.column,
          message: `Tagged SQL literal \`${tpl.tag}\` uses \`SELECT * FROM\`, fetching unnecessary columns.`,
          snippet: (script.lines[tpl.line - 1] ?? '').trim(),
        });
      }
    }
  },
};
