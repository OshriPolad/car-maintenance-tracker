import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import Button from "../components/Button";
import Card from "../components/Card";
import VehicleCard from "../components/VehicleCard";
import { fetchMockVehicles } from "../lib/mockVehicles";

export default function VehiclesPage() {
  // Temporary, for development: open /vehicles?empty=1 to preview the empty state.
  // Remove together with the mock data once GET /api/vehicles exists.
  const [searchParams] = useSearchParams();
  const showEmpty = searchParams.get("empty") === "1";

  const vehicles = useQuery({
    queryKey: ["vehicles", { showEmpty }],
    queryFn: () => fetchMockVehicles({ empty: showEmpty }),
  });

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">הרכבים שלי</h1>

      {vehicles.isPending && <p>טוען רכבים…</p>}

      {vehicles.isError && (
        <Card className="space-y-3">
          <p role="alert" className="text-red-600">
            לא הצלחנו לטעון את הרכבים.
          </p>
          <Button variant="secondary" onClick={() => void vehicles.refetch()}>
            נסו שוב
          </Button>
        </Card>
      )}

      {vehicles.data?.length === 0 && (
        <Card className="space-y-2 py-8 text-center">
          <p aria-hidden="true" className="text-4xl">
            🚘
          </p>
          <h2 className="text-lg font-semibold">עדיין אין רכבים</h2>
          <p className="text-slate-600">הוסיפו את הרכב הראשון שלכם כדי לראות מתי הטיפול הבא.</p>
        </Card>
      )}

      {vehicles.data && vehicles.data.length > 0 && (
        <ul className="space-y-3">
          {vehicles.data.map((vehicle) => (
            <li key={vehicle.id}>
              <VehicleCard vehicle={vehicle} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
