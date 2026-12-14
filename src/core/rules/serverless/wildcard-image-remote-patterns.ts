import type { Rule } from '../../types.js';
import { isNextConfigFile } from '../helpers.js';

export const serverlessWildcardImageRemotePatterns: Rule = {
  id: 'serverless/wildcard-image-remote-patterns',
  title: 'Unrestricted wildcard in Next.js images.remotePatterns',
  category: 'serverless',
  defaultSeverity: 'critical',
  description:
    'Flags `next.config.*` files with `hostname: "**"` or `hostname: "*"` inside `images.remotePatterns`.',
  costImpact:
    'Denial-of-Wallet attack vector: anyone can proxy arbitrary external high-res images through `/_next/image`, racking up massive Image Optimization and CDN egress charges.',
  defaultFix:
    'Restrict `images.remotePatterns` to your exact trusted hostnames (e.g. `cdn.yourdomain.com`, `*.public.blob.vercel-storage.com`).',
  matchFile: isNextConfigFile,
  check(ctx) {
    const script = ctx.getScript();
    const lines = script.lines;
    const strippedLines = script.codeWithoutComments.split(/\r?\n/);

    for (let i = 0; i < strippedLines.length; i++) {
      const line = strippedLines[i]!;
      if (/hostname\s*:\s*['"`]\*{1,2}['"`]/.test(line)) {
        ctx.report({
          line: i + 1,
          message: 'Wildcard `hostname: "**"` / `"*"` in `images.remotePatterns` allows open image-optimization abuse.',
          snippet: (lines[i] ?? '').trim(),
        });
      }
    }
  },
};
