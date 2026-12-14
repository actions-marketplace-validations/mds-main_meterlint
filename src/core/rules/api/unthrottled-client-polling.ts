import type { Rule } from '../../types.js';
import { isJsTsFile } from '../helpers.js';

export const apiUnthrottledClientPolling: Rule = {
  id: 'api/unthrottled-client-polling',
  title: 'Aggressive client-side polling via setInterval',
  category: 'api',
  defaultSeverity: 'high',
  description:
    'Flags `setInterval()` calls inside client components or React hooks that poll network endpoints faster than every 10 seconds or omit `clearInterval` cleanup.',
  costImpact:
    'A 2-second `setInterval` across 500 idle browser tabs fires 15,000 serverless & DB requests per minute — even when users are not looking at the tab.',
  defaultFix:
    'Increase poll interval (>= 15s), pause when `document.hidden` is true, always return `() => clearInterval(id)`, or switch to SSE/push.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    const isClientContext =
      script.directives.has('use client') ||
      /\buseEffect\b/.test(script.codeWithoutComments);
    if (!isClientContext) return;

    const hasClearInterval = /\bclearInterval\b/.test(script.codeWithoutComments);
    const hasVisibilityGuard = /\b(?:visibilityState|document\.hidden)\b/.test(
      script.codeWithoutComments,
    );

    for (const call of script.calls) {
      if (call.shortName !== 'setInterval') continue;
      const callsNetwork = /\b(?:fetch|axios|trpc|query|mutate|refresh)\b/i.test(call.argText);
      if (!callsNetwork) continue;

      // Extract trailing interval number argument e.g. setInterval(() => fetch(...), 2000)
      const msMatch = /,\s*(\d[\d_]*)\s*$/.exec(call.argText.trim());
      const ms = msMatch?.[1] ? Number(msMatch[1].replace(/_/g, '')) : null;

      if (ms !== null && ms < 10_000) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: `Client \`setInterval\` polls network endpoint every ${ms}ms (< 10,000ms)${!hasVisibilityGuard ? ' without tab-visibility pause' : ''}.`,
          snippet: call.snippet,
        });
      } else if (!hasClearInterval) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: 'Client `setInterval` polls a network endpoint without a matching `clearInterval` cleanup.',
          snippet: call.snippet,
        });
      }
    }
  },
};
