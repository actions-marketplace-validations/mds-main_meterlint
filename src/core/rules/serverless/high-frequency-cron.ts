import { extractCronEntries, getCronMinIntervalMinutes } from '../../parser/config-parsers.js';
import type { Rule } from '../../types.js';

export const serverlessHighFrequencyCron: Rule = {
  id: 'serverless/high-frequency-cron',
  title: 'High-frequency serverless cron schedule (<= 5 min)',
  category: 'serverless',
  defaultSeverity: 'high',
  description:
    'Flags cron schedules in `vercel.json`, `wrangler.toml`, or `netlify.toml` running every 5 minutes or more frequently.',
  costImpact:
    'A 1-minute cron triggers ~43,200 invocations/month and prevents scale-to-zero databases (like Neon) from ever suspending — turning a \$0 idle DB into 730 CU-hrs/month.',
  defaultFix:
    'Reduce cron frequency (e.g. hourly/daily) or switch to event-driven webhooks/queues instead of short-interval polling.',
  matchFile: (p) => /(?:^|\/)(?:vercel\.json|wrangler\.(?:toml|jsonc?)|netlify\.toml)$/i.test(p),
  check(ctx) {
    const entries = extractCronEntries(ctx.file.path, ctx.file.content);
    const lines = ctx.file.content.split(/\r?\n/);

    for (const entry of entries) {
      const interval = getCronMinIntervalMinutes(entry.schedule);
      if (interval !== null && interval <= 5) {
        const runsPerMonth = Math.round((30 * 24 * 60) / interval);
        ctx.report({
          line: entry.line,
          message: `Cron \`${entry.schedule}\` in ${entry.source} runs every ${interval} min (~${runsPerMonth.toLocaleString('en-US')} runs/month) and can block DB scale-to-zero.`,
          snippet: (lines[entry.line - 1] ?? '').trim(),
        });
      }
    }
  },
};
