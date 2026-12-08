# Sprint 3 - See the next service

**Goal:** a user opens one of their vehicles and sees the next services for that exact model - what is replaced, a price range and when it is due - and can log a service they did. When we have no schedule for a model, the app says so clearly.

| Member | Task | Branch | Prompt file |
|---|---|---|---|
| Ilay | Match registry names to our files + a correct start for a vehicle with no history | `feature/vehicle-template-matching` | [ilay-vehicle-matching.md](ilay-vehicle-matching.md) |
| Daniel | Real registry names for the 26 files, rate limit on vehicle creation, reminders design | `feature/registry-names` | [daniel-registry-names.md](daniel-registry-names.md) |
| Roei | Next-services endpoint + service records | `feature/next-services-api` | [roei-next-services-api.md](roei-next-services-api.md) |
| Lior | The vehicle page: next services, log a service, edit and delete | `feature/web-vehicle-page` | [lior-vehicle-page.md](lior-vehicle-page.md) |
| Oshri | Hardening from the threat model, security reviews, end-to-end test | several | [oshri-hardening-and-review.md](oshri-hardening-and-review.md) |

## Why this sprint
Sprint 2 works on the live site, and it showed two things with real vehicles:
- The registry names a car "יונדאי טורקיה" / "I20". Our files say "Hyundai" / "i20". The names are compared exactly, so today no real vehicle gets a schedule.
- A vehicle with no service history is calculated from 0 km, so every service shows as overdue.

## Decisions taken
- When adding a vehicle we ask for the km and date of the last service, with an "I don't know" option. With "I don't know" the app assumes the vehicle was serviced on schedule so far.
- Email reminders move to sprint 4. Daniel writes the one-page design this sprint.

## Order and dependencies
1. **Day 1, three small PRs:** Ilay - the migration (two fields on Vehicle, two on ServiceTemplate). Roei - the shared types. Daniel - the first registry names, sent to Ilay.
2. **Ilay and Daniel** finish the matching: Daniel supplies the real names, Ilay builds the matching and the no-history rule.
3. **Roei** builds the endpoints on Ilay's engine. **Daniel** adds the rate limit in Roei's controller - coordinate.
4. **Lior** starts on day 1 with the last-service fields and the page layout against Roei's types, and connects the real endpoints when they are merged.
5. **Oshri** reviews every PR for security, then extends the end-to-end test.

## Everyone
- `git checkout main` and `git pull` before you start.
- Every price and interval in our data is unverified. The app must label them as estimates. If you or your family own one of the 25 vehicles, a photo of the service-plan page of the service booklet turns a file into `verified`.
- Open your PR as a Draft on day 1, so progress is visible.
- Before pushing: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`.
- Never log or paste plates, emails, tokens or passwords - not in code, not in WhatsApp, not in an AI chat.

## How to use a prompt file
Copy the whole file into a new chat with your AI (or upload the file) and fill in your skill level. It contains your role, the current state of the code and your task.
