import type { Rule } from '../../types.js';
import { isMiddlewareFile } from '../helpers.js';

export const serverlessMiddlewareMissingMatcher: Rule = {
  id: 'serverless/middleware-missing-matcher',
  title: 'Next.js middleware missing static-asset matcher exclusion',
  category: 'serverless',
  defaultSeverity: 'high',
  description:
    'Flags `middleware.ts`/`proxy.ts` files that omit `export const config = { matcher: ... }` or fail to exclude `_next/static` and static assets.',
  costImpact:
    'Without a matcher excluding static assets, middleware executes on every JS chunk, CSS file, font, and icon — multiplying Edge/Function invocations by 10x-30x per page view.',
  defaultFix:
    "Export `export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'] }`.",
  matchFile: isMiddlewareFile,
  check(ctx) {
    const script = ctx.getScript();
    const hasMiddlewareExport = script.exports.some(
      (e) => e.name === 'middleware' || e.name === 'proxy' || e.name === 'default',
    );
    if (!hasMiddlewareExport) return;

    const configExport = script.exports.find((e) => e.name === 'config');
    if (!configExport) {
      ctx.report({
        line: 1,
        message: 'Middleware does not export `config.matcher`; it will execute on every static asset request.',
      });
      return;
    }

    const code = script.codeWithoutComments;
    const hasMatcher = /\bmatcher\s*:/.test(code);
    if (!hasMatcher) {
      ctx.report({
        line: configExport.line,
        message: '`config` export is missing a `matcher` array to exclude static assets.',
        snippet: (script.lines[configExport.line - 1] ?? '').trim(),
      });
      return;
    }

    // If matcher uses a broad wildcard like '/:path*' or '/(.*)' without excluding _next/static
    const isCatchAll = /matcher\s*:\s*(?:\[\s*)?['"`]\/(?:\(\.\*\)|:path\*|\(\(\?!api\))/.test(code);
    const excludesNextStatic = /_next\/static/.test(code);
    if (isCatchAll && !excludesNextStatic) {
      ctx.report({
        line: configExport.line,
        message: 'Catch-all `config.matcher` does not exclude `_next/static`, causing unnecessary middleware invocations.',
        snippet: (script.lines[configExport.line - 1] ?? '').trim(),
      });
    }
  },
};
