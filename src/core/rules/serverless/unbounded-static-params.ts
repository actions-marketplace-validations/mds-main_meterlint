import type { Rule } from '../../types.js';
import { isJsTsFile, isPageOrLayoutFile } from '../helpers.js';

const BOUND_SIGNAL = /\b(?:slice|take|limit|range|first)\b|\[\s*\d+\s*\]/;

export const serverlessUnboundedStaticParams: Rule = {
  id: 'serverless/unbounded-static-params',
  title: 'Unbounded generateStaticParams risks build-minute explosion',
  category: 'serverless',
  defaultSeverity: 'medium',
  description:
    'Flags `generateStaticParams()` implementations that query databases/APIs without slicing or limiting the number of pre-rendered routes.',
  costImpact:
    'Pre-rendering thousands of dynamic pages on every push burns CI/Vercel Build Minutes and hammers your database during deploys.',
  defaultFix:
    'Limit `generateStaticParams()` to top/recent pages (e.g. `take: 100` or `.slice(0, 100)`) and let remaining routes render on demand via ISR.',
  matchFile: (p) => isJsTsFile(p) && isPageOrLayoutFile(p),
  check(ctx) {
    const script = ctx.getScript();
    const gsp = script.exports.find((e) => e.name === 'generateStaticParams');
    if (!gsp?.bodyText) return;

    const fetchesData = /\b(?:fetch|findMany|select|query|from)\s*\(/.test(gsp.bodyText);
    if (!fetchesData) return;

    if (!BOUND_SIGNAL.test(gsp.bodyText)) {
      ctx.report({
        line: gsp.line,
        column: gsp.column,
        message: '`generateStaticParams()` fetches data without an explicit `.slice()` / `limit` / `take` bound.',
        snippet: (script.lines[gsp.line - 1] ?? '').trim(),
      });
    }
  },
};
