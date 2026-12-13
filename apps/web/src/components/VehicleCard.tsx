import type { VehicleResponse, VehicleType } from "@cmt/shared";
import { Link } from "react-router";
import { formatKm, formatPlate, formatYear } from "../lib/format";
import { FUEL_TYPE_LABELS, VEHICLE_TYPE_LABELS } from "../lib/labels";
import Card from "./Card";

const TYPE_ICON: Record<VehicleType, string> = { CAR: "🚗", MOTORCYCLE: "🏍️" };

export default function VehicleCard({ vehicle }: { vehicle: VehicleResponse }) {
  return (
    <Link
      to={`/vehicles/${encodeURIComponent(vehicle.id)}`}
      className="block rounded-xl focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:outline-none"
    >
      <Card className="flex items-center gap-4 transition-shadow hover:shadow-md">
        <span aria-hidden="true" className="text-3xl">
          {TYPE_ICON[vehicle.vehicleType]}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold break-words">
            {vehicle.make} {vehicle.model}
          </h2>
          <p className="text-sm text-slate-600">
            {VEHICLE_TYPE_LABELS[vehicle.vehicleType]} · {formatYear(vehicle.year)} ·{" "}
            {FUEL_TYPE_LABELS[vehicle.fuelType]}
          </p>
          <p className="text-sm text-slate-600">{formatKm(vehicle.currentKm)}</p>
        </div>
        <span
          dir="ltr"
          className="shrink-0 rounded border-2 border-slate-800 bg-yellow-300 px-2 py-1 font-mono text-sm font-bold"
        >
          {formatPlate(vehicle.plate)}
        </span>
      </Card>
    </Link>
  );
}
