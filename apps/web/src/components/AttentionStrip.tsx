import { Link } from "react-router";
import { describeVisitWhen, nextVisitOf, type DashboardEntry } from "../lib/dashboard";

const TONE_CLASSES = {
  overdue: "border-red-300 bg-red-50 text-red-900",
  "due-soon": "border-amber-300 bg-amber-50 text-amber-900",
} as const;

/**
 * The most urgent vehicle at the top of the dashboard. `entries` are the vehicles that need
 * attention (overdue or due soon), most urgent first. Shows nothing when there are none.
 */
export default function AttentionStrip({ entries }: { entries: DashboardEntry[] }) {
  const first = entries[0];
  const visit = first ? nextVisitOf(first.data) : null;
  if (!first || !visit || visit.status === "ok") return null;

  const others = entries.length - 1;

  return (
    <section
      aria-label="דורש טיפול"
      className={`space-y-1 rounded-xl border p-4 ${TONE_CLASSES[visit.status]}`}
    >
      <p className="font-semibold">
        {first.vehicle.make} {first.vehicle.model}: הביקור הבא במוסך{" "}
        {describeVisitWhen(visit, first.vehicle.currentKm)}
      </p>
      {others > 0 && (
        <p>{others === 1 ? "ועוד רכב אחד שדורש טיפול" : `ועוד ${others} רכבים שדורשים טיפול`}</p>
      )}
      <Link
        to={`/vehicles/${encodeURIComponent(first.vehicle.id)}`}
        className="font-medium underline"
      >
        לפרטי הרכב
      </Link>
    </section>
  );
}
