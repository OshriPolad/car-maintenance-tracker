import type { Vehicle } from "@cmt/shared";

// Fake data until GET /api/vehicles exists. Typed with the shared Vehicle type,
// so TypeScript tells us if the real shape ever changes.
const MOCK_VEHICLES: Vehicle[] = [
  {
    id: "mock-1",
    userId: "mock-user",
    plate: "123-45-678",
    make: "Toyota",
    model: "Corolla",
    year: 2019,
    vehicleType: "CAR",
    fuelType: "PETROL",
    currentKm: 84500,
    kmUpdatedAt: "2026-11-01T08:00:00.000Z",
    createdAt: "2026-01-10T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
  {
    id: "mock-2",
    userId: "mock-user",
    plate: "234-56-789",
    make: "Hyundai",
    model: "Ioniq",
    year: 2020,
    vehicleType: "CAR",
    fuelType: "HYBRID",
    currentKm: 61200,
    kmUpdatedAt: "2026-10-15T08:00:00.000Z",
    createdAt: "2026-02-03T08:00:00.000Z",
    updatedAt: "2026-10-15T08:00:00.000Z",
  },
  {
    id: "mock-3",
    userId: "mock-user",
    plate: "34-567-89",
    make: "Honda",
    model: "CB500F",
    year: 2022,
    vehicleType: "MOTORCYCLE",
    fuelType: "PETROL",
    currentKm: 9800,
    kmUpdatedAt: "2026-11-20T08:00:00.000Z",
    createdAt: "2026-03-18T08:00:00.000Z",
    updatedAt: "2026-11-20T08:00:00.000Z",
  },
];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Pretends to call GET /api/vehicles. Pass `empty` to see the "no vehicles yet" state. */
export async function fetchMockVehicles(options: { empty?: boolean } = {}): Promise<Vehicle[]> {
  await wait(600);
  return options.empty ? [] : MOCK_VEHICLES;
}
