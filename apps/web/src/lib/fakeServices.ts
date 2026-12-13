// FAKE answers for the service endpoints, only for building the vehicle page before the real API
// exists (see the switch in services.ts). The services, intervals and prices below are made up
// for testing the screen. They are NOT car-maintenance facts, and are never used in production.
import type {
  CreateServiceRecordsRequest,
  DueStatus,
  ServiceRecordResponse,
  ServiceTemplateItem,
  VehicleResponse,
} from "@cmt/shared";
import type { NextServicesData, ScheduledService } from "./services";
import { getVehicle } from "./vehicles";

const DELAY_MS = 400;
const DUE_SOON_KM = 2000;

const ITEMS: ServiceTemplateItem[] = [
  {
    id: "fake-oil",
    name: "החלפת שמן ומסנן שמן",
    intervalKm: 15000,
    intervalMonths: 12,
    actions: ["החלפת שמן", "החלפת מסנן שמן"],
    parts: [
      { name: "שמן מנוע", quantity: 4, unit: "ליטר" },
      { name: "מסנן שמן", quantity: 1 },
    ],
    cost: { independentMin: 250, independentMax: 400, authorizedMin: 450, authorizedMax: 700 },
    verified: false,
  },
  {
    id: "fake-air",
    name: "החלפת מסנן אוויר",
    intervalKm: 30000,
    intervalMonths: 24,
    actions: ["החלפת מסנן אוויר"],
    parts: [{ name: "מסנן אוויר", quantity: 1 }],
    cost: { independentMin: 80, independentMax: 150, authorizedMin: 150, authorizedMax: 250 },
    verified: true,
  },
  {
    id: "fake-brakes",
    name: "בדיקת רפידות בלם",
    intervalKm: 40000,
    intervalMonths: null,
    actions: ["בדיקה והחלפה לפי הצורך"],
    parts: [{ name: "רפידות בלם", quantity: 4 }],
    cost: { independentMin: 400, independentMax: 700, authorizedMin: 700, authorizedMax: 1100 },
    verified: false,
  },
];

const records = new Map<string, ServiceRecordResponse[]>();
let nextId = 1;

function wait<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), DELAY_MS));
}

function recordsOf(vehicleId: string): ServiceRecordResponse[] {
  return records.get(vehicleId) ?? [];
}

function addMonths(isoDate: string, months: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

function schedule(vehicle: VehicleResponse): ScheduledService[] {
  return ITEMS.map((item) => {
    const interval = item.intervalKm ?? 0;
    const last = recordsOf(vehicle.id)
      .filter((record) => record.serviceKey === item.id)
      .sort((a, b) => b.km - a.km)[0];
    const knownKm = last?.km ?? vehicle.lastServiceKm ?? null;
    const assumed = knownKm === null;
    // Not known: assume the vehicle was serviced on schedule, so the last one was the latest multiple.
    const baseKm = knownKm ?? Math.floor(vehicle.currentKm / interval) * interval;
    const dueAtKm = baseKm + interval;
    const lastDate = last?.date ?? vehicle.lastServiceDate ?? null;
    const remaining = dueAtKm - vehicle.currentKm;
    const status: DueStatus =
      remaining < 0 ? "overdue" : remaining < DUE_SOON_KM ? "due-soon" : "ok";

    return {
      item,
      dueAtKm,
      dueAtDate: lastDate && item.intervalMonths ? addMonths(lastDate, item.intervalMonths) : null,
      status,
      costMin: item.cost?.independentMin ?? null,
      costMax: item.cost?.authorizedMax ?? null,
      verified: item.verified ?? false,
      assumed,
    };
  });
}

export async function fakeGetNextServices(vehicleId: string): Promise<NextServicesData> {
  const vehicle = await getVehicle(vehicleId);
  // Add ?fake=none to the page address to see the "no schedule for this model" state.
  if (new URLSearchParams(window.location.search).get("fake") === "none") {
    return wait({ match: "no-template", templateName: null, scheduled: [], askGarage: [] });
  }
  return wait({
    match: "matched",
    templateName: "דגם לדוגמה (נתוני בדיקה)",
    scheduled: schedule(vehicle),
    askGarage: [
      {
        item: {
          id: "fake-coolant",
          name: "נוזל קירור",
          intervalKm: null,
          intervalMonths: null,
          actions: ["בדיקת מצב הנוזל"],
          parts: [],
        },
        askGarage: true,
        notes: "היצרן לא מגדיר מחזור קבוע. כדאי לשאול במוסך מתי להחליף.",
        costMin: null,
        costMax: null,
        verified: false,
      },
    ],
  });
}

export function fakeListServiceRecords(vehicleId: string): Promise<ServiceRecordResponse[]> {
  return wait(recordsOf(vehicleId).map((record) => ({ ...record })));
}

export function fakeCreateServiceRecords(
  vehicleId: string,
  request: CreateServiceRecordsRequest,
): Promise<ServiceRecordResponse[]> {
  const created = request.serviceKeys.map((serviceKey) => ({
    id: `fake-record-${nextId++}`,
    serviceKey,
    date: request.date,
    km: request.km,
    cost: request.cost ?? null,
    notes: request.notes ?? null,
    createdAt: new Date().toISOString(),
  }));
  records.set(vehicleId, [...recordsOf(vehicleId), ...created]);
  return wait(created);
}

export function fakeDeleteServiceRecord(vehicleId: string, recordId: string): Promise<void> {
  records.set(
    vehicleId,
    recordsOf(vehicleId).filter((record) => record.id !== recordId),
  );
  return wait(undefined);
}
