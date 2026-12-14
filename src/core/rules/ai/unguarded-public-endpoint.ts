import type { Rule } from '../../types.js';
import {
  hasAuthOrRateLimitGuard,
  isAnyAiCall,
  isApiRouteFile,
  isJsTsFile,
} from '../helpers.js';

export const aiUnguardedPublicEndpoint: Rule = {
  id: 'ai/unguarded-public-endpoint',
  title: 'Public API route or Server Action calls LLM without auth/rate-limit',
  category: 'ai',
  defaultSeverity: 'critical',
  description:
    'Flags Next.js Route Handlers and `"use server"` actions that invoke LLM APIs without any visible session/auth check or rate limiter.',
  costImpact:
    'Denial-of-Wallet vulnerability: automated bots can hammer an unauthenticated LLM endpoint and drain your API balance in minutes.',
  defaultFix:
    'Verify the authenticated session and enforce a per-user/IP rate limit before calling any LLM API.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    const isRoute = isApiRouteFile(ctx.file.path);
    const isServerAction = script.directives.has('use server');
    if (!isRoute && !isServerAction) return;

    const firstAiCall = script.calls.find((c) => isAnyAiCall(c));
    if (!firstAiCall) return;

    if (!hasAuthOrRateLimitGuard(script)) {
      ctx.report({
        line: firstAiCall.line,
        column: firstAiCall.column,
        message: `${isRoute ? 'Route handler' : 'Server Action'} invokes \`${firstAiCall.callee}()\` with no visible auth or rate-limit guard.`,
        snippet: firstAiCall.snippet,
      });
    }
  },
};
