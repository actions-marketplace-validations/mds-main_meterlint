import type { Rule } from '../../types.js';
import { isJsTsFile } from '../helpers.js';

const BOUNDED_CHAINS = new Set(['limit', 'range', 'single', 'maybeSingle', 'first', 'take']);

export const dbUnboundedQuery: Rule = {
  id: 'db/unbounded-query',
  title: 'Unbounded database list query without limit/take',
  category: 'db',
  defaultSeverity: 'high',
  description:
    'Flags Prisma `.findMany()`, Drizzle `db.select().from(...)`, and Supabase `.from(...).select(...)` calls that omit `take`, `limit`, or `.range()`.',
  costImpact:
    'As tables grow, unbounded list queries transfer megabytes per request, spiking DB egress, memory, and serverless cold-start latency.',
  defaultFix:
    'Always add a hard page cap (`take: 50` in Prisma, `.limit(50)` in Drizzle/Supabase, or `.range(0, 49)`).',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      // 1. Prisma: prisma.model.findMany(...)
      if (call.shortName === 'findMany') {
        if (!call.objectKeys.has('take')) {
          ctx.report({
            line: call.line,
            column: call.column,
            message: `\`${call.callee}()\` has no \`take\` limit and may load the entire table.`,
            snippet: call.snippet,
          });
        }
        continue;
      }

      // 2. Drizzle: db.select(...).from(table) without .limit(...)
      if (call.shortName === 'select' && call.chainedMethods.includes('from')) {
        const hasBound = call.chainedMethods.some((m) => BOUNDED_CHAINS.has(m));
        if (!hasBound) {
          ctx.report({
            line: call.line,
            column: call.column,
            message: `\`${call.callee}().from(...)\` has no \`.limit()\` bound.`,
            snippet: call.snippet,
          });
        }
        continue;
      }

      // 3. Supabase: supabase.from('table').select(...) without .limit() / .range() / .single()
      if (call.shortName === 'from' && call.chainedMethods.includes('select')) {
        const hasBound = call.chainedMethods.some((m) => BOUNDED_CHAINS.has(m));
        if (!hasBound) {
          ctx.report({
            line: call.line,
            column: call.column,
            message: `\`${call.callee}(...).select(...)\` has no \`.limit()\`, \`.range()\`, or \`.single()\` bound.`,
            snippet: call.snippet,
          });
        }
      }
    }
  },
};
