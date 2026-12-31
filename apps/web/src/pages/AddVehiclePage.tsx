import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import Button from "../components/Button";
import Card from "../components/Card";
import Checkbox from "../components/Checkbox";
import Input from "../components/Input";
import SlowHint from "../components/SlowHint";
import { ApiError } from "../lib/api";
import { toUserMessage } from "../lib/errors";
import { formatDate, formatPlate, formatYear } from "../lib/format";
import { FUEL_TYPE_LABELS, VEHICLE_TYPE_LABELS } from "../lib/labels";
import {
  normalizePlate,
  parseKm,
  todayIso,
  validateKm,
  validateLastServiceKm,
  validatePlate,
  validateServiceDate,
} from "../lib/validation";
import {
  CREATE_ERROR_MESSAGES,
  VEHICLE_LIMIT_MESSAGE,
  LOOKUP_ERROR_MESSAGES,
  createVehicle,
  lookupPlate,
  requestSchedule,
  type PlateLookup,
} from "../lib/vehicles";

// The flow: 1. type a plate -> 2. confirm what data.gov.il found -> 3. enter the mileage -> save.
type Step =
  | { name: "plate" }
  | { name: "confirm"; found: PlateLookup }
  | { name: "mileage"; found: PlateLookup };

export default function AddVehiclePage() {
  const [step, setStep] = useState<Step>({ name: "plate" });
  // Kept here so "no, search again" brings the user back to what they typed.
  const [plateInput, setPlateInput] = useState("");

  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">הוספת רכב</h1>

      {step.name === "plate" && (
        <PlateStep
          plate={plateInput}
          onPlateChange={setPlateInput}
          onFound={(found) => setStep({ name: "confirm", found })}
        />
      )}
      {step.name === "confirm" && (
        <ConfirmStep
          found={step.found}
          onConfirm={() => setStep({ name: "mileage", found: step.found })}
          onReject={() => setStep({ name: "plate" })}
        />
      )}
      {step.name === "mileage" && (
        <MileageStep found={step.found} onBack={() => setStep({ name: "plate" })} />
      )}
    </section>
  );
}

function PlateStep({
  plate,
  onPlateChange,
  onFound,
}: {
  plate: string;
  onPlateChange: (value: string) => void;
  onFound: (found: PlateLookup) => void;
}) {
  const [error, setError] = useState<string>();
  const lookup = useMutation({ mutationFn: lookupPlate, onSuccess: onFound });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validatePlate(plate);
    setError(problem);
    if (problem) return;
    lookup.mutate(normalizePlate(plate));
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="מספר רישוי"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          placeholder="12-345-67"
          value={plate}
          onChange={(event) => {
            onPlateChange(event.target.value);
            setError(undefined);
            lookup.reset();
          }}
          error={error}
          hint="אפשר עם או בלי מקפים"
        />

        {lookup.isError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {toUserMessage(lookup.error, LOOKUP_ERROR_MESSAGES)}
          </p>
        )}

        <Button type="submit" loading={lookup.isPending} className="w-full">
          חיפוש רכב
        </Button>
        {lookup.isPending && <SlowHint />}
      </form>
    </Card>
  );
}

