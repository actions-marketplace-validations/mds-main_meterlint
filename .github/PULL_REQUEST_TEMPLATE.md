## Summary

- What does this PR change?

## Checklist

- [ ] `package.json` runtime `"dependencies"` remains empty (`{}`)
- [ ] `src/core/` remains browser-safe (no `node:*` imports)
- [ ] Positive and negative unit tests added in `tests/`
- [ ] `npm run typecheck && npm run build && npm test && npm run dogfood` passes
- [ ] `dist/action.mjs` rebuilt if `src/` changed
