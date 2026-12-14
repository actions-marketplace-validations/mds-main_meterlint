import type { Rule } from '../../types.js';
import { AI_TEXT_CALL_NAMES, isJsTsFile } from '../helpers.js';

export const aiUnboundedAgentSteps: Rule = {
  id: 'ai/unbounded-agent-steps',
  title: 'Tool-calling agent missing step bound',
  category: 'ai',
  defaultSeverity: 'critical',
  description:
    'Flags Vercel AI SDK `generateText`/`streamText` calls with `tools` enabled but no `maxSteps` or `stopWhen` limit.',
  costImpact:
    'A confused tool-calling loop re-sends the growing conversation history on every step, causing quadratic token burn.',
  defaultFix: 'Add `maxSteps: 5` (or `stopWhen: stepCountIs(5)`) to bound multi-step tool execution.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      if (!AI_TEXT_CALL_NAMES.has(call.shortName)) continue;
      if (!call.objectKeys.has('tools')) continue;
      if (call.objectKeys.has('maxSteps') || call.objectKeys.has('stopWhen')) continue;

      ctx.report({
        line: call.line,
        column: call.column,
        message: `\`${call.callee}()\` passes \`tools\` without \`maxSteps\` or \`stopWhen\`.`,
        snippet: call.snippet,
      });
    }
  },
};
