import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toUserMessage } from "../lib/errors";
import { queryKeys, useNextServices, useServiceRecords } from "../lib/queries";
import { formatDay, groupVisits, totalCost, type Visit } from "../lib/serviceDisplay";
import { SERVICE_ERROR_MESSAGES, deleteServiceRecord } from "../lib/services";
import Button from "./Button";
import Card from "./Card";
import ConfirmRow from "./ConfirmRow";
import SlowHint from "./SlowHint";

function money(value: number): string {
  return `₪${value.toLocaleString("he-IL")}`;
}

export default function ServiceHistory({ vehicleId }: { vehicleId: string }) {
  const records = useServiceRecords(vehicleId);
  const next = useNextServices(vehicleId);
  const [confirming, setConfirming] = useState<string | null>(null);

  // Service key -> readable name. A key the schedule does not know is shown as it is.
  const names = new Map<string, string>(
    next.data
      ? [...next.data.scheduled, ...next.data.askGarage].map(({ item }) => [item.id, item.name])
      : [],
  );

  const visits = records.data ? groupVisits(records.data) : [];
  const hasCost = visits.some((visit) => visit.cost !== null);

  return (
    <section aria-labelledby="history-title" className="space-y-3">
      <h2 id="history-title" className="text-xl font-bold">
        היסטוריית טיפולים
      </h2>

      {records.isPending && (
        <>
          <p>טוען היסטוריה…</p>
          <SlowHint />
        </>
      )}

      {records.isError && (
        <Card className="space-y-3">
          <p role="alert" className="text-red-600">
            {toUserMessage(records.error, SERVICE_ERROR_MESSAGES)}
          </p>
          <Button variant="secondary" onClick={() => void records.refetch()}>
            נסו שוב
          </Button>
        </Card>
      )}

      {records.data && visits.length === 0 && (
        <Card>
          <p className="text-slate-600">עדיין לא תועדו טיפולים לרכב הזה.</p>
        </Card>
      )}

      {visits.length > 0 && (
        <>
          {hasCost && (
            <p className="font-medium">
              סה״כ הוצאות על הרכב: <span dir="ltr">{money(totalCost(visits))}</span>
            </p>
          )}
          <ul className="space-y-3">
            {visits.map((visit) => (
              <li key={visit.key}>
                <VisitCard
                  vehicleId={vehicleId}
                  visit={visit}
                  names={names}
                  confirming={confirming === visit.key}
                  onAsk={() => setConfirming(visit.key)}
                  onCancel={() => setConfirming(null)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function VisitCard({
  vehicleId,
  visit,
  names,
  confirming,
  onAsk,
  onCancel,
}: {
  vehicleId: string;
  visit: Visit;
  names: Map<string, string>;
  confirming: boolean;
  onAsk: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    // A visit is several records with the same date and km: delete them all.
    mutationFn: () =>
      Promise.all(visit.records.map((record) => deleteServiceRecord(vehicleId, record.id))),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.serviceRecords(vehicleId) }),
        // Deleting a service can make it due again.
        queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(vehicleId) }),
      ]);
    },
  });
  const notes = visit.records.map((record) => record.notes).filter(Boolean);

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">{formatDay(visit.date)}</h3>
        <p className="text-sm text-slate-600">
          <span dir="ltr">{visit.km.toLocaleString("he-IL")}</span> ק״מ
          {visit.cost !== null && (
            <>
              {" · "}
              <span dir="ltr">{money(visit.cost)}</span>
            </>
          )}
        </p>
      </div>

      <ul className="list-disc ps-5 text-sm">
        {visit.records.map((record) => (
          <li key={record.id}>{names.get(record.serviceKey) ?? record.serviceKey}</li>
        ))}
      </ul>

      {notes.length > 0 && <p className="text-sm text-slate-600">{notes.join(" · ")}</p>}

      {confirming ? (
        <ConfirmRow
          question="למחוק את הטיפול הזה מההיסטוריה?"
          confirmLabel="כן, למחוק"
          onConfirm={() => remove.mutate()}
          onCancel={() => {
            remove.reset();
            onCancel();
          }}
          loading={remove.isPending}
          error={remove.isError ? toUserMessage(remove.error, SERVICE_ERROR_MESSAGES) : undefined}
        />
      ) : (
        <Button variant="secondary" onClick={onAsk}>
          מחיקה
        </Button>
      )}
    </Card>
  );
}
