import { Injectable } from "@nestjs/common";
import {
  DEFAULT_REMINDER_SETTINGS,
  type ReminderSettings,
  type UpdateReminderSettingsRequest,
} from "@cmt/shared";
import { PrismaService } from "../prisma/prisma.service";

/** Allow-list: only the three switches ever leave the database row. */
export function toReminderSettings(
  row: { service: boolean; test: boolean; updateKm: boolean } | null | undefined,
): ReminderSettings {
  if (!row) return { ...DEFAULT_REMINDER_SETTINGS };
  return { service: row.service, test: row.test, updateKm: row.updateKm };
}

/**
 * Which reminder emails a user wants. The user id always comes from the access token, never
 * from the request, so a user can read and change only their own switches.
 * A user who never saved a choice has no row and gets the defaults (everything on).
 */
@Injectable()
export class ReminderSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<ReminderSettings> {
    const row = await this.prisma.reminderSettings.findUnique({ where: { userId } });
    return toReminderSettings(row);
  }

  async update(userId: string, changes: UpdateReminderSettingsRequest): Promise<ReminderSettings> {
    // Copy the three known fields only: nothing else from the body can reach the database.
    const data = {
      ...(typeof changes.service === "boolean" ? { service: changes.service } : {}),
      ...(typeof changes.test === "boolean" ? { test: changes.test } : {}),
      ...(typeof changes.updateKm === "boolean" ? { updateKm: changes.updateKm } : {}),
    };
    const row = await this.prisma.reminderSettings.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return toReminderSettings(row);
  }
}
