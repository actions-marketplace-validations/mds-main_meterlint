# Contributing to meterlint

Thanks for helping prevent surprise cloud, serverless, database, and AI bills!

## Local Setup

Requirements: **Node.js 20+**

```bash
git clone https://github.com/mds-main/meterlint.git
cd meterlint
npm install
npm run typecheck
npm run build
npm test
npm run dogfood
```

## Design Invariants

Every pull request must preserve these invariants (verified automatically in `tests/invariants.test.ts`):

1. **Zero runtime dependencies** — `package.json` `"dependencies"` must remain `{}`.
2. **Browser-safe core** — nothing under `src/core/` may import `node:*` modules so the GitHub Pages playground and edge runtimes keep working.
3. **Linear-time parsing (ReDoS-safe)** — avoid nested-quantifier regexes over untrusted user code; prefer the structural lexer (`ctx.getScript()`).
4. **High precision (low false positives)** — every new rule must include both positive (vulnerable) and negative (hardened/safe) tests.

## Adding a New Rule (5 Minutes)

1. Create `src/core/rules/<category>/<rule-name>.ts` exporting a `Rule` object (`id`, `title`, `category`, `defaultSeverity`, `description`, `costImpact`, `defaultFix`, `matchFile`, `check`).
2. Register the rule in `src/core/rules/index.ts`.
3. Add positive and negative test cases in `tests/rules.test.ts` (and update the rule count assertion).
4. Document the rule in `README.md`.
5. Run `npm run typecheck && npm run build && npm test && npm run dogfood` and open a pull request.
