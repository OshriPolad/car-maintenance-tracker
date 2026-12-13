import type { VehicleResponse } from "@cmt/shared";
import { toUserMessage } from "../lib/errors";
import { useNextServices } from "../lib/queries";
import { formatPriceRange, sortScheduled } from "../lib/serviceDisplay";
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
        {scheduled.map((service) => (
          <li key={service.item.id}>
            <NextServiceCard service={service} currentKm={vehicle.currentKm} />
          </li>
        ))}
      </ul>

      {hasEstimates && (
        <p className="text-sm text-slate-600">
          הנתונים הם הערכה ולא אומתו מול ספר הטיפולים של הרכב
        </p>
      )}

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
                        {!service.verified && <Badge>הערכה</Badge>}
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
