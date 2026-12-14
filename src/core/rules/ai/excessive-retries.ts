import type { Rule } from '../../types.js';
import { isJsTsFile } from '../helpers.js';

const AI_CLIENT_CONSTRUCTORS = new Set(['OpenAI', 'Anthropic', 'GoogleGenAI', 'AzureOpenAI']);

export const aiExcessiveRetries: Rule = {
  id: 'ai/excessive-retries',
  title: 'Excessive LLM SDK maxRetries configuration',
  category: 'ai',
  defaultSeverity: 'high',
  description:
    'Flags LLM SDK clients or calls configured with `maxRetries` greater than 3.',
  costImpact:
    'High retry counts amplify 429/5xx storms, extend serverless function execution duration, and can double-bill ambiguous upstream timeouts.',
  defaultFix:
    'Keep `maxRetries` between `0` and `2` (use `maxRetries: 0` on primary clients that fail over to a fallback provider).',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      const isClientInit = call.isNew && AI_CLIENT_CONSTRUCTORS.has(call.shortName);
      const isCallWithRetries = call.objectValues.has('maxRetries');
      if (!isClientInit && !isCallWithRetries) continue;

      const rawVal = call.objectValues.get('maxRetries');
      if (!rawVal) continue;
      const num = Number(rawVal.replace(/_/g, ''));
      if (Number.isFinite(num) && num > 3) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: `\`${call.callee}()\` sets \`maxRetries: ${num}\` (> 3), risking retry storms and prolonged compute billing.`,
          snippet: call.snippet,
        });
      }
    }
  },
};
