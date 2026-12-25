import type { PrismaService } from "../prisma/prisma.service";
import { ReminderSettingsService, toReminderSettings } from "./reminder-settings.service";

const USER_ID = "00000000-0000-0000-0000-000000000001";
const row = { userId: USER_ID, service: true, test: false, updateKm: true, updatedAt: new Date() };

describe("ReminderSettingsService", () => {
  const prismaMock = { reminderSettings: { findUnique: jest.fn(), upsert: jest.fn() } };
  const service = new ReminderSettingsService(prismaMock as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("gives everything on to a user who never saved a choice", async () => {
    prismaMock.reminderSettings.findUnique.mockResolvedValue(null);
    await expect(service.get(USER_ID)).resolves.toEqual({
      service: true,
      test: true,
      updateKm: true,
    });
    expect(prismaMock.reminderSettings.findUnique).toHaveBeenCalledWith({
      where: { userId: USER_ID },
    });
  });

  it("returns the saved switches and nothing else from the row", async () => {
    prismaMock.reminderSettings.findUnique.mockResolvedValue(row);
    await expect(service.get(USER_ID)).resolves.toEqual({
      service: true,
      test: false,
      updateKm: true,
    });
  });

  it("changes only the switches that were sent", async () => {
    prismaMock.reminderSettings.upsert.mockResolvedValue({ ...row, updateKm: false });
    await expect(service.update(USER_ID, { updateKm: false })).resolves.toEqual({
      service: true,
      test: false,
      updateKm: false,
    });
    expect(prismaMock.reminderSettings.upsert).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      create: { userId: USER_ID, updateKm: false },
      update: { updateKm: false },
    });
  });

  it("never passes unknown fields of the body to the database", async () => {
    prismaMock.reminderSettings.upsert.mockResolvedValue(row);
    const body = { service: false, userId: "someone-else", role: "ADMIN" } as unknown as {
      service: boolean;
    };
    await service.update(USER_ID, body);
    expect(prismaMock.reminderSettings.upsert).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      create: { userId: USER_ID, service: false },
      update: { service: false },
    });
  });

  it("toReminderSettings copies the three switches only", () => {
    expect(toReminderSettings(row)).toEqual({ service: true, test: false, updateKm: true });
    expect(toReminderSettings(undefined)).toEqual({ service: true, test: true, updateKm: true });
  });
});
