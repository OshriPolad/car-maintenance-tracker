import { useQuery } from "@tanstack/react-query";
import Button from "../components/Button";
import Card from "../components/Card";
import LinkButton from "../components/LinkButton";
import SlowHint from "../components/SlowHint";
import VehicleCard from "../components/VehicleCard";
import { toUserMessage } from "../lib/errors";
import { listVehicles } from "../lib/vehicles";

export default function VehiclesPage() {
  const vehicles = useQuery({ queryKey: ["vehicles"], queryFn: listVehicles });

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
