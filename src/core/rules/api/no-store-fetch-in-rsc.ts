import type { Rule } from '../../types.js';
import { isJsTsFile, isPageOrLayoutFile } from '../helpers.js';

export const apiNoStoreFetchInRsc: Rule = {
  id: 'api/no-store-fetch-in-rsc',
  title: "Uncached fetch(..., { cache: 'no-store' }) in Server Component",
  category: 'api',
  defaultSeverity: 'medium',
  description:
    "Flags `fetch(..., { cache: 'no-store' })` inside Next.js Server Component pages or layouts.",
  costImpact:
    "`cache: 'no-store'` opts the entire route out of static/ISR caching, billing upstream API calls and SSR compute on every single visit.",
  defaultFix:
    "Replace `cache: 'no-store'` with timed revalidation (`next: { revalidate: 300 }`) or tag-based revalidation (`next: { tags: ['...'] }`).",
  matchFile: (p) => isJsTsFile(p) && isPageOrLayoutFile(p),
  check(ctx) {
    const script = ctx.getScript();
    if (script.directives.has('use client')) return;

    for (const call of script.calls) {
      if (call.shortName !== 'fetch') continue;
      if (call.objectValues.get('cache') === 'no-store') {
        ctx.report({
          line: call.line,
          column: call.column,
          message: "`fetch(..., { cache: 'no-store' })` in a Server Component opts the route out of CDN/ISR caching.",
          snippet: call.snippet,
        });
      }
    }
  },
};
