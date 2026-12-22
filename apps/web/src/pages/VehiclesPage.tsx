import { useQueries, useQuery } from "@tanstack/react-query";
import AttentionStrip from "../components/AttentionStrip";
import Button from "../components/Button";
import Card from "../components/Card";
import LinkButton from "../components/LinkButton";
import SlowHint from "../components/SlowHint";
import VehicleCard from "../components/VehicleCard";
import { needsAttention, sortDashboard, type DashboardEntry } from "../lib/dashboard";
import { toUserMessage } from "../lib/errors";
import { queryKeys } from "../lib/queries";
import { getNextServices } from "../lib/services";
import { listVehicles } from "../lib/vehicles";

export default function VehiclesPage() {
  const vehicles = useQuery({ queryKey: queryKeys.vehicles, queryFn: listVehicles });
  const vehicleList = vehicles.data ?? [];
  // One request per vehicle. The key is the same as on the vehicle page, so the cache is shared.
  const nextServices = useQueries({
    queries: vehicleList.map((vehicle) => ({
      queryKey: queryKeys.nextServices(vehicle.id),
      queryFn: () => getNextServices(vehicle.id),
    })),
  });

  const nextById = new Map(
    vehicleList.map((vehicle, index) => [vehicle.id, nextServices[index]] as const),
  );
  const entries: DashboardEntry[] = vehicleList.map((vehicle) => {
    const next = nextById.get(vehicle.id);
    return { vehicle, data: next?.isError ? undefined : next?.data };
  });

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">הרכבים שלי</h1>
        <LinkButton to="/vehicles/new">הוספת רכב</LinkButton>
      </div>

      {vehicles.isPending && (
        <>
          <p>טוען רכבים…</p>
          <SlowHint />
        </>
      )}

      {vehicles.isError && (
        <Card className="space-y-3">
          <p role="alert" className="text-red-600">
            {toUserMessage(vehicles.error)}
          </p>
          <Button variant="secondary" onClick={() => void vehicles.refetch()}>
            נסו שוב
          </Button>
        </Card>
      )}

      {vehicles.data?.length === 0 && (
        <Card className="space-y-3 py-8 text-center">
          <p aria-hidden="true" className="text-4xl">
            🚘
          </p>
          <h2 className="text-lg font-semibold">עדיין אין רכבים</h2>
          <p className="text-slate-600">הוסיפו את הרכב הראשון שלכם כדי לראות מתי הטיפול הבא.</p>
          <LinkButton to="/vehicles/new">הוספת הרכב הראשון</LinkButton>
        </Card>
      )}

      {vehicleList.length > 0 && (
        <>
          <AttentionStrip entries={needsAttention(entries)} />
          <ul className="space-y-3">
            {sortDashboard(entries).map(({ vehicle }) => {
              const next = nextById.get(vehicle.id);
              return (
                <li key={vehicle.id}>{next && <VehicleCard vehicle={vehicle} next={next} />}</li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
