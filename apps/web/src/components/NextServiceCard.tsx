import type { DueStatus } from "@cmt/shared";
import {
  STATUS_LABELS,
  describeDueDate,
  describeKmLeft,
  formatPart,
  priceLines,
} from "../lib/serviceDisplay";
import type { ScheduledService } from "../lib/services";
import Badge, { type BadgeTone } from "./Badge";
import Card from "./Card";

const STATUS_TONE: Record<DueStatus, BadgeTone> = {
  overdue: "red",
  "due-soon": "amber",
  ok: "green",
};
const STATUS_BORDER: Record<DueStatus, string> = {
  overdue: "border-s-red-500",
  "due-soon": "border-s-amber-500",
  ok: "border-s-green-500",
};

function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-600">{label}</dt>
      <dd dir="ltr" className="font-medium">
        {value}
      </dd>
    </div>
  );
}

/** One scheduled service: what, when it is due, the parts and the price range. */
export default function NextServiceCard({
  service,
  currentKm,
}: {
  service: ScheduledService;
  currentKm: number;
}) {
  const { item } = service;
  const when = [describeKmLeft(service.dueAtKm, currentKm), describeDueDate(service.dueAtDate)]
    .filter(Boolean)
    .join(" · ");
  const prices = priceLines(service);
  const hasPrices = Boolean(prices.independent ?? prices.authorized ?? prices.general);
  // Missing means "not checked": only a service that is marked as verified is shown without the label.
  const isEstimate = !service.verified;

  return (
    <Card className={`space-y-3 border-s-4 ${STATUS_BORDER[service.status]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{item.name}</h3>
        <Badge tone={STATUS_TONE[service.status]}>{STATUS_LABELS[service.status]}</Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{when || "לא הוגדר מועד"}</p>
        {isEstimate && <Badge>הערכה</Badge>}
        {service.assumed && <Badge tone="amber">בהנחה שהרכב טופל לפי הספר</Badge>}
      </div>

      {item.actions.length > 0 && (
        <p className="text-sm text-slate-700">
          <span className="font-medium">מה עושים: </span>
          {item.actions.join(" · ")}
        </p>
      )}

      {item.parts.length > 0 && (
        <div className="text-sm text-slate-700">
          <p className="font-medium">חלקים:</p>
          <ul className="list-disc ps-5">
            {item.parts.map((part) => (
              <li key={part.name}>{formatPart(part)}</li>
            ))}
          </ul>
        </div>
      )}

      {item.notes && <p className="text-sm text-slate-600">{item.notes}</p>}

      {hasPrices && (
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-2 font-medium text-slate-700">
            טווח מחירים {isEstimate && <Badge>הערכה</Badge>}
          </p>
          <dl className="space-y-1">
            {prices.independent && <PriceRow label="מוסך עצמאי" value={prices.independent} />}
            {prices.authorized && <PriceRow label="מוסך מורשה" value={prices.authorized} />}
            {prices.general && <PriceRow label="מחיר משוער" value={prices.general} />}
          </dl>
        </div>
      )}
    </Card>
  );
}
