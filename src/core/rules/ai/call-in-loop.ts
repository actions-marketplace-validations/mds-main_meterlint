import type { Rule } from '../../types.js';
import { isAnyAiCall, isJsTsFile } from '../helpers.js';

export const aiCallInLoop: Rule = {
  id: 'ai/call-in-loop',
  title: 'LLM API call inside a loop',
  category: 'ai',
  defaultSeverity: 'critical',
  description:
    'Flags LLM generation, embedding, or image API calls executed directly inside `for`, `while`, `do`, `.map()`, or `.forEach()` loops.',
  costImpact:
    'User-controlled arrays or unbounded iteration can fire hundreds of parallel paid LLM requests from a single HTTP request.',
  defaultFix:
    'Batch inputs (e.g. `embedMany`), cap array length before iterating, or enforce a concurrency/budget guard and document with `// meterlint-ignore ai/call-in-loop: bounded`.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      if (!call.inLoop) continue;
      if (!isAnyAiCall(call)) continue;

      ctx.report({
        line: call.line,
        column: call.column,
        message: `\`${call.callee}()\` is invoked inside a loop, risking unbounded request fanout.`,
        snippet: call.snippet,
      });
    }
  },
};
