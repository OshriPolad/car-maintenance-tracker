import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { Prisma, type Reminder, type Vehicle } from "@prisma/client";
import * as Sentry from "@sentry/nestjs";
import {
  buildReminderEmail,
  planServiceReminder,
  planTestReminder,
  planUpdateKmReminder,
  type ReminderPlan,
  type ReminderSettings,
} from "@cmt/shared";
import { PlateLookupService } from "../integrations/plate-lookup.service";
import { PrismaService } from "../prisma/prisma.service";
import { VehicleServicesService } from "../vehicles/vehicle-services.service";
import { EmailService } from "./email.service";
import { toReminderSettings } from "./reminder-settings.service";

/** Tries inside one run, for errors worth retrying (429, 5xx, network). */
export const MAX_ATTEMPTS_PER_RUN = 3;
/** After this many tries over all runs the reminder stays FAILED and is left alone. */
export const MAX_ATTEMPTS_TOTAL = 6;
/** Waits between tries inside one run. */
export const RETRY_DELAYS_MS = [1_000, 3_000];
/** Before a test reminder is sent, the registry date must be at most this old. */
const TEST_DATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WEB_URL = "https://car-maintenance-tracker-nine.vercel.app";

export interface RemindersRunSummary {
  vehicles: number;
  sent: number;
  /** Already sent earlier, or given up after too many tries. */
  skipped: number;
  failed: number;
  /** Vehicles whose check threw an unexpected error (reported to Sentry). */
  errors: number;
}

type SettingsRow = { service: boolean; test: boolean; updateKm: boolean };
type VehicleWithOwner = Vehicle & {
  user: { email: string; reminderSettings: SettingsRow | null };
};

