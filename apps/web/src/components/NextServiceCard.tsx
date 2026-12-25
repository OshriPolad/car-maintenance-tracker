import type { DueStatus } from "@cmt/shared";
import {
  STATUS_LABELS,
  describeDueDate,
  describeKmLeft,
  formatPart,
  formatPriceRange,
  labourLines,
  partPrice,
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

/** One line of the price breakdown. A missing price is said in words, never left blank. */
function PriceRow({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-600">
        {label}
        {hint && <span className="text-xs text-slate-500"> ({hint})</span>}
      </dt>
      {value ? (
        <dd dir="ltr" className="shrink-0 font-medium">
          {value}
        </dd>
      ) : (
        <dd className="shrink-0 text-slate-500">אין עדיין מחיר</dd>
      )}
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
  const labour = labourLines(service);
  const ownersPaid = item.cost?.ownersPaid;
  // `verified` is about the interval only (checked against a service booklet). Missing means
  // "not checked". Prices are never verified: they are always shown as an estimate.
  const isEstimate = !service.verified;

  return (
    <Card className={`space-y-3 border-s-4 ${STATUS_BORDER[service.status]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{item.name}</h3>
        <Badge tone={STATUS_TONE[service.status]}>{STATUS_LABELS[service.status]}</Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{when || "לא הוגדר מועד"}</p>
        {isEstimate ? <Badge>הערכה</Badge> : <Badge tone="green">אומת מול ספר הרכב</Badge>}
        {service.assumed && <Badge tone="amber">בהנחה שהרכב טופל לפי הספר</Badge>}
      </div>

      {item.actions.length > 0 && (
        <p className="text-sm text-slate-700">
          <span className="font-medium">מה עושים: </span>
          {item.actions.join(" · ")}
        </p>
      )}

      {item.notes && <p className="text-sm text-slate-600">{item.notes}</p>}

      {(item.parts.length > 0 || hasPrices) && (
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-2 font-medium text-slate-700">
            פירוט מחיר <Badge>הערכה</Badge>
          </p>
          <dl className="space-y-1">
            {item.parts.map((part) => {
              const price = partPrice(part);
              return (
                <PriceRow
                  key={part.name}
                  label={formatPart(part)}
                  value={price.text}
                  hint={price.shelfPrice ? "מחיר מדף" : undefined}
                />
              );
            })}
            {labour.independent && (
              <PriceRow label="עבודה (משוער) · מוסך עצמאי" value={labour.independent} />
            )}
            {labour.authorized && (
              <PriceRow label="עבודה (משוער) · מוסך מורשה" value={labour.authorized} />
            )}
          </dl>
          {!hasPrices && item.parts.length > 0 && (
            <p className="text-xs text-slate-500">המחיר לחלקים בלבד. עלות העבודה אינה כלולה.</p>
          )}
          {hasPrices && (
            <dl className="space-y-1 border-t border-slate-200 pt-2 font-medium">
              {prices.independent && (
                <PriceRow label="סה״כ במוסך עצמאי" value={prices.independent} />
              )}
              {prices.authorized && <PriceRow label="סה״כ במוסך מורשה" value={prices.authorized} />}
              {prices.general && <PriceRow label="סה״כ משוער" value={prices.general} />}
            </dl>
          )}
        </div>
      )}

      {ownersPaid && (
        <div className="space-y-0.5 rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-medium text-slate-700">מה שילמו בעלי רכב: {ownersPaid.label}</p>
          <p className="font-medium">
            ממוצע <span dir="ltr">{formatPriceRange(ownersPaid.average, ownersPaid.average)}</span>
            {" · "}טווח <span dir="ltr">{formatPriceRange(ownersPaid.min, ownersPaid.max)}</span>
          </p>
          <p className="text-xs text-slate-500">
            {ownersPaid.source}. מחיר לביקור שלם, כולל מע״מ, ולא לפי המנוע או השנתון של הרכב שלך
          </p>
        </div>
      )}
    </Card>
  );
}
