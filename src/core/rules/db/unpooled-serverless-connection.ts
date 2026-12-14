import type { Rule } from '../../types.js';
import { isApiRouteFile, isJsTsFile } from '../helpers.js';

const CONNECTION_CONSTRUCTORS = new Set(['Client', 'Pool', 'PrismaClient']);

export const dbUnpooledServerlessConnection: Rule = {
  id: 'db/unpooled-serverless-connection',
  title: 'Database client or pool instantiated inside request handler',
  category: 'db',
  defaultSeverity: 'high',
  description:
    'Flags `new Client()`, `new Pool()`, or `new PrismaClient()` created inside a serverless Route Handler or Server Action body.',
  costImpact:
    'Creating a fresh Postgres client/pool per request exhausts serverless DB connections, causes cold-start spikes, and inflates compute CU-hrs.',
  defaultFix:
    'Instantiate a single shared client/pool at module scope (or use a serverless HTTP/pooled driver like `@neondatabase/serverless` / PgBouncer pooler URL).',
  matchFile: isJsTsFile,
  check(ctx) {
    const script = ctx.getScript();
    const isServerlessEntry = isApiRouteFile(ctx.file.path) || script.directives.has('use server');
    if (!isServerlessEntry) return;

    for (const call of script.calls) {
      if (!call.isNew || !call.inHandler) continue;
      if (!CONNECTION_CONSTRUCTORS.has(call.shortName)) continue;

      ctx.report({
        line: call.line,
        column: call.column,
        message: `\`new ${call.shortName}()\` is instantiated inside request handler \`${call.enclosingFunction ?? 'handler'}\` instead of module scope.`,
        snippet: call.snippet,
      });
    }
  },
};
