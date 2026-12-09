# Reminders Design (Sprint 4 Preparation)

## 1. Overview & Architecture
Email reminders are decoupled from the stateless NestJS API and executed by a dedicated background worker process using **Redis + BullMQ** and **Resend** for transactional email delivery:

```text
[BullMQ Daily Scheduler (cron)]
        │
        ▼
[Reminder Worker (apps/api)] ──► [Prisma / PostgreSQL] (read vehicles, templates, history, reminders)
        │
        ├──► [Shared Service Engine (@cmt/shared)] (compute next due km / due date)
        │
        └──► [Resend API] ──► Owner Email (HTML template)
```

---

## 2. Reminder Types & Trigger Rules

A daily scheduled job (`08:00 Asia/Jerusalem`) scans active vehicles and evaluates three reminder categories:

| Reminder Type | Source of Target | Trigger Condition (Lead Window) |
|---|---|---|
| **Service Due by Mileage (`SERVICE`)** | `@cmt/shared` `getNextServices()` (`dueKm`) vs. `vehicle.currentKm` | Triggered when remaining distance is `<= 1,000 km` (or already overdue) and `currentKm` was updated recently enough to reflect real usage. |
| **Service Due by Date (`SERVICE`)** | `@cmt/shared` `getNextServices()` (`dueDate`) vs. current date | Triggered when `dueDate` is within **30 days** (or already overdue). |
| **Annual Test (`TEST`)** | `testValidUntil` from `PlateLookupCache` / `Vehicle` | Triggered **30 days** before `testValidUntil`, with a follow-up **7 days** before expiration if still unresolved. |

*(Optional future addition per roadmap: monthly `UPDATE_KM` prompt if `kmUpdatedAt` is older than 30 days.)*

---

## 3. Email Content (Resend HTML Template)
Each reminder email is sent via Resend using a concise, mobile-friendly HTML template containing:
* **Subject line:** Clear action + vehicle identifier (e.g., `תזכורת תחזוקה: טיפול תקופתי מתקרב ל-Hyundai i20 (220-12-602)` or `תזכורת טסט שנתי בעוד 30 יום`).
* **Vehicle context:** Make, model, year, and masked/formatted plate number.
* **What is due & when:** Reminder type (`SERVICE` or `TEST`), target mileage (`dueKm`) and/or target date (`dueDate` / `testValidUntil`), plus the expected service items and estimated cost range from the vehicle template.
* **Call to action:** Direct link to the vehicle page in the web app (`[https://car-maintenance-tracker-nine.vercel.app/vehicles/:id](https://car-maintenance-tracker-nine.vercel.app/vehicles/:id)`) to log the completed service or update mileage.
* **Privacy & security:** No sensitive tokens or raw internal IDs exposed in email bodies; plates are never written to application logs.

---

## 4. Deduplication & Idempotency
To guarantee the user never receives duplicate emails for the same upcoming milestone:
1. **Deterministic Deduplication Key / DB Check:** Before enqueueing or sending, the worker checks the `Reminder` table for an existing `PENDING` or `SENT` record matching `(vehicleId, type, targetKey)` — where `targetKey` represents the specific milestone (e.g., `serviceKey + dueKm/dueDate` or `TEST + testValidUntil` + lead window `30d`/`7d`).
2. **BullMQ Job ID:** Jobs enqueued to the email-delivery queue use a deterministic `jobId` (`reminder:${reminderId}`), preventing duplicate queue entries if the daily scanner runs twice.
3. **State Transitions:** A `Reminder` row is created with status `PENDING` prior to calling Resend, and updated to `SENT` (with `sentAt` timestamp) only after Resend confirms acceptance.

---

## 5. Worker Infrastructure & Reliability Requirements
* **Redis + BullMQ:**
  * Redis instance configured in Docker Compose (local) and managed Redis on Render (production).
  * Separate worker entrypoint in `apps/api` (`worker.ts`) running alongside the web service so heavy batch processing never blocks HTTP requests.
  * Repeatable daily cron job (`America/New_York` / `Asia/Jerusalem` TZ-aware) + a `send-reminder-email` queue.
* **Resend Integration & Retries:**
  * Environment variables: `RESEND_API_KEY` and verified sender `REMINDER_FROM_EMAIL` (never committed to Git).
  * BullMQ retry policy: `attempts: 3` with exponential backoff (`backoff: { type: 'exponential', delay: 60_000 }`) for transient `429`/`5xx` Resend errors.
  * Failed jobs after max retries are marked `FAILED` in `Reminder` and reported to Sentry for monitoring.