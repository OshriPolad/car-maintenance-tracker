import { ServiceUnavailableException } from "@nestjs/common";
import { Prisma, type Reminder, type Vehicle } from "@prisma/client";
import type { NextService, NextServicesResponse, ServiceTemplateItem } from "@cmt/shared";
import type { PlateLookupService } from "../integrations/plate-lookup.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { VehicleServicesService } from "../vehicles/vehicle-services.service";
import type { EmailService } from "./email.service";
import { MAX_ATTEMPTS_PER_RUN, MAX_ATTEMPTS_TOTAL, RemindersService } from "./reminders.service";

jest.mock("@sentry/nestjs", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));

const NOW = new Date("2026-12-25T06:00:00.000Z");
const OWNER_EMAIL = "owner@example.test";

type VehicleRow = Vehicle & { user: { email: string } };

function vehicleRow(id: string, plate = "12345678"): VehicleRow {
  return {
    id,
    userId: "user-1",
    plate,
    make: "Hyundai",
    model: "i20",
    year: 2019,
    vehicleType: "CAR",
    fuelType: "PETROL",
    currentKm: 29500,
    kmUpdatedAt: NOW,
    lastServiceKm: 15000,
    lastServiceDate: null,
    createdAt: NOW,
    updatedAt: NOW,
    user: { email: OWNER_EMAIL },
  };
}

const oilItem: ServiceTemplateItem = {
  id: "oil-change",
  name: "החלפת שמן ומסנן",
  intervalKm: 15000,
  intervalMonths: 12,
  actions: [],
  parts: [],
  verified: false,
};

function nextServices(status: NextService["status"]): NextServicesResponse {
  return {
    match: "matched",
    templateName: "Hyundai i20 (2019-2020)",
    scheduled: [
      {
        item: oilItem,
        dueAtKm: 30000,
        dueAtDate: null,
        status,
        costMin: 449,
        costMax: 650,
        verified: false,
      },
    ],
    askGarage: [],
  };
}

const SERVICE_KEY = "service:oil-change@30000/-";

function reminderRow(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: "reminder-1",
    vehicleId: "vehicle-1",
    type: "SERVICE",
    targetKey: SERVICE_KEY,
    dueDate: null,
    dueKm: 30000,
    status: "PENDING",
    attempts: 0,
    lastError: null,
    sentAt: null,
    createdAt: NOW,
    ...overrides,
  };
}

/** RemindersService with the waits between retries removed. */
class TestRemindersService extends RemindersService {
  readonly waits: number[] = [];
  protected override wait(ms: number): Promise<void> {
    this.waits.push(ms);
    return Promise.resolve();
  }
}

