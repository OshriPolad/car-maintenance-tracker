import type {
  CreateServiceRecordsRequest,
  NextService,
  NextServicesResponse,
  ServiceRecordResponse,
} from "@cmt/shared";
import { apiDelete, apiGet, apiPost } from "./api";
import type { StatusMessages } from "./errors";
import {
  fakeCreateServiceRecords,
  fakeDeleteServiceRecord,
  fakeGetNextServices,
  fakeListServiceRecords,
} from "./fakeServices";

// ONE switch for the whole sprint: with VITE_FAKE_SERVICES=true in apps/web/.env.local the service
// endpoints are answered by lib/fakeServices.ts, so the page can be built before the API exists.
// The vehicle endpoints (get, update, delete) are real already and are never faked.
// When the real endpoints are merged, remove the variable (and delete lib/fakeServices.ts).
const USE_FAKE = import.meta.env.VITE_FAKE_SERVICES === "true";

/**
 * A scheduled service. `assumed` is true when the date or km of the last service was not given,
 * so the API assumed the vehicle was serviced on schedule.
 * TODO: remove this extra field when `assumed` is added to NextService in @cmt/shared.
 */
export type ScheduledService = NextService & { assumed?: boolean };

export type NextServicesData = Omit<NextServicesResponse, "scheduled"> & {
  scheduled: ScheduledService[];
};

export function getNextServices(vehicleId: string): Promise<NextServicesData> {
  if (USE_FAKE) return fakeGetNextServices(vehicleId);
  return apiGet<NextServicesData>(`/vehicles/${encodeURIComponent(vehicleId)}/next-services`);
}

export function listServiceRecords(vehicleId: string): Promise<ServiceRecordResponse[]> {
  if (USE_FAKE) return fakeListServiceRecords(vehicleId);
  return apiGet<ServiceRecordResponse[]>(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records`,
  );
}

export function createServiceRecords(
  vehicleId: string,
  request: CreateServiceRecordsRequest,
): Promise<ServiceRecordResponse[]> {
  if (USE_FAKE) return fakeCreateServiceRecords(vehicleId, request);
  return apiPost<ServiceRecordResponse[]>(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records`,
    request,
  );
}

/**
 * Deletes one record. A "visit" in the history is several records with the same date and km,
 * so deleting a visit deletes each of its records.
 * ASSUMPTION to confirm with Roei: DELETE /api/vehicles/:id/service-records/:recordId.
 */
export function deleteServiceRecord(vehicleId: string, recordId: string): Promise<void> {
  if (USE_FAKE) return fakeDeleteServiceRecord(vehicleId, recordId);
  return apiDelete(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records/${encodeURIComponent(recordId)}`,
  );
}

export const SERVICE_ERROR_MESSAGES: StatusMessages = {
  400: "הנתונים אינם תקינים. בדקו את התאריך, הקילומטראז׳ והעלות",
  404: "הרכב או הטיפול לא נמצאו. ייתכן שהם נמחקו",
};
