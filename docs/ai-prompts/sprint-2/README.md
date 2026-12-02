# Sprint 2 - Add a vehicle end to end

**Goal:** a real user registers, logs in, types a license plate, confirms the details found in data.gov.il, enters the mileage and sees the vehicle in "my vehicles" - on the live site, saved in the database.

| Member | Task | Branch | Prompt file |
|---|---|---|---|
| Roei | Vehicles API (CRUD, per-user access) | `feature/vehicles-api` | [roei-vehicles-api.md](roei-vehicles-api.md) |
| Daniel | Plate lookup: login required, cache, test-expiry date | `feature/lookup-hardening` | [daniel-lookup-hardening.md](daniel-lookup-hardening.md) |
| Ilay | Service data into the database + engine tests | `feature/service-templates-loader` | [ilay-templates-loader.md](ilay-templates-loader.md) |
| Lior | Real login, protected routes, "add vehicle" flow | `feature/web-auth-add-vehicle` | [lior-real-auth-add-vehicle.md](lior-real-auth-add-vehicle.md) |
| Oshri | Security reviews, threat model, web security headers, e2e smoke test | several | [oshri-security-and-e2e.md](oshri-security-and-e2e.md) |

## Order and dependencies
1. **Roei first, a small PR:** the request/response types for vehicles in `@cmt/shared`. Lior builds against them.
2. **In parallel:** Roei (endpoints), Daniel (lookup), Ilay (data + engine), Lior (real login, then the add-vehicle screens).
3. **Daniel and Ilay** agree on the `PlateLookupCache` model. **Daniel and Roei** both work in `apps/api/src/integrations/` - coordinate.
4. **Lior connects the add-vehicle flow** when Roei's and Daniel's PRs are merged.
5. **Oshri** reviews every PR for security, then adds the e2e smoke test of the whole flow.

## Everyone
- The service data for the 25 most common vehicles is already in `data/service-templates/` (see `INDEX.md`). If you or your family own one of them, photograph the service-plan page of the service booklet and send it to Oshri: it is how a file becomes `verified`.
- Open your PR as a Draft on day 1, so progress is visible.
- Before pushing: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`.

## How to use a prompt file
Copy the whole file into a new chat with your AI (or upload the file) and fill in your skill level. It contains your role, the current state of the code and your task.
