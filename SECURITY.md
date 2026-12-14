# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in `meterlint` (such as ReDoS in a rule/parser, path traversal in the filesystem walker, command injection in git diff handling, or SARIF/Markdown injection in the GitHub Action), please report it privately using **GitHub Security Advisories** on `mds-main/meterlint` rather than opening a public issue.

We aim to acknowledge reports within 48 hours and ship a patched release promptly.

## Security Posture

`meterlint` is designed to run safely inside untrusted CI pull-request pipelines:

- **Zero runtime dependencies** (`"dependencies": {}`), minimizing supply-chain attack surface.
- **No network calls** during CLI scanning (`meterlint` never phones home or uploads source code).
- **No shell execution**: git diff integration uses `execFileSync` with argument arrays and strict ref validation.
- **Symlink & size guards**: the walker never follows symlinks and caps source-file reads to 1 MB.
- **Linear-time lexing**: the core JS/TS lexer runs in $O(n)$ time and is tested against adversarial inputs for ReDoS safety.