/**
 * The daily reminders job. Owner: DevSecOps & Team Lead (Oshri). Design: docs/reminders-design.md.
 *
 * For every vehicle it asks the shared engine which reminder is due today (service due, annual
 * test, mileage not updated), leaves out the kinds the owner turned off, and sends at most one
 * email per milestone:
 * - No duplicates: the Reminder table has a unique key (vehicleId, type, targetKey). A row that is
 *   already SENT is skipped, so running the job twice a day sends nothing twice.
 * - Retry: up to 3 tries in a run for 429 / 5xx / network errors; a reminder that still failed is
 *   FAILED, reported to Sentry and tried again on the next daily run, up to 6 tries in total.
 *
 * PRIVACY: logs and the returned summary hold counts only. No email address, plate or user id.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vehicleServices: VehicleServicesService,
    private readonly plateLookup: PlateLookupService,
    private readonly email: EmailService,
  ) {}

  async runDaily(now: Date = new Date()): Promise<RemindersRunSummary> {
    if (!this.email.isConfigured()) {
      throw new ServiceUnavailableException("Email sending is not configured");
    }

    const vehicles = await this.prisma.vehicle.findMany({
      include: { user: { select: { email: true, reminderSettings: true } } },
      orderBy: { createdAt: "asc" },
    });

    const summary: RemindersRunSummary = {
      vehicles: vehicles.length,
      sent: 0,
      skipped: 0,
      failed: 0,
      errors: 0,
    };

    for (const vehicle of vehicles) {
      try {
        const settings = toReminderSettings(vehicle.user.reminderSettings);
        for (const plan of await this.planFor(vehicle, settings, now)) {
          const outcome = await this.deliver(vehicle, plan, now);
          summary[outcome] += 1;
        }
      } catch (error) {
        // One broken vehicle must not stop the reminders of everyone else.
        summary.errors += 1;
        Sentry.captureException(error);
      }
    }

    this.logger.log(JSON.stringify({ type: "reminders_run", ...summary }));
    return summary;
  }

  /**
   * The reminders this vehicle should get today (0 to 3). A kind the owner turned off is not
   * even calculated, so no Reminder row is written for it.
   */
  private async planFor(
    vehicle: Vehicle,
    settings: ReminderSettings,
    now: Date,
  ): Promise<ReminderPlan[]> {
    const plans: ReminderPlan[] = [];

    if (settings.service) {
      const next = await this.vehicleServices.getNextServicesForVehicle(vehicle, now);
      const servicePlan = planServiceReminder(next.scheduled);
      if (servicePlan) plans.push(servicePlan);
    }

    if (settings.test) {
      const testPlan = await this.planTest(vehicle, now);
      if (testPlan) plans.push(testPlan);
    }

    if (settings.updateKm) {
      const kmPlan = planUpdateKmReminder(vehicle.kmUpdatedAt.toISOString(), now);
      if (kmPlan) plans.push(kmPlan);
    }

    return plans;
  }

  /**
   * The annual test date comes from the Ministry of Transport registry (cached up to 30 days).
   * When the cached date says a reminder is due, the date is read again (at most a day old)
   * before anything is sent, so an owner who already renewed the test gets no email.
   */
  private async planTest(vehicle: Vehicle, now: Date): Promise<ReminderPlan | null> {
    let testValidUntil: string | null;
    try {
      testValidUntil = (await this.plateLookup.lookup(vehicle.plate)).testValidUntil;
      if (!planTestReminder(testValidUntil, now)) return null;
      testValidUntil = (
        await this.plateLookup.lookup(vehicle.plate, { maxAgeMs: TEST_DATE_MAX_AGE_MS })
      ).testValidUntil;
    } catch {
      // Registry down or plate not found: no test reminder today, the service reminder still goes.
      return null;
    }
    return planTestReminder(testValidUntil, now);
  }

  private async deliver(
    vehicle: VehicleWithOwner,
    plan: ReminderPlan,
    now: Date,
  ): Promise<"sent" | "skipped" | "failed"> {
    const reminder = await this.claim(vehicle.id, plan);
    if (
      reminder.status === "SENT" ||
      reminder.status === "DONE" ||
      reminder.attempts >= MAX_ATTEMPTS_TOTAL
    ) {
      return "skipped";
    }

    const webUrl = (process.env.WEB_APP_URL || DEFAULT_WEB_URL).replace(/\/+$/, "");
    const message = buildReminderEmail(
      plan,
      { make: vehicle.make, model: vehicle.model, year: vehicle.year, plate: vehicle.plate },
      `${webUrl}/vehicles/${vehicle.id}`,
      `${webUrl}/settings`,
    );

    let attempts = reminder.attempts;
    let reason = "unknown";
    for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_RUN; attempt += 1) {
      if (attempt > 0) await this.wait(RETRY_DELAYS_MS[attempt - 1] ?? 3_000);

      const result = await this.email.send({ to: vehicle.user.email, ...message });
      attempts += 1;

      if (result.ok) {
        await this.prisma.reminder.update({
          where: { id: reminder.id },
          data: { status: "SENT", sentAt: now, attempts, lastError: null },
        });
        return "sent";
      }

      reason = result.reason;
      if (!result.retryable || attempts >= MAX_ATTEMPTS_TOTAL) break;
    }

    await this.prisma.reminder.update({
      where: { id: reminder.id },
      data: { status: "FAILED", attempts, lastError: reason },
    });
    // The reason is a code such as "http_500": no address and no body reach Sentry.
    Sentry.captureMessage(`Reminder email failed: ${reason}`, "error");
    return "failed";
  }

  /**
   * Finds the row of this milestone or creates it as PENDING. Two runs at the same moment both
   * try to create it; the unique key lets one win and the other reads the winner's row.
   */
  private async claim(vehicleId: string, plan: ReminderPlan): Promise<Reminder> {
    const key = {
      vehicleId_type_targetKey: { vehicleId, type: plan.type, targetKey: plan.targetKey },
    };
    const existing = await this.prisma.reminder.findUnique({ where: key });
    if (existing) return existing;

    try {
      return await this.prisma.reminder.create({
        data: {
          vehicleId,
          type: plan.type,
          targetKey: plan.targetKey,
          dueDate: plan.dueDate ? new Date(`${plan.dueDate}T00:00:00.000Z`) : null,
          dueKm: plan.dueKm,
          status: "PENDING",
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return this.prisma.reminder.findUniqueOrThrow({ where: key });
      }
      throw error;
    }
  }

  /** Separate method so tests can replace the wait. */
  protected wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
