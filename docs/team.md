# Team

| Member | Role | GitHub | Owns |
|---|---|---|---|
| **Oshri Polad** | DevSecOps Engineer + Team Lead | @OshriPolad | CI/CD, deployment, environments and secrets, security (reviews, hardening, scanning), QA, sprint planning, reviews every PR |
| **Roei Linik** | Backend Developer - API & Auth | @roilinik | `apps/api` modules, authentication and authorization, API contract (Swagger) |
| **Ilay Morden** | Database Engineer - Data & Service Engine | @elaymor-d | Prisma schema, migrations and seed, `packages/shared` (types + service engine), `data/` |
| **Daniel Zehavi** | Integrations Engineer - External APIs & Reminders | @danielzehavi | data.gov.il integration, reminders worker (BullMQ + Redis), email |
| **Lior Ben Adiva** | Frontend Developer | @liorbenadiva | `apps/web` - screens, UX, API connection |

## Progress

| Sprint | Oshri | Roei | Ilay | Daniel | Lior |
|---|---|---|---|---|---|
| **0 - Foundation** | ✅ Proposal, AI prompts, monorepo, CI, Docker, branch protection (#1-#4) | - | - | - | - |
| **1 - Building blocks** | ✅ Deployment (Vercel + Render + Neon) + Sentry (#7), auth hardening (#10), security baseline: helmet, CodeQL, Gitleaks, audit, Dependabot (#11), reviews | ✅ Users + auth modules with JWT (#9) | ✅ Database schema, migrations, seed, shared types (#5) | ✅ Plate lookup via data.gov.il (#6) | ✅ Layout, auth pages, vehicles list with mock data (#23) |
| **2 - Add a vehicle end to end** | ✅ Service data for 26 vehicles (#25, #27), threat model (#26), template loader on deploy (#37), web security headers, CI least privilege, smoke test (#38), reviews | ✅ Vehicles API with per-user access (#29) | ✅ Template validator, loader and engine upgrade (#30) | ✅ Lookup: auth, rate limit, cache, test-expiry date (#35), requirements doc (#36) | ✅ Real auth, session handling, add-vehicle flow (#39) |
| **3 - Next service and service log** | ✅ Sprint plan (#40); ⏳ hardening, final review and live check | ✅ Shared API types (#42); ⏳ next-services and service-records endpoints | ⏳ Vehicle-to-template matching, no-history rule, migration | ✅ Registry names and samples (#41) | ⏳ Vehicle page |

Open and planned tasks with priorities are in the [backlog](https://github.com/OshriPolad/car-maintenance-tracker/issues?q=is%3Aissue+label%3Abacklog+sort%3Acreated-asc). Each member's detailed responsibilities and progress are in [`docs/ai-prompts/`](ai-prompts/), and the task of every sprint is in `docs/ai-prompts/sprint-N/`. Update your row and your prompt file when a PR is merged.
