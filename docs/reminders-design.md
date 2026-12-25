# Reminders design

Status: implemented in sprint 4 (issue #61). Owner: Oshri (team lead, DevSecOps).

This replaces the first draft, which planned Redis, BullMQ and a separate worker. Those need a paid
Redis and a paid worker on Render. The design below gives the same guarantees (one email per
milestone, retry on failure) with what the project already runs: the API, PostgreSQL and GitHub
Actions.

## 1. How it works

```text
[GitHub Actions: daily at 06:00 UTC]
        │  POST /api/internal/reminders/run   (header x-cron-secret)
        ▼
[API: RemindersService.runDaily]
        ├──► PostgreSQL          vehicles, service records, templates, Reminder rows
        ├──► @cmt/shared engine  which services are due; which reminder and under which key
        ├──► data.gov.il         annual test date (through the existing plate lookup and its cache)
        └──► Resend              one email to the vehicle's owner
```

| Piece | File |
|---|---|
| The clock | `.github/workflows/reminders.yml` |
| Endpoint and its guard | `apps/api/src/reminders/reminders.controller.ts`, `cron-secret.guard.ts` |
| The job | `apps/api/src/reminders/reminders.service.ts` |
| Email sending | `apps/api/src/reminders/email.service.ts` |
| The user's switches (API) | `apps/api/src/reminders/reminder-settings.controller.ts`, `reminder-settings.service.ts` |
| The user's switches (web) | `apps/web/src/pages/SettingsPage.tsx` |
| What is due and the deduplication key (pure, tested) | `packages/shared/src/engine/reminders.ts` |
| Email text in Hebrew (pure, tested) | `packages/shared/src/reminder-email.ts` |

## 2. Which reminders

| Type | Sent when | Key (one email per key) |
|---|---|---|
| `SERVICE` | At least one service is "due soon" or "overdue" in the service engine: within 1,000 km or 30 days of its due point, or past it. One email lists all of them. | Every due service with its due km and date. Logging the service moves its due point, so the next milestone gets a new key. |
| `TEST` | 30 days before the annual test expires, and again 7 days before. | The expiry date and the window (`30d` or `7d`). |
| `UPDATE_KM` | The mileage of the vehicle was not updated for 30 days. Sent again every 30 days while it stays old. | The date of the last mileage update and the 30-day period number. Updating the mileage starts a new key. |

The annual test date is read from the Ministry of Transport registry. The lookup is cached for up to
30 days, so before a test reminder is sent the date is read again (at most one day old). An owner
who already renewed the test gets no email.

### The user's switches

Each user chooses which of the three kinds to get, on the web page `/settings` ("תזכורות" in the
navigation). Every email ends with a link to that page.

- API: `GET` and `PATCH /api/users/me/reminder-settings`, with the user taken from the access token.
  The body holds only `service`, `test` and `updateKm`; anything else is dropped.
- Storage: table `ReminderSettings`, one row per user. A user with no row gets the defaults: all on.
- The daily job does not even calculate a kind that is off, so no `Reminder` row is written for it.
  Turning a kind back on later sends the reminders that are due at that time.

Not in this version: insurance reminders, and switches per vehicle (the switches are per account).

## 3. No duplicates

The `Reminder` table has a unique key on `(vehicleId, type, targetKey)`.

1. The job looks for the row of the milestone. A row that is `SENT` is skipped.
2. Otherwise the row is created as `PENDING`, the email is sent, and the row becomes `SENT` with
   `sentAt`.
3. If two runs start at the same moment, both try to create the row; the database lets one win and
   the other reads the winner's row.

So the workflow can run twice, or be started by hand, without anyone getting an email twice.

## 4. Retry

- Inside a run: up to 3 tries, waiting 1 and then 3 seconds, for errors worth retrying (HTTP 429,
  5xx, network error or timeout). Other 4xx answers are not retried, because they would fail again.
- A reminder that still failed is marked `FAILED` with a short reason code (for example `http_503`)
  and reported to Sentry.
- The next daily run tries `FAILED` reminders again, up to 6 tries in total. After that the row is
  left alone.
- One vehicle that throws an unexpected error is counted and reported to Sentry; the other vehicles
  still get their reminders.

## 5. Security and privacy

- The endpoint is not public API: it is hidden from Swagger and has no user login. It accepts only
  requests that carry the shared secret in `x-cron-secret`. The comparison is constant-time. A
  missing or wrong secret answers 401 and writes a line to the security event log.
- If `REMINDERS_CRON_SECRET` is missing or shorter than 32 characters, the endpoint answers 503: a
  weak secret can never protect it.
- The endpoint is rate limited to 5 calls a minute.
- The answer and the logs hold counts only (`vehicles`, `sent`, `skipped`, `failed`, `errors`): no
  email address, no plate, no user id. Failure reasons are codes, never the provider's message.
- The email holds the owner's own plate and a link to the vehicle page. It holds no token.
- Everything taken from data is HTML-escaped before it goes into the email.

## 6. Configuration

Secrets are set by the team lead in the hosting dashboards. They are never committed, pasted into a
chat or sent in a message.

| Where | Name | Value |
|---|---|---|
| Render (API) | `RESEND_API_KEY` | API key from the Resend account. Without it the job answers 503. |
| Render (API) | `REMINDERS_CRON_SECRET` | A random string of at least 32 characters, for example the output of `openssl rand -hex 32`. |
| Render (API) | `REMINDER_FROM_EMAIL` (optional) | Sender, for example `Car Maintenance Tracker <reminders@your-domain>`. |
| Render (API) | `WEB_APP_URL` (optional) | Base URL for the link in the email. Defaults to the production web app. |
| GitHub, Actions secret | `REMINDERS_CRON_SECRET` | The same value as on Render. |
| GitHub, Actions variable | `API_URL` | `https://<render-service>.onrender.com/api` |

### Known limit: the sender address

The project has no domain of its own. Without `REMINDER_FROM_EMAIL` the job sends from Resend's
test sender (`onboarding@resend.dev`), and Resend delivers such email only to the address the Resend
account was opened with. Reminders for other users will fail with `http_403` and show up as `FAILED`
until a domain is verified in Resend and `REMINDER_FROM_EMAIL` is set. For the course demo this is
enough: the demo account uses the same address as the Resend account.

## 7. How to check it works

1. Set the configuration above.
2. In GitHub: Actions -> "Daily reminders" -> "Run workflow".
3. The job log prints the counts, for example `{"vehicles":3,"sent":1,"skipped":0,"failed":0,"errors":0}`.
4. Run it again: `sent` is 0 and `skipped` is 1.
