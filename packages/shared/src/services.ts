import type { AskGarageService, NextService } from "./types";

export interface NextServicesResponse {
  match: "matched" | "no-template";
  templateName: string | null;
  scheduled: NextService[];
  askGarage: AskGarageService[];
}

export interface CreateServiceRecordsRequest {
  /** The day of the service, date only: "YYYY-MM-DD". Not a full timestamp. */
  date: string;
  km: number;
  serviceKeys: string[];
  cost?: number;
  notes?: string;
}

export interface ServiceRecordResponse {
  id: string;
  serviceKey: string;
  /** The day of the service, date only: "YYYY-MM-DD". */
  date: string;
  km: number;
  cost: number | null;
  notes: string | null;
  createdAt: string;
}
