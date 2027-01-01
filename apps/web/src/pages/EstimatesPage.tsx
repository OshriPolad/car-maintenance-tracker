import { Link } from "react-router";
import Card from "../components/Card";

/**
 * Public page that explains what "הערכה" (estimate) means in the app: where the service
 * intervals come from and how a price range is built. The figures here mirror
 * data/service-templates/_pricing-assumptions.json; update both together.
 */
export default function EstimatesPage() {
  return (
    <section className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">איך אנחנו מעריכים מועדי טיפול ומחירים</h1>
      <p className="text-slate-700">
        כמעט כל נתון באפליקציה מסומן ״הערכה״. הדף הזה מסביר מה עומד מאחורי ההערכה, ומה היא לא כוללת.
      </p>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">מאיפה מגיעים מועדי הטיפולים</h2>
        <ul className="list-disc space-y-1 pr-5 text-slate-700">
          <li>מלוחות האחזקה שמפרסמים יבואני הרכב בישראל, כשיש כאלה.</li>
          <li>מספרי הרכב של היצרן וממקורות נוספים, כשאין לוח של היבואן.</li>
          <li>
            טיפול שלא מצאנו לו מרווח מבוסס מופיע תחת ״כדאי לשאול במוסך״, בלי תאריך ובלי תזכורת.
          </li>
        </ul>
        <p className="text-slate-700">
          התווית ״אומת מול ספר הרכב״ מופיעה רק אחרי שהשווינו את הנתונים לספר טיפולים או לחשבונית של
          רכב אמיתי. עד אז הנתון הוא הערכה.
        </p>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">איך מחושב המחיר</h2>
        <p className="text-slate-700">מחיר טיפול = מחיר החלקים + זמן העבודה כפול תעריף לשעה.</p>
        <ul className="list-disc space-y-1 pr-5 text-slate-700">
          <li>מחירי החלקים נאספו ממחירוני יבואנים ומחנויות חלפים בישראל, כולל מע״מ.</li>
          <li>זמן העבודה הוא הערכה לפי זמני עבודה מקובלים לאותה פעולה.</li>
          <li>
            תעריף שעת עבודה: <span dir="ltr">300–400 ₪</span> במוסך עצמאי ו־
            <span dir="ltr">450–600 ₪</span> במוסך מורשה, כולל מע״מ.
          </li>
        </ul>
        <p className="text-slate-700">
          לכן כל מחיר מוצג כטווח: הקצה הנמוך הוא חלק זול במוסך עצמאי, והקצה הגבוה הוא חלק מקורי
          במוסך מורשה.
        </p>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">מה ההערכה לא כוללת</h2>
        <ul className="list-disc space-y-1 pr-5 text-slate-700">
          <li>תיקונים ותקלות שמתגלים במהלך הטיפול.</li>
          <li>חלקי בלאי שאינם חלק מהטיפול התקופתי, כמו רפידות בלמים, צמיגים ומצבר.</li>
          <li>מבצעים, הנחות ותוכניות שירות של היבואן או של המוסך.</li>
        </ul>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">מה קובע בפועל</h2>
        <p className="text-slate-700">
          ספר הטיפולים של הרכב והמוסך שמטפל בו הם שקובעים. האפליקציה נועדה לעזור לעקוב ולהתכונן,
          ואינה תחליף להם. לפני טיפול כדאי לבקש מהמוסך הצעת מחיר ולהשוות אותה לטווח שמוצג כאן.
        </p>
      </Card>

      <p>
        <Link to="/" className="font-medium text-blue-700 underline">
          חזרה לדף הבית
        </Link>
      </p>
    </section>
  );
}