function ConfirmStep({
  found,
  onConfirm,
  onReject,
}: {
  found: PlateLookup;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const request = useMutation({ mutationFn: requestSchedule });

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">זה הרכב שלך?</h2>
      <VehicleDetails found={found} />
      {found.hasSchedule === true && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          יש לנו תוכנית טיפולים לדגם הזה. אחרי השמירה נציג את הטיפול הבא.
        </p>
      )}
      {found.hasSchedule === false && (
        <div className="space-y-2">
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            עדיין אין לנו תוכנית טיפולים לדגם הזה. אפשר לשמור את הרכב ולתעד טיפולים, אבל לא נוכל
            להציג את הטיפול הבא.
          </p>
          {request.isSuccess ? (
            <p className="text-sm text-slate-600">תודה, רשמנו את הבקשה.</p>
          ) : (
            <>
              <Button
                variant="secondary"
                loading={request.isPending}
                onClick={() => request.mutate(found.plate)}
                className="w-full"
              >
                בקשו שנוסיף את הדגם הזה
              </Button>
              {request.isError && (
                <p role="alert" className="text-sm text-red-700">
                  לא הצלחנו לרשום את הבקשה. נסו שוב מאוחר יותר.
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={onConfirm} className="flex-1">
          כן, זה הרכב שלי
        </Button>
        <Button variant="secondary" onClick={onReject} className="flex-1">
          לא, חיפוש אחר
        </Button>
      </div>
    </Card>
  );
}

function MileageStep({ found, onBack }: { found: PlateLookup; onBack: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [km, setKm] = useState("");
  const [lastUnknown, setLastUnknown] = useState(false);
  const [lastKm, setLastKm] = useState("");
  const [lastDate, setLastDate] = useState("");
  const [errors, setErrors] = useState<{ km?: string; lastKm?: string; lastDate?: string }>({});

  const create = useMutation({
    mutationFn: createVehicle,
    onSuccess: async () => {
      // Refresh the list first, so the new vehicle is already there when /vehicles opens.
      await queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      void navigate("/vehicles");
    },
  });

  function edit(change: () => void) {
    change();
    setErrors({});
    create.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentKm = parseKm(km);
    const nextErrors = {
      km: validateKm(km),
      // "I don't know" hides the two fields, so they are not checked.
      lastKm: lastUnknown ? undefined : validateLastServiceKm(lastKm, currentKm),
      lastDate: lastUnknown ? undefined : validateServiceDate(lastDate),
    };
    setErrors(nextErrors);
    if (nextErrors.km || nextErrors.lastKm || nextErrors.lastDate || currentKm === null) return;

    create.mutate({
      plate: found.plate,
      currentKm,
      // null (not missing) = "the user does not know / did not say".
      lastServiceKm: lastUnknown ? null : parseKm(lastKm),
      lastServiceDate: lastUnknown || !lastDate ? null : lastDate,
    });
  }

  // The API answers 409 in two cases: this plate is already in the account, or the account
  // reached the limit of 20 vehicles. The limit message is the one that says "at most".
  const conflict = create.error instanceof ApiError && create.error.status === 409;
  const limitReached = conflict && /at most/i.test((create.error as ApiError).serverMessage ?? "");
  const alreadyAdded = conflict && !limitReached;

  return (
    <Card className="space-y-4">
      <VehicleDetails found={found} />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="קילומטראז׳ נוכחי"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          placeholder="85000"
          value={km}
          onChange={(event) => edit(() => setKm(event.target.value))}
          error={errors.km}
        />

        <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-medium text-slate-700">הטיפול האחרון</legend>
          <Checkbox
            label="אני לא יודע/ת"
            checked={lastUnknown}
            onChange={(event) => edit(() => setLastUnknown(event.target.checked))}
          />
          {lastUnknown ? (
            <p className="text-sm text-slate-600">נניח שהרכב טופל לפי הספר עד היום.</p>
          ) : (
            <>
              <Input
                label="קילומטראז׳ בטיפול האחרון"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                placeholder="70000"
                value={lastKm}
                onChange={(event) => edit(() => setLastKm(event.target.value))}
                error={errors.lastKm}
                hint="לא חובה"
              />
              <Input
                label="תאריך הטיפול האחרון"
                type="date"
                dir="ltr"
                max={todayIso()}
                value={lastDate}
                onChange={(event) => edit(() => setLastDate(event.target.value))}
                error={errors.lastDate}
                hint="לא חובה"
              />
            </>
          )}
        </fieldset>

        {create.isError && (
          <div role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <p>
              {limitReached
                ? VEHICLE_LIMIT_MESSAGE
                : toUserMessage(create.error, CREATE_ERROR_MESSAGES)}
            </p>
            {(alreadyAdded || limitReached) && (
              <Link to="/vehicles" className="font-medium underline">
                לרכבים שלי
              </Link>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" loading={create.isPending} className="flex-1">
            הוספת הרכב
          </Button>
          <Button variant="secondary" onClick={onBack} disabled={create.isPending}>
            חזרה
          </Button>
        </div>
        {create.isPending && <SlowHint />}
      </form>
    </Card>
  );
}

function VehicleDetails({ found }: { found: PlateLookup }) {
  const testDate = found.testValidUntil ? formatDate(found.testValidUntil) : null;
  const rows: { label: string; value: string; ltr?: boolean }[] = [
    { label: "מספר רישוי", value: formatPlate(found.plate), ltr: true },
    { label: "יצרן", value: found.make },
    { label: "דגם", value: found.model },
    { label: "שנת ייצור", value: formatYear(found.year) },
    { label: "סוג", value: VEHICLE_TYPE_LABELS[found.vehicleType] },
    { label: "דלק", value: FUEL_TYPE_LABELS[found.fuelType] },
  ];
  if (testDate) rows.push({ label: "תוקף טסט", value: testDate });

  return (
    <dl className="divide-y divide-slate-100">
      {rows.map((row) => (
        <div key={row.label} className="flex justify-between gap-4 py-2">
          <dt className="text-slate-600">{row.label}</dt>
          <dd dir={row.ltr ? "ltr" : "auto"} className="font-medium">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
