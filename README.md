# מערכת לניטור טיפולים לרכב ולאופנוע (Car Maintenance Tracker)

**האתר החי:** <https://car-maintenance-tracker-nine.vercel.app>

## מהי המערכת

אפליקציית ווב בעברית, מותאמת לנייד, שעונה לבעל רכב על שלוש שאלות: **מה** הטיפול הבא, **מתי** הוא צריך להתבצע, ו**כמה** הוא אמור לעלות. מקלידים מספר רישוי, המערכת שולפת את פרטי הרכב ממאגר משרד התחבורה, ומציגה את הטיפולים הבאים לפי הדגם, הקילומטראז' והזמן, עם פעולות, חלקים וטווח מחיר משוער בשקלים.

## את מי היא משרתת

בעלי רכבים ואופנועים פרטיים בישראל, בעיקר מי שאינו בקיא במכונאות ורוצה לדעת מראש מה נדרש לרכב שלו ולשמור תיעוד של מה שבוצע.

## מצב הפרויקט (דצמבר 2026)

| | מצב |
|---|---|
| הרשמה והתחברות | **פועל באתר החי** |
| הוספת רכב או אופנוע לפי מספר רישוי | **פועל באתר החי** |
| נתוני טיפולים: 28 קבצים לכלי רכב נפוצים בישראל, 246 טיפולים | **נטען לבסיס הנתונים** (טרם אומת מול ספרי רכב) |
| הטיפולים הבאים, תיעוד טיפול, עמוד הרכב | בפיתוח (ספרינט 3) |
| תזכורות בדוא"ל | מתוכנן (ספרינט 4) |

תהליך העבודה: ענף `main` מוגן. כל שינוי נכנס דרך Pull Request, עם אישור של חבר צוות אחר וחמש בדיקות אוטומטיות (בדיקות ו-build, CodeQL, Gitleaks, pnpm audit, Playwright). פריסה אוטומטית ל-Vercel ול-Render אחרי כל מיזוג.

## מסמכי הגשת האמצע

| מסמך | קישור |
|---|---|
| הצעה והיקף | [docs/01-proposal.md](docs/01-proposal.md) |
| דרישות: סיפורי משתמש, בדיקות קבלה, Use Case | [docs/03-requirements.md](docs/03-requirements.md) |
| Backlog: לוח GitHub Projects, עם עדיפות לכל משימה | [https://github.com/users/OshriPolad/projects/1](https://github.com/users/OshriPolad/projects/1) ([כרשימת Issues](https://github.com/OshriPolad/car-maintenance-tracker/issues?q=is%3Aissue+label%3Abacklog+sort%3Acreated-asc)) |
| תכן המערכת: ארכיטקטורה, רכיבים, תבנית תכן, חלופות, חלוקת החלטות ומשימות | [docs/04-design.md](docs/04-design.md) |
| תרשים Use Case | [docs/diagrams/use-case-diagram.png](docs/diagrams/use-case-diagram.png) |
| תרשים מחלקות (Class) | [docs/diagrams/class-diagram.png](docs/diagrams/class-diagram.png) |
| תרשים רצף (Sequence) | [docs/diagrams/sequence-diagram.png](docs/diagrams/sequence-diagram.png) |
| סקיצת המסך הראשי | [docs/ui-sketch.png](docs/ui-sketch.png) |
| תיעוד השימוש ב-AI: כלים, גרסאות ואימות | [docs/ai-usage.md](docs/ai-usage.md) |

## הצוות

| חבר צוות | תפקיד | GitHub |
|---|---|---|
| אושרי פולד | ראש צוות, DevSecOps | [@OshriPolad](https://github.com/OshriPolad) |
| רועי ליניק | Backend: API והזדהות | [@roilinik](https://github.com/roilinik) |
| אילי מורדן | בסיס נתונים ומנוע הטיפולים | [@elaymor-d](https://github.com/elaymor-d) |
| דניאל זהבי | אינטגרציות ותזכורות | [@danielzehavi](https://github.com/danielzehavi) |
| ליאור בן אדיבא | Frontend | [@liorbenadiva](https://github.com/liorbenadiva) |

פירוט מי אחראי על מה, עם קישור לכל Pull Request: [docs/04-design.md, סעיף 7](docs/04-design.md#7-חלוקת-החלטות-ומשימות).

---

# For developers

## Stack
React + Vite + TypeScript + Tailwind · NestJS · PostgreSQL + Prisma · Redis + BullMQ · Docker Compose · GitHub Actions · pnpm workspaces

## Repo structure
```
apps/web            React frontend (Vite)                 → http://localhost:5173
apps/api            NestJS API (+ daily reminders job)     → http://localhost:3000/api
packages/shared     Shared types + the service engine (pure TypeScript)
data/               Service template data (one JSON per vehicle model)
docs/               Proposal, AI prompts, architecture
```

## Prerequisites
- Node.js 22 (see `.nvmrc`)
- pnpm: `corepack enable` (pnpm comes with Node through corepack)
- Docker Desktop
- Git

## Getting started
```bash
git clone https://github.com/OshriPolad/car-maintenance-tracker.git
cd car-maintenance-tracker

cp .env.example .env              # root env (used by docker compose)
cp .env.example apps/api/.env     # API env (used by Prisma and NestJS)

pnpm install                      # install everything (also generates the Prisma client)
pnpm db:up                        # start PostgreSQL + Redis in Docker
pnpm db:migrate                   # create the database tables
pnpm dev                          # run web + api + shared in watch mode
```
On Windows PowerShell use `copy` instead of `cp`.

Then open:
- Web: http://localhost:5173 (should show `API: ok` and `Database: up`)
- API health: http://localhost:3000/api/health
- API docs (Swagger): http://localhost:3000/api/docs

## Common commands
| Command | What it does |
|---|---|
| `pnpm dev` | Run all apps in development mode |
| `pnpm build` | Build everything |
| `pnpm test` | Run all tests |
| `pnpm lint` | Check code style and common bugs |
| `pnpm typecheck` | TypeScript type check |
| `pnpm format` | Auto-format all files |
| `pnpm db:up` / `pnpm db:down` | Start / stop PostgreSQL and Redis |
| `pnpm db:migrate` | Apply Prisma schema changes to the database |
| `pnpm db:seed` | Seed the database with test user, vehicles, and sample data (local database only; it refuses to run anywhere else) |
| `pnpm db:studio` | Open a visual database browser |
| `pnpm --filter @cmt/web add <pkg>` | Add a package to one app (`@cmt/api`, `@cmt/shared`) |

## More docs
- [Threat model (STRIDE)](docs/security/threat-model.md)
- [How the service data was collected and checked](docs/data-collection-method.md)
- [Reminders design](docs/reminders-design.md)
- [Team, roles and progress](docs/team.md)
- [AI prompts per role](docs/ai-prompts/)
- [Service data collection guide](data/service-templates/README.md)
- [Deployment](docs/deployment.md)
- [Security](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

## License
MIT

## Test Login (after `pnpm db:seed`)
- **Email:** `test@cmt.local`
- **Password:** `Password123!`
