import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { VehicleResponse } from "@cmt/shared";
import { toUserMessage } from "../lib/errors";
import { queryKeys } from "../lib/queries";
import { parseKm, validateKm } from "../lib/validation";
import { VEHICLE_ERROR_MESSAGES, updateVehicle } from "../lib/vehicles";
import Button from "./Button";
import Input from "./Input";

/** Changes the current km. Mounted only while editing, so it starts fresh every time. */
export default function UpdateKmForm({
  vehicle,
  onDone,
}: {
  vehicle: VehicleResponse;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [km, setKm] = useState(String(vehicle.currentKm));
  const [error, setError] = useState<string>();

  const update = useMutation({
    mutationFn: (currentKm: number) =>
      updateVehicle(vehicle.id, {
        currentKm,
        // Send the saved baseline back, so changing the km never erases the last service.
        lastServiceKm: vehicle.lastServiceKm ?? null,
        lastServiceDate: vehicle.lastServiceDate ?? null,
      }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.vehicle(vehicle.id), saved);
      // The next services depend on the km, and the list shows it too.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(vehicle.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
      ]);
      onDone();
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateKm(km);
    setError(problem);
    const currentKm = parseKm(km);
    if (problem || currentKm === null) return;
    update.mutate(currentKm);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <Input
        label="קילומטראז׳ נוכחי"
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        value={km}
        onChange={(event) => {
          setKm(event.target.value);
          setError(undefined);
          update.reset();
        }}
        error={error}
      />
      {update.isError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {toUserMessage(update.error, VEHICLE_ERROR_MESSAGES)}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" loading={update.isPending}>
          שמירה
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={update.isPending}>
          ביטול
        </Button>
      </div>
    </form>
  );
}
