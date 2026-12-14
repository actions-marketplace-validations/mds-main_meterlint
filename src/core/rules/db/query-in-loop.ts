import type { Rule } from '../../types.js';
import { isJsTsFile } from '../helpers.js';

const DB_QUERY_METHODS = new Set([
  'findUnique',
  'findFirst',
  'findMany',
  'create',
  'update',
  'upsert',
  'delete',
  'execute',
]);

function isDbCall(callee: string, shortName: string, chainedMethods: string[]): boolean {
  if (DB_QUERY_METHODS.has(shortName)) {
    // Avoid false positives on OpenAI/Anthropic `.create(...)`
    if (
      shortName === 'create' &&
      /(?:completions|responses|messages|embeddings|speech|openai|anthropic)/i.test(callee)
    ) {
      return false;
    }
    return /(?:prisma|db|tx|client|pool|sql|drizzle|repo)/i.test(callee);
  }
  if (shortName === 'query' && /(?:db|pool|client|pg|sql)/i.test(callee)) {
    return true;
  }
  if (shortName === 'select' && chainedMethods.includes('from')) {
    return true;
  }
  if (shortName === 'from' && chainedMethods.includes('select')) {
    return true;
  }
  return false;
}

export const dbQueryInLoop: Rule = {
  id: 'db/query-in-loop',
  title: 'Database query executed inside a loop (N+1 amplification)',
  category: 'db',
  defaultSeverity: 'high',
  description:
    'Flags ORM or SQL queries invoked inside `for`, `while`, `do`, `.map()`, or `.forEach()` loops.',
  costImpact:
    'N+1 queries multiply round-trip latency, database compute CU-hrs, and connection pool pressure linearly with list size.',
  defaultFix:
    'Batch reads with `IN (...)` / `inArray()` / `where: { id: { in: ids } }` or batch writes with `createMany` / multi-row `INSERT`.',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    for (const call of script.calls) {
      if (!call.inLoop) continue;
      if (!isDbCall(call.callee, call.shortName, call.chainedMethods)) continue;

      ctx.report({
        line: call.line,
        column: call.column,
        message: `Database call \`${call.callee}()\` runs inside a loop (N+1 query amplification).`,
        snippet: call.snippet,
      });
    }
  },
};
