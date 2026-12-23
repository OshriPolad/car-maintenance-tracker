import { useState } from "react";
import { Link } from "react-router";
import type { VehicleResponse, VehicleType } from "@cmt/shared";
import { describeVisitWhen, nextVisitOf } from "../lib/dashboard";
import { formatKm, formatPlate, formatYear } from "../lib/format";
import { FUEL_TYPE_LABELS, VEHICLE_TYPE_LABELS } from "../lib/labels";
import { STATUS_LABELS } from "../lib/serviceDisplay";
import type { NextServicesData } from "../lib/services";
import Badge, { type BadgeTone } from "./Badge";
import Button from "./Button";
import Card from "./Card";
import LinkButton from "./LinkButton";
import UpdateKmForm from "./UpdateKmForm";

const TYPE_ICON: Record<VehicleType, string> = { CAR: "🚗", MOTORCYCLE: "🏍️" };

const STATUS_TONES: Record<"overdue" | "due-soon" | "ok", BadgeTone> = {
  overdue: "red",
  "due-soon": "amber",
  ok: "green",
};

/** The state of the "next services" request of one vehicle (a React Query result fits). */
export interface NextVisitState {
  isPending: boolean;
  isError: boolean;
  data?: NextServicesData;
  refetch: () => unknown;
}

function NextVisitBlock({ vehicle, next }: { vehicle: VehicleResponse; next: NextVisitState }) {
  if (next.isPending) return <p>טוען את הטיפול הבא…</p>;

  if (next.isError) {
    return (
      <>
        <p>לא הצלחנו לטעון את הטיפול הבא</p>
        <Button variant="secondary" onClick={() => void next.refetch()}>
          נסו שוב
        </Button>
      </>
    );
  }

  if (next.data?.match === "no-template") return <p>עדיין אין לנו תוכנית טיפולים לדגם הזה</p>;

  const visit = nextVisitOf(next.data);
  if (!visit) return <p>אין כרגע טיפולים מתוזמנים לרכב הזה</p>;

  const at = visit.dueAtKm === null ? "" : `ב-${visit.dueAtKm.toLocaleString("he-IL")} ק״מ · `;
  const hasPrice = visit.independent !== null || visit.authorized !== null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">הביקור הבא במוסך</p>
        <Badge tone={STATUS_TONES[visit.status]}>{STATUS_LABELS[visit.status]}</Badge>
      </div>
      <p>
        {at}
        {describeVisitWhen(visit, vehicle.currentKm)}
      </p>
      <p>{visit.services.map((service) => service.item.name).join(" · ")}</p>
      {visit.independent !== null && (
        <p>
          מוסך עצמאי: <span dir="ltr">{visit.independent}</span> <Badge>הערכה</Badge>
        </p>
      )}
      {visit.authorized !== null && (
        <p>
          מוסך מורשה: <span dir="ltr">{visit.authorized}</span>{" "}
          {visit.independent === null && <Badge>הערכה</Badge>}
        </p>
      )}
      {!hasPrice && <p>אין עדיין הערכת מחיר לביקור הזה</p>}
      {hasPrice && visit.unpricedCount > 0 && (
        <p className="text-xs text-slate-500">
          לא כולל {visit.unpricedCount} טיפולים שעדיין אין לנו מחיר עבורם
        </p>
      )}
    </>
  );
}

export default function VehicleCard({
  vehicle,
  next,
}: {
  vehicle: VehicleResponse;
  next: NextVisitState;
}) {
  const [editing, setEditing] = useState(false);
  const vehiclePath = `/vehicles/${encodeURIComponent(vehicle.id)}`;

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="text-3xl">
          {TYPE_ICON[vehicle.vehicleType]}
        </span>
        <h2 className="min-w-0 flex-1 text-lg font-semibold break-words">
          <Link to={vehiclePath} className="hover:underline">
            {vehicle.make} {vehicle.model}
          </Link>
        </h2>
        <span
          dir="ltr"
          className="shrink-0 rounded border-2 border-slate-800 bg-yellow-300 px-2 py-1 font-mono text-sm font-bold"
        >
          {formatPlate(vehicle.plate)}
        </span>
      </div>

      <p className="text-sm text-slate-600">
        {VEHICLE_TYPE_LABELS[vehicle.vehicleType]} · {formatYear(vehicle.year)} ·{" "}
        {FUEL_TYPE_LABELS[vehicle.fuelType]}
      </p>

      {editing ? (
        <UpdateKmForm vehicle={vehicle} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            קילומטראז׳ נוכחי: <span className="font-semibold">{formatKm(vehicle.currentKm)}</span>
          </p>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            עדכון קילומטראז׳
          </Button>
        </div>
      )}

      <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
        <NextVisitBlock vehicle={vehicle} next={next} />
      </div>

      <LinkButton to={vehiclePath} variant="secondary">
        לכל הטיפולים של הרכב
      </LinkButton>
    </Card>
  );
}