describe("RemindersService", () => {
  const prismaMock = {
    vehicle: { findMany: jest.fn() },
    reminder: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  const vehicleServicesMock = { getNextServicesForVehicle: jest.fn() };
  const plateLookupMock = { lookup: jest.fn() };
  const emailMock = { isConfigured: jest.fn(), send: jest.fn() };
  let service: TestRemindersService;

  beforeEach(() => {
    jest.resetAllMocks();
    emailMock.isConfigured.mockReturnValue(true);
    emailMock.send.mockResolvedValue({ ok: true });
    prismaMock.vehicle.findMany.mockResolvedValue([vehicleRow("vehicle-1")]);
    prismaMock.reminder.findUnique.mockResolvedValue(null);
    prismaMock.reminder.create.mockImplementation(({ data }: { data: Partial<Reminder> }) =>
      Promise.resolve(reminderRow(data)),
    );
    prismaMock.reminder.update.mockResolvedValue(reminderRow());
    vehicleServicesMock.getNextServicesForVehicle.mockResolvedValue(nextServices("due-soon"));
    // Test date far away: no test reminder unless a test sets one.
    plateLookupMock.lookup.mockResolvedValue({ testValidUntil: "2027-12-01T00:00:00.000Z" });

    service = new TestRemindersService(
      prismaMock as unknown as PrismaService,
      vehicleServicesMock as unknown as VehicleServicesService,
      plateLookupMock as unknown as PlateLookupService,
      emailMock as unknown as EmailService,
    );
  });

  it("refuses to run when email sending is not configured", async () => {
    emailMock.isConfigured.mockReturnValue(false);
    await expect(service.runDaily(NOW)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prismaMock.vehicle.findMany).not.toHaveBeenCalled();
  });

  it("sends nothing when no service is due and the test is far away", async () => {
    vehicleServicesMock.getNextServicesForVehicle.mockResolvedValue(nextServices("ok"));
    await expect(service.runDaily(NOW)).resolves.toEqual({
      vehicles: 1,
      sent: 0,
      skipped: 0,
      failed: 0,
      errors: 0,
    });
    expect(emailMock.send).not.toHaveBeenCalled();
    expect(prismaMock.reminder.create).not.toHaveBeenCalled();
  });

  it("sends a service reminder to the owner and marks the row SENT", async () => {
    const summary = await service.runDaily(NOW);

    expect(summary).toMatchObject({ sent: 1, skipped: 0, failed: 0, errors: 0 });
    expect(prismaMock.reminder.create).toHaveBeenCalledWith({
      data: {
        vehicleId: "vehicle-1",
        type: "SERVICE",
        targetKey: SERVICE_KEY,
        dueDate: null,
        dueKm: 30000,
        status: "PENDING",
      },
    });
    expect(emailMock.send).toHaveBeenCalledTimes(1);
    const sent = emailMock.send.mock.calls[0][0] as { to: string; subject: string; text: string };
    expect(sent.to).toBe(OWNER_EMAIL);
    expect(sent.subject).toContain("Hyundai i20 2019");
    expect(sent.text).toContain("/vehicles/vehicle-1");
    expect(prismaMock.reminder.update).toHaveBeenCalledWith({
      where: { id: "reminder-1" },
      data: { status: "SENT", sentAt: NOW, attempts: 1, lastError: null },
    });
  });

  it("does not send the same milestone twice", async () => {
    prismaMock.reminder.findUnique.mockResolvedValue(reminderRow({ status: "SENT", attempts: 1 }));
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 0, skipped: 1 });
    expect(emailMock.send).not.toHaveBeenCalled();
    expect(prismaMock.reminder.create).not.toHaveBeenCalled();
  });

  it("retries a retryable failure inside the run and succeeds", async () => {
    emailMock.send
      .mockResolvedValueOnce({ ok: false, retryable: true, reason: "http_500" })
      .mockResolvedValueOnce({ ok: true });
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 1, failed: 0 });
    expect(emailMock.send).toHaveBeenCalledTimes(2);
    expect(service.waits).toEqual([1000]);
    expect(prismaMock.reminder.update).toHaveBeenCalledWith({
      where: { id: "reminder-1" },
      data: { status: "SENT", sentAt: NOW, attempts: 2, lastError: null },
    });
  });

  it("marks FAILED after three retryable failures in one run", async () => {
    emailMock.send.mockResolvedValue({ ok: false, retryable: true, reason: "http_503" });
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 0, failed: 1 });
    expect(emailMock.send).toHaveBeenCalledTimes(MAX_ATTEMPTS_PER_RUN);
    expect(prismaMock.reminder.update).toHaveBeenCalledWith({
      where: { id: "reminder-1" },
      data: { status: "FAILED", attempts: 3, lastError: "http_503" },
    });
  });

  it("does not retry a failure that would repeat (4xx)", async () => {
    emailMock.send.mockResolvedValue({ ok: false, retryable: false, reason: "http_422" });
    await service.runDaily(NOW);
    expect(emailMock.send).toHaveBeenCalledTimes(1);
    expect(prismaMock.reminder.update).toHaveBeenCalledWith({
      where: { id: "reminder-1" },
      data: { status: "FAILED", attempts: 1, lastError: "http_422" },
    });
  });

  it("tries a FAILED reminder again on the next run", async () => {
    prismaMock.reminder.findUnique.mockResolvedValue(
      reminderRow({ status: "FAILED", attempts: 3, lastError: "http_503" }),
    );
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 1 });
    expect(prismaMock.reminder.update).toHaveBeenCalledWith({
      where: { id: "reminder-1" },
      data: { status: "SENT", sentAt: NOW, attempts: 4, lastError: null },
    });
  });

  it("gives up after the total number of tries", async () => {
    prismaMock.reminder.findUnique.mockResolvedValue(
      reminderRow({ status: "FAILED", attempts: MAX_ATTEMPTS_TOTAL }),
    );
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 0, skipped: 1, failed: 0 });
    expect(emailMock.send).not.toHaveBeenCalled();
  });

  it("stops at the total limit in the middle of a run", async () => {
    prismaMock.reminder.findUnique.mockResolvedValue(
      reminderRow({ status: "FAILED", attempts: MAX_ATTEMPTS_TOTAL - 1 }),
    );
    emailMock.send.mockResolvedValue({ ok: false, retryable: true, reason: "http_500" });
    await service.runDaily(NOW);
    expect(emailMock.send).toHaveBeenCalledTimes(1);
  });

  it("reads the winner's row when another run created the reminder first", async () => {
    prismaMock.reminder.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    prismaMock.reminder.findUniqueOrThrow.mockResolvedValue(
      reminderRow({ status: "SENT", attempts: 1 }),
    );
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 0, skipped: 1, errors: 0 });
    expect(emailMock.send).not.toHaveBeenCalled();
  });

  it("sends a test reminder after reading the registry date again", async () => {
    vehicleServicesMock.getNextServicesForVehicle.mockResolvedValue(nextServices("ok"));
    plateLookupMock.lookup.mockResolvedValue({ testValidUntil: "2027-01-20T00:00:00.000Z" });

    const summary = await service.runDaily(NOW);

    expect(summary).toMatchObject({ sent: 1 });
    expect(plateLookupMock.lookup).toHaveBeenNthCalledWith(1, "12345678");
    expect(plateLookupMock.lookup).toHaveBeenNthCalledWith(2, "12345678", {
      maxAgeMs: 24 * 60 * 60 * 1000,
    });
    expect(prismaMock.reminder.create).toHaveBeenCalledWith({
      data: {
        vehicleId: "vehicle-1",
        type: "TEST",
        targetKey: "test:2027-01-20:30d",
        dueDate: new Date("2027-01-20T00:00:00.000Z"),
        dueKm: null,
        status: "PENDING",
      },
    });
  });

  it("sends no test reminder when the fresh registry date shows the test was renewed", async () => {
    vehicleServicesMock.getNextServicesForVehicle.mockResolvedValue(nextServices("ok"));
    plateLookupMock.lookup
      .mockResolvedValueOnce({ testValidUntil: "2027-01-20T00:00:00.000Z" })
      .mockResolvedValueOnce({ testValidUntil: "2028-01-20T00:00:00.000Z" });
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 0, skipped: 0 });
    expect(emailMock.send).not.toHaveBeenCalled();
  });

  it("still sends the service reminder when the registry is down", async () => {
    plateLookupMock.lookup.mockRejectedValue(new Error("registry down"));
    const summary = await service.runDaily(NOW);
    expect(summary).toMatchObject({ sent: 1, errors: 0 });
    expect(emailMock.send).toHaveBeenCalledTimes(1);
  });

  it("keeps going when one vehicle throws, and counts it", async () => {
    prismaMock.vehicle.findMany.mockResolvedValue([
      vehicleRow("vehicle-1"),
      vehicleRow("vehicle-2"),
    ]);
    vehicleServicesMock.getNextServicesForVehicle
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(nextServices("overdue"));
    const summary = await service.runDaily(NOW);
    expect(summary).toEqual({ vehicles: 2, sent: 1, skipped: 0, failed: 0, errors: 1 });
  });

  it("returns counts only: no email address or plate in the summary", async () => {
    const summary = await service.runDaily(NOW);
    const text = JSON.stringify(summary);
    expect(text).not.toContain(OWNER_EMAIL);
    expect(text).not.toContain("12345678");
  });
});
