import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateServiceRecordsRequest, VehicleResponse } from "@cmt/shared";
import { toUserMessage } from "../lib/errors";
import { queryKeys, useNextServices } from "../lib/queries";
import { SERVICE_ERROR_MESSAGES, createServiceRecords } from "../lib/services";
import {
  parseKm,
  todayIso,
  validateCost,
  validateKm,
  validateRequiredDate,
} from "../lib/validation";
import Button from "./Button";
import Card from "./Card";
import Checkbox from "./Checkbox";
import Input from "./Input";
import Textarea from "./Textarea";

interface ServiceOption {
  id: string;
  name: string;
}

const NOTES_MAX_LENGTH = 500;

/** "Log a service": pick what was done, when, at which km, and optionally the cost and notes. */
export default function LogServiceForm({ vehicle }: { vehicle: VehicleResponse }) {
  const next = useNextServices(vehicle.id);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  // The checkboxes are built from what the schedule lists, scheduled and ask-the-garage items.
  const options: ServiceOption[] = next.data
    ? [...next.data.scheduled, ...next.data.askGarage].map(({ item }) => ({
        id: item.id,
        name: item.name,
      }))
    : [];

  return (
    <section aria-labelledby="log-service-title" className="space-y-3">
      <h2 id="log-service-title" className="text-xl font-bold">
        תיעוד טיפול
      </h2>

      {saved && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">
          הטיפול נשמר
        </p>
      )}

      {next.isPending && <p className="text-slate-600">טוען…</p>}

      {next.isError && (
        <Card>
          <p className="text-slate-600">
            לא הצלחנו לטעון את רשימת הטיפולים, ולכן אי אפשר לתעד טיפול כרגע.
          </p>
        </Card>
      )}

      {next.data && options.length === 0 && (
        <Card>
          <p className="text-slate-600">
            אין עדיין תוכנית טיפולים לדגם הזה, ולכן אי אפשר לבחור איזה טיפול בוצע.
          </p>
        </Card>
      )}

      {options.length > 0 &&
        (open ? (
          <LogServiceFields
            vehicle={vehicle}
            options={options}
            onCancel={() => setOpen(false)}
            onSaved={() => {
              setOpen(false);
              setSaved(true);
            }}
          />
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            תיעוד טיפול שבוצע
          </Button>
        ))}
    </section>
  );
}

function LogServiceFields({
  vehicle,
  options,
  onCancel,
  onSaved,
}: {
  vehicle: VehicleResponse;
  options: ServiceOption[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const [date, setDate] = useState(todayIso());
  const [km, setKm] = useState(String(vehicle.currentKm));
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{
    services?: string;
    date?: string;
    km?: string;
    cost?: string;
  }>({});

  const save = useMutation({
    mutationFn: (request: CreateServiceRecordsRequest) => createServiceRecords(vehicle.id, request),
    onSuccess: async () => {
      // The next services and the history both change after a service is logged.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(vehicle.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.serviceRecords(vehicle.id) }),
      ]);
      onSaved();
    },
  });

  function edit(change: () => void) {
    change();
    setErrors({});
    save.reset();
  }

  function toggle(id: string, checked: boolean) {
    edit(() =>
      setPicked((current) => (checked ? [...current, id] : current.filter((x) => x !== id))),
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = {
      services: picked.length === 0 ? "יש לבחור לפחות טיפול אחד" : undefined,
      date: validateRequiredDate(date),
      km: validateKm(km),
      cost: validateCost(cost),
    };
    setErrors(nextErrors);
    const kmValue = parseKm(km);
    if (Object.values(nextErrors).some(Boolean) || kmValue === null) return;

    const costValue = parseKm(cost);
    const trimmedNotes = notes.trim();
    const request: CreateServiceRecordsRequest = {
      date,
      km: kmValue,
      // In the order of the list, not in the order the boxes were ticked.
      serviceKeys: options
        .filter((option) => picked.includes(option.id))
        .map((option) => option.id),
    };
    if (costValue !== null) request.cost = costValue;
    if (trimmedNotes) request.notes = trimmedNotes;
    save.mutate(request);
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium text-slate-700">אילו טיפולים בוצעו?</legend>
          {options.map((option) => (
            <Checkbox
              key={option.id}
              label={option.name}
              checked={picked.includes(option.id)}
              onChange={(event) => toggle(option.id, event.target.checked)}
            />
          ))}
          {errors.services && (
            <p role="alert" className="text-sm text-red-600">
              {errors.services}
            </p>
          )}
        </fieldset>

        <Input
          label="תאריך הטיפול"
          type="date"
          dir="ltr"
          max={todayIso()}
          value={date}
          onChange={(event) => edit(() => setDate(event.target.value))}
          error={errors.date}
        />
        <Input
          label="קילומטראז׳ בטיפול"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          value={km}
          onChange={(event) => edit(() => setKm(event.target.value))}
          error={errors.km}
        />
        <Input
          label="עלות (₪)"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          value={cost}
          onChange={(event) => edit(() => setCost(event.target.value))}
          error={errors.cost}
          hint="לא חובה. העלות של הביקור כולו"
        />
        <Textarea
          label="הערות"
          maxLength={NOTES_MAX_LENGTH}
          value={notes}
          onChange={(event) => edit(() => setNotes(event.target.value))}
          hint="לא חובה"
        />

        {save.isError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {toUserMessage(save.error, SERVICE_ERROR_MESSAGES)}
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" loading={save.isPending}>
            שמירת הטיפול
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={save.isPending}>
            ביטול
          </Button>
        </div>
      </form>
    </Card>
  );
}
