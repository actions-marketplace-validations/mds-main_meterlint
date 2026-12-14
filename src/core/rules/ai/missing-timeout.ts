import type { Rule } from '../../types.js';
import { isAnyAiCall, isJsTsFile } from '../helpers.js';

const TIMEOUT_KEYS = ['abortSignal', 'signal', 'timeout', 'timeoutMs'];

export const aiMissingTimeout: Rule = {
  id: 'ai/missing-timeout',
  title: 'LLM call missing timeout or AbortSignal',
  category: 'ai',
  defaultSeverity: 'medium',
  description:
    'Flags LLM API calls or direct `fetch()` requests to AI providers without a timeout or `AbortSignal`.',
  costImpact:
    'Hung upstream LLM streams hold serverless functions open until platform max duration, multiplying Fluid Compute / Lambda GB-seconds.',
  defaultFix:
    'Pass `abortSignal: AbortSignal.timeout(30_000)` (or `signal` / `timeout`) on every upstream AI call.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      if (!isAnyAiCall(call)) continue;
      const hasTimeout =
        TIMEOUT_KEYS.some((k) => call.objectKeys.has(k)) ||
        /\bAbortSignal\.timeout\b/.test(call.argText);
      if (!hasTimeout) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: `\`${call.callee}()\` has no \`abortSignal\`, \`signal\`, or \`timeout\`.`,
          snippet: call.snippet,
        });
      }
    }
  },
};
