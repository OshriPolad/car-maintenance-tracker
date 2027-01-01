import { Link, Navigate } from "react-router";
import { useAuth } from "../components/AuthProvider";
import LinkButton from "../components/LinkButton";

export default function HomePage() {
  const { status } = useAuth();

  if (status === "loading") return <p className="text-slate-600">טוען…</p>;
  if (status === "authenticated") return <Navigate to="/vehicles" replace />;

  return (
    <section className="mx-auto max-w-xl space-y-6 py-6 text-center">
      <h1 className="text-3xl font-bold">מעקב טיפולים לרכב ולאופנוע</h1>
      <p className="text-lg text-slate-700">
        מזינים מספר רישוי וקילומטראז׳, ורואים מתי הטיפול הבא, מה מחליפים בו וכמה הוא צפוי לעלות.
      </p>
      <ul className="list-disc space-y-2 ps-6 text-start">
        <li>פרטי הרכב נמשכים ממאגר משרד התחבורה לפי מספר הרישוי</li>
        <li>לכל טיפול: מה מחליפים, מתי, והערכת מחיר במוסך עצמאי ובמוסך מורשה</li>
        <li>היסטוריית טיפולים והוצאות לכל רכב</li>
      </ul>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <LinkButton to="/register">הרשמה</LinkButton>
        <LinkButton to="/login" variant="secondary">
          התחברות
        </LinkButton>
      </div>
      <p className="text-sm text-slate-600">
        המחירים והמרווחים הם הערכה, ולא תחליף לספר הטיפולים של הרכב.
      </p>
      <p className="text-sm">
        <Link to="/estimates" className="font-medium text-blue-700 underline">
          איך אנחנו מעריכים?
        </Link>
      </p>
    </section>
  );
}
