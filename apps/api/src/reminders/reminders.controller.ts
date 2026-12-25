import { Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { CronSecretGuard } from "./cron-secret.guard";
import { type RemindersRunSummary, RemindersService } from "./reminders.service";

/**
 * Internal endpoint: POST /api/internal/reminders/run
 *
 * Called once a day by the GitHub Actions workflow .github/workflows/reminders.yml. It is not
 * part of the public API (hidden from Swagger) and is protected by a shared secret, not by a
 * user login. The answer holds counts only.
 */
@ApiExcludeController()
@Controller("internal/reminders")
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Post("run")
  @HttpCode(HttpStatus.OK)
  @UseGuards(CronSecretGuard)
  // One run a day is expected; a handful a minute is enough for a manual re-run.
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  run(): Promise<RemindersRunSummary> {
    return this.reminders.runDaily();
  }
}
