import type { Rule } from '../../types.js';
import { isAnyAiCall, isApiRouteFile, isJsTsFile } from '../helpers.js';

export const serverlessMissingMaxDuration: Rule = {
  id: 'serverless/missing-max-duration',
  title: 'AI or streaming API route missing explicit maxDuration',
  category: 'serverless',
  defaultSeverity: 'medium',
  description:
    'Flags Next.js App Router API routes that invoke AI SDKs or upstream streams without exporting `maxDuration`.',
  costImpact:
    'Unbounded or default-high function timeouts can bill excessive serverless GB-seconds / Fluid Compute when upstream APIs stall.',
  defaultFix: 'Add `export const maxDuration = 30;` (tuned to your route SLA) at the top of the route file.',
  matchFile: (p) => isJsTsFile(p) && isApiRouteFile(p),
  check(ctx) {
    const script = ctx.getScript();
    const aiCall = script.calls.find((c) => isAnyAiCall(c));
    if (!aiCall) return;

    const hasMaxDuration = script.exports.some((e) => e.name === 'maxDuration');
    if (!hasMaxDuration) {
      ctx.report({
        line: aiCall.line,
        column: aiCall.column,
        message: 'API route calls an AI provider without exporting `maxDuration` to cap serverless compute time.',
        snippet: aiCall.snippet,
      });
    }
  },
};
