# Security

Security owner: Oshri Polad (DevSecOps).

## Reporting a vulnerability
Please do not open a public issue. Use GitHub's **Security -> Report a vulnerability** on this repository,
or contact the security owner directly. We aim to answer within a few days.

## Threat model
What we protect, what can go wrong, accepted risks and the security backlog: [docs/security/threat-model.md](docs/security/threat-model.md).

## What protects this project
| Layer | Control |
|---|---|
| Code review | Every PR is reviewed (including a security review) before merging to the protected `main` branch |
| SAST | CodeQL scans every PR and `main` (`.github/workflows/codeql.yml`) |
| Secrets | Gitleaks scans every PR and the full git history (`.github/workflows/security.yml`); secrets live only in Render/Vercel |
| Dependencies | Dependabot weekly updates + `pnpm audit` on every PR |
| HTTP | helmet security headers, strict CORS allow-list, 100kb body limit (`apps/api/src/security.ts`) |
| Auth | bcrypt (cost 12), short-lived access tokens, rotating single-use refresh tokens with reuse detection, rate limiting (`apps/api/src/auth/README.md`) |
| Input | Global validation pipe with allow-listed DTO fields |
| Monitoring | Sentry error tracking for the API and the web app |

## Rules for contributors
- Never commit secrets (`.env` is ignored by git). If a secret leaks: rotate it first, then tell the security owner.
- Every endpoint that returns user data must filter by the logged-in user's id (prevents IDOR).
- Validate every input with a DTO. Return allow-listed response fields, never raw database rows.
