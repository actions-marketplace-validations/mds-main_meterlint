import type { Rule } from '../../types.js';
import { isJsTsFile, isWebhookRouteFile } from '../helpers.js';

const SIGNATURE_VERIFY_SIGNALS =
  /\b(?:constructEvent|verifyWebhook|verifySignature|timingSafeEqual|createHmac|subtle\.verify|svix|Webhook|x-hub-signature|stripe-signature|x-slack-signature|x-signature)\b/i;

export const apiUnverifiedWebhookHandler: Rule = {
  id: 'api/unverified-webhook-handler',
  title: 'Webhook endpoint missing cryptographic signature verification',
  category: 'api',
  defaultSeverity: 'critical',
  description:
    'Flags webhook route handlers (`**/webhook*/route.ts` or `pages/api/*webhook*`) that process payloads without verifying a cryptographic signature.',
  costImpact:
    'Denial-of-Wallet & security vulnerability: anyone can POST forged webhook payloads to trigger expensive AI jobs, emails, or database writes.',
  defaultFix:
    'Verify the raw request body signature with constant-time comparison (e.g. `stripe.webhooks.constructEvent`, `crypto.subtle.verify`, or `svix`) before processing.',
  matchFile: (p) => isJsTsFile(p) && isWebhookRouteFile(p),
  check(ctx) {
    const script = ctx.getScript();
    const postExport = script.exports.find((e) => e.name === 'POST' || e.name === 'default');
    if (!postExport) return;

    if (!SIGNATURE_VERIFY_SIGNALS.test(script.codeWithoutComments)) {
      ctx.report({
        line: postExport.line,
        column: postExport.column,
        message: 'Webhook handler processes requests with no visible signature verification (`constructEvent`, `createHmac`, `subtle.verify`, `svix`).',
        snippet: (script.lines[postExport.line - 1] ?? '').trim(),
      });
    }
  },
};
