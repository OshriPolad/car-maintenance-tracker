import type { ReminderSettings, UpdateReminderSettingsRequest } from "@cmt/shared";
import { apiGet, apiPatch } from "./api";

export type { ReminderSettings };

/** Which reminder emails the logged-in user gets. A new user has all of them on. */
export function getReminderSettings(): Promise<ReminderSettings> {
  return apiGet<ReminderSettings>("/users/me/reminder-settings");
}

/** Turns one or more kinds of reminder on or off. Returns the saved switches. */
export function updateReminderSettings(
  changes: UpdateReminderSettingsRequest,
): Promise<ReminderSettings> {
  return apiPatch<ReminderSettings>("/users/me/reminder-settings", changes);
}
