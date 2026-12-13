import type {
  CreateServiceRecordsRequest,
  NextService,
  NextServicesResponse,
  ServiceRecordResponse,
} from "@cmt/shared";
import { apiDelete, apiGet, apiPost } from "./api";
import type { StatusMessages } from "./errors";

/** A scheduled service. `assumed` is true when it rests on "the vehicle was serviced on schedule". */
export type ScheduledService = NextService;

export type NextServicesData = NextServicesResponse;

export function getNextServices(vehicleId: string): Promise<NextServicesData> {
  return apiGet<NextServicesData>(`/vehicles/${encodeURIComponent(vehicleId)}/next-services`);
}

export function listServiceRecords(vehicleId: string): Promise<ServiceRecordResponse[]> {
  return apiGet<ServiceRecordResponse[]>(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records`,
  );
}

export function createServiceRecords(
  vehicleId: string,
  request: CreateServiceRecordsRequest,
): Promise<ServiceRecordResponse[]> {
  return apiPost<ServiceRecordResponse[]>(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records`,
    request,
  );
}

/**
 * Deletes one record. A "visit" in the history is several records with the same date and km,
 * so deleting a visit deletes each of its records.
 */
export function deleteServiceRecord(vehicleId: string, recordId: string): Promise<void> {
  return apiDelete(
    `/vehicles/${encodeURIComponent(vehicleId)}/service-records/${encodeURIComponent(recordId)}`,
  );
}

export const SERVICE_ERROR_MESSAGES: StatusMessages = {
  400: "הנתונים אינם תקינים. בדקו את התאריך, הקילומטראז׳ והעלות",
  404: "הרכב או הטיפול לא נמצאו. ייתכן שהם נמחקו",
};
