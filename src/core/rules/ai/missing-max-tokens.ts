import type { Rule } from '../../types.js';
import { isAiGenerationCall, isJsTsFile } from '../helpers.js';

const MAX_TOKEN_KEYS = [
  'maxOutputTokens',
  'maxTokens',
  'max_tokens',
  'max_completion_tokens',
  'max_output_tokens',
  'maxOutputTokenCount',
];

export const aiMissingMaxTokens: Rule = {
  id: 'ai/missing-max-tokens',
  title: 'LLM call missing output token cap',
  category: 'ai',
  defaultSeverity: 'high',
  description:
    'Flags OpenAI, Anthropic, Gemini, and Vercel AI SDK generation calls that omit an explicit output token limit.',
  costImpact:
    'Unbounded completions can emit tens of thousands of output tokens (often 3x-5x pricier than input tokens) on prompt-injection or repetition loops.',
  defaultFix:
    'Set `maxOutputTokens` (Vercel AI SDK), `max_completion_tokens` (OpenAI), or `max_tokens` (Anthropic) to ~2x your longest expected response.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      if (!isAiGenerationCall(call)) continue;
      const hasCap = MAX_TOKEN_KEYS.some((k) => call.objectKeys.has(k));
      if (!hasCap) {
        ctx.report({
          line: call.line,
          column: call.column,
          message: `\`${call.callee}()\` has no output token cap (\`maxOutputTokens\` / \`max_completion_tokens\` / \`max_tokens\`).`,
          snippet: call.snippet,
        });
      }
    }
  },
};
