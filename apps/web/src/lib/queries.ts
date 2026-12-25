import { useQuery } from "@tanstack/react-query";
import { getNextServices, listServiceRecords } from "./services";
import { getVehicle } from "./vehicles";

// One place for the React Query keys, so a page that changes data invalidates the right queries.
export const queryKeys = {
  vehicles: ["vehicles"] as const,
  vehicle: (id: string) => ["vehicle", id] as const,
  nextServices: (id: string) => ["next-services", id] as const,
  serviceRecords: (id: string) => ["service-records", id] as const,
  reminderSettings: ["reminder-settings"] as const,
};

export function useVehicle(id: string) {
  return useQuery({ queryKey: queryKeys.vehicle(id), queryFn: () => getVehicle(id) });
}

export function useNextServices(vehicleId: string) {
  return useQuery({
    queryKey: queryKeys.nextServices(vehicleId),
    queryFn: () => getNextServices(vehicleId),
  });
}

export function useServiceRecords(vehicleId: string) {
  return useQuery({
    queryKey: queryKeys.serviceRecords(vehicleId),
    queryFn: () => listServiceRecords(vehicleId),
  });
}
