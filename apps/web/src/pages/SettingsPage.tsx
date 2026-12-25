import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Card from "../components/Card";
import Checkbox from "../components/Checkbox";
import { toUserMessage } from "../lib/errors";
import { queryKeys } from "../lib/queries";
import {
  getReminderSettings,
  updateReminderSettings,
  type ReminderSettings,
} from "../lib/reminders";

/** One row per kind of reminder: the switch, and when that email is sent. */
const REMINDER_KINDS: { key: keyof ReminderSettings; label: string; when: string }[] = [
  {
    key: "service",
    label: "טיפול מתקרב או באיחור",
    when: "נשלחת כשטיפול מגיע בעוד פחות מ-1,000 ק״מ או 30 יום, או כשהוא כבר באיחור.",
  },
  {
    key: "test",
    label: "טסט שעומד לפוג",
    when: "נשלחת 30 יום לפני סיום תוקף הטסט, ושוב 7 ימים לפני. התאריך נלקח ממאגר משרד התחבורה.",
  },
  {
    key: "updateKm",
    label: "עדכון קילומטראז׳",
    when: "נשלחת כשהקילומטראז׳ של רכב לא עודכן 30 יום.",
  },
];

/** Lets the user choose which reminder emails to get. Each switch is saved as soon as it changes. */
export default function SettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: queryKeys.reminderSettings,
    queryFn: getReminderSettings,
  });

  const save = useMutation({
    mutationFn: updateReminderSettings,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.reminderSettings, saved);
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">תזכורות בדוא״ל</h1>
      <p className="text-slate-600">
        בחרו אילו תזכורות יישלחו לכתובת הדוא״ל של החשבון. אפשר לכבות ולהדליק כל אחת בנפרד.
      </p>

      {settings.isPending && <p role="status">טוען…</p>}

      {settings.isError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {toUserMessage(settings.error)}
        </p>
      )}

      {settings.data && (
        <Card>
          <ul className="divide-y divide-slate-200">
            {REMINDER_KINDS.map(({ key, label, when }) => (
              <li key={key} className="py-2">
                <Checkbox
                  label={label}
                  checked={settings.data[key]}
                  disabled={save.isPending}
                  aria-describedby={`reminder-${key}-when`}
                  onChange={(event) => save.mutate({ [key]: event.target.checked })}
                />
                <p id={`reminder-${key}-when`} className="ps-8 text-sm text-slate-600">
                  {when}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {save.isError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          השינוי לא נשמר. {toUserMessage(save.error)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="text-sm text-green-700">
          נשמר
        </p>
      )}
    </div>
  );
}
