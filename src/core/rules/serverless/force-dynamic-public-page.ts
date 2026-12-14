import type { Rule } from '../../types.js';
import { isJsTsFile, isPageOrLayoutFile } from '../helpers.js';

const DYNAMIC_SIGNALS = /\b(?:cookies|headers|auth|getSession|getServerSession|currentUser|searchParams)\b/;

export const serverlessForceDynamicPublicPage: Rule = {
  id: 'serverless/force-dynamic-public-page',
  title: 'Public page disables CDN caching with force-dynamic or revalidate = 0',
  category: 'serverless',
  defaultSeverity: 'medium',
  description:
    'Flags Next.js `page.tsx`/`layout.tsx` files exporting `dynamic = "force-dynamic"` or `revalidate = 0` without reading cookies, headers, or auth.',
  costImpact:
    'Disabling ISR/CDN caching forces serverless SSR execution and database queries on every single user and bot request.',
  defaultFix:
    'Remove `force-dynamic` or replace `revalidate = 0` with timed ISR (e.g. `export const revalidate = 300;`) or on-demand `revalidateTag()`.',
  matchFile: (p) => isJsTsFile(p) && isPageOrLayoutFile(p),
  check(ctx) {
    const script = ctx.getScript();
    if (DYNAMIC_SIGNALS.test(script.codeWithoutComments)) return;

    for (const exp of script.exports) {
      if (exp.name === 'dynamic' && exp.value === 'force-dynamic') {
        ctx.report({
          line: exp.line,
          column: exp.column,
          message: "`export const dynamic = 'force-dynamic'` disables CDN caching on a page with no session/cookie reads.",
          snippet: (script.lines[exp.line - 1] ?? '').trim(),
        });
      }
      if (exp.name === 'revalidate' && exp.value === '0') {
        ctx.report({
          line: exp.line,
          column: exp.column,
          message: '`export const revalidate = 0` disables ISR caching on a page with no session/cookie reads.',
          snippet: (script.lines[exp.line - 1] ?? '').trim(),
        });
      }
    }
  },
};
