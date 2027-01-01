import type { VehicleResponse } from "@cmt/shared";
import { Link } from "react-router";
import { toUserMessage } from "../lib/errors";
import { useNextServices } from "../lib/queries";
import {
  type GarageVisit,
  STATUS_LABELS,
  describeKmLeft,
  formatPriceRange,
  groupIntoVisits,
  sortScheduled,
} from "../lib/serviceDisplay";
import { SERVICE_ERROR_MESSAGES } from "../lib/services";
import Badge from "./Badge";
import Button from "./Button";
import Card from "./Card";
import NextServiceCard from "./NextServiceCard";
import SlowHint from "./SlowHint";

/** Shown for a service with no confirmed interval when the data file has no note of its own. */
const ASK_GARAGE_DEFAULT_NOTE =
  "אין לנו עדיין מרווח מבוסס לטיפול הזה. כדאי לשאול במוסך מתי לבצע אותו.";

export default function NextServicesSection({ vehicle }: { vehicle: VehicleResponse }) {
  const next = useNextServices(vehicle.id);

  return (
    <section aria-labelledby="next-services-title" className="space-y-3">
      <h2 id="next-services-title" className="text-xl font-bold">
        הטיפולים הבאים
      </h2>

      {next.isPending && (
        <>
          <p>טוען טיפולים…</p>
          <SlowHint />
        </>
      )}

      {next.isError && (
        <Card className="space-y-3">
          <p role="alert" className="text-red-600">
            {toUserMessage(next.error, SERVICE_ERROR_MESSAGES)}
          </p>
          <Button variant="secondary" onClick={() => void next.refetch()}>
            נסו שוב
          </Button>
        </Card>
      )}

      {next.data?.match === "no-template" && (
        <Card className="space-y-2 text-center">
          <p aria-hidden="true" className="text-3xl">
            🔧
          </p>
          <h3 className="text-lg font-semibold">עדיין אין לנו תוכנית טיפולים לדגם הזה</h3>
          <p className="text-slate-600">
            אפשר להמשיך לעדכן קילומטראז׳ ולראות את היסטוריית הטיפולים של הרכב.
          </p>
        </Card>
      )}

      {next.data?.match === "matched" && <MatchedServices vehicle={vehicle} data={next.data} />}
    </section>
  );
}

function MatchedServices({
  vehicle,
  data,
}: {
  vehicle: VehicleResponse;
  data: NonNullable<ReturnType<typeof useNextServices>["data"]>;
}) {
  const scheduled = sortScheduled(data.scheduled);
  // Services due at the same mileage are one trip to the garage: show them together with a total.
  const visits = groupIntoVisits(scheduled);
  const hasEstimates =
    data.scheduled.some((service) => !service.verified) ||
    data.askGarage.some((service) => !service.verified);

  if (scheduled.length === 0 && data.askGarage.length === 0) {
    return (
      <Card>
        <p className="text-slate-600">אין כרגע טיפולים מתוזמנים לרכב הזה.</p>
      </Card>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {visits.map((visit) =>
          visit.services.length === 1 ? (
            <li key={visit.key}>
              <NextServiceCard service={visit.services[0]} currentKm={vehicle.currentKm} />
            </li>
          ) : (
            <li key={visit.key}>
              <VisitGroup visit={visit} currentKm={vehicle.currentKm} />
            </li>
          ),
        )}
      </ul>

      <p className="text-sm text-slate-600">
        {hasEstimates
          ? "הנתונים הם הערכה ולא אומתו מול ספר הטיפולים של הרכב"
          : "מועדי הטיפולים אומתו מול ספר הטיפולים של הרכב. המחירים הם הערכה"}
      </p>
      <p className="text-sm">
        <Link to="/estimates" className="font-medium text-blue-700 underline">
          איך אנחנו מעריכים?
        </Link>
      </p>

      {data.askGarage.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-lg font-semibold">כדאי לשאול במוסך</h3>
          <ul className="space-y-3">
            {data.askGarage.map((service) => {
              const price = formatPriceRange(service.costMin, service.costMax);
              return (
                <li key={service.item.id}>
                  <Card className="space-y-2">
                    <p className="font-semibold">{service.item.name}</p>
                    <p className="text-sm text-slate-700">
                      {service.notes ?? ASK_GARAGE_DEFAULT_NOTE}
                    </p>
                    {price && (
                      <p className="flex items-center gap-2 text-sm">
                        <span dir="ltr" className="font-medium">
                          {price}
                        </span>
                        <Badge>הערכה</Badge>
                      </p>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

const VISIT_TONE = { overdue: "red", "due-soon": "amber", ok: "green" } as const;

/** Several services due at the same mileage: one garage visit with a total for all of them. */
function VisitGroup({ visit, currentKm }: { visit: GarageVisit; currentKm: number }) {
  const km = visit.dueAtKm === null ? null : `${visit.dueAtKm.toLocaleString("he-IL")} ק״מ`;
  const when = describeKmLeft(visit.dueAtKm, currentKm);

  return (
    <section className="space-y-3 rounded-2xl border border-slate-300 bg-slate-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">
          ביקור במוסך{km && ` ב-${km}`}
          <span className="ms-2 text-sm font-normal text-slate-600">
            {visit.services.length} טיפולים{when && ` · ${when}`}
          </span>
        </h3>
        <Badge tone={VISIT_TONE[visit.status]}>{STATUS_LABELS[visit.status]}</Badge>
      </div>

      <ul className="space-y-3">
        {visit.services.map((service) => (
          <li key={service.item.id}>
            <NextServiceCard service={service} currentKm={currentKm} />
          </li>
        ))}
      </ul>

      {(visit.independent ?? visit.authorized) && (
        <Card className="space-y-1 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            סה״כ לביקור <Badge>הערכה</Badge>
          </p>
          <dl className="space-y-1">
            {visit.independent && (
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">מוסך עצמאי</dt>
                <dd dir="ltr" className="font-semibold">
                  {visit.independent}
                </dd>
              </div>
            )}
            {visit.authorized && (
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">מוסך מורשה</dt>
                <dd dir="ltr" className="font-semibold">
                  {visit.authorized}
                </dd>
              </div>
            )}
          </dl>
          {visit.unpricedCount > 0 && (
            <p className="text-xs text-slate-500">
              לא כולל {visit.unpricedCount} טיפולים שעדיין אין לנו מחיר עבורם
            </p>
          )}
        </Card>
      )}
    </section>
  );
}
