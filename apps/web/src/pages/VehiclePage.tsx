import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { VehicleResponse } from "@cmt/shared";
import { Link, useNavigate, useParams } from "react-router";
import Button from "../components/Button";
import Card from "../components/Card";
import ConfirmRow from "../components/ConfirmRow";
import LogServiceForm from "../components/LogServiceForm";
import NextServicesSection from "../components/NextServicesSection";
import ServiceHistory from "../components/ServiceHistory";
import SlowHint from "../components/SlowHint";
import UpdateKmForm from "../components/UpdateKmForm";
import { ApiError } from "../lib/api";
import { toUserMessage } from "../lib/errors";
import { formatKm, formatPlate, formatYear } from "../lib/format";
import { FUEL_TYPE_LABELS, VEHICLE_TYPE_LABELS } from "../lib/labels";
import { queryKeys, useVehicle } from "../lib/queries";
import { VEHICLE_ERROR_MESSAGES, deleteVehicle } from "../lib/vehicles";

export default function VehiclePage() {
  // The route is /vehicles/:id, so the id is always there.
  const { id = "" } = useParams();
  const vehicle = useVehicle(id);

  if (vehicle.isPending) {
    return (
      <section className="space-y-2">
        <p>טוען רכב…</p>
        <SlowHint />
      </section>
    );
  }

  if (vehicle.isError) {
    const notFound = vehicle.error instanceof ApiError && vehicle.error.status === 404;
    return (
      <Card className="space-y-3">
        <p role="alert" className="text-red-600">
          {toUserMessage(vehicle.error, VEHICLE_ERROR_MESSAGES)}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {!notFound && (
            <Button variant="secondary" onClick={() => void vehicle.refetch()}>
              נסו שוב
            </Button>
          )}
          <Link to="/vehicles" className="inline-flex min-h-11 items-center font-medium underline">
            חזרה לרכבים שלי
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <VehicleHeader vehicle={vehicle.data} />
      <NextServicesSection vehicle={vehicle.data} />
      <LogServiceForm vehicle={vehicle.data} />
      <ServiceHistory vehicleId={vehicle.data.id} />
    </div>
  );
}

function VehicleHeader({ vehicle }: { vehicle: VehicleResponse }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editingKm, setEditingKm] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const remove = useMutation({
    mutationFn: () => deleteVehicle(vehicle.id),
    onSuccess: async () => {
      // Forget everything about this vehicle, then refresh the list before going back to it.
      queryClient.removeQueries({ queryKey: queryKeys.vehicle(vehicle.id) });
      queryClient.removeQueries({ queryKey: queryKeys.nextServices(vehicle.id) });
      queryClient.removeQueries({ queryKey: queryKeys.serviceRecords(vehicle.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
      void navigate("/vehicles");
    },
  });

  return (
    <section className="space-y-3">
      <Link to="/vehicles" className="inline-flex min-h-11 items-center text-sm underline">
        ← הרכבים שלי
      </Link>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words">
              {vehicle.make} {vehicle.model}
            </h1>
            <p className="text-sm text-slate-600">
              {VEHICLE_TYPE_LABELS[vehicle.vehicleType]} · {formatYear(vehicle.year)} ·{" "}
              {FUEL_TYPE_LABELS[vehicle.fuelType]}
            </p>
          </div>
          <span
            dir="ltr"
            className="shrink-0 rounded border-2 border-slate-800 bg-yellow-300 px-2 py-1 font-mono text-sm font-bold"
          >
            {formatPlate(vehicle.plate)}
          </span>
        </div>

        {editingKm ? (
          <UpdateKmForm vehicle={vehicle} onDone={() => setEditingKm(false)} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="text-slate-600">קילומטראז׳ נוכחי: </span>
              <span className="font-semibold">{formatKm(vehicle.currentKm)}</span>
            </p>
            <Button variant="secondary" onClick={() => setEditingKm(true)}>
              עדכון קילומטראז׳
            </Button>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3">
          {confirmingDelete ? (
            <ConfirmRow
              question="למחוק את הרכב? גם היסטוריית הטיפולים שלו תימחק."
              confirmLabel="כן, למחוק את הרכב"
              onConfirm={() => remove.mutate()}
              onCancel={() => {
                remove.reset();
                setConfirmingDelete(false);
              }}
              loading={remove.isPending}
              error={
                remove.isError ? toUserMessage(remove.error, VEHICLE_ERROR_MESSAGES) : undefined
              }
            />
          ) : (
            <Button variant="secondary" onClick={() => setConfirmingDelete(true)}>
              מחיקת הרכב
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}
