import type { Vehicle, VehicleType } from "@cmt/shared";
import Card from "./Card";

const TYPE_ICON: Record<VehicleType, string> = { CAR: "🚗", MOTORCYCLE: "🏍️" };
const TYPE_LABEL: Record<VehicleType, string> = { CAR: "רכב", MOTORCYCLE: "אופנוע" };

export default function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  return (
    <Card className="flex items-center gap-4">
      <span aria-hidden="true" className="text-3xl">
        {TYPE_ICON[vehicle.vehicleType]}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg font-semibold">
          {vehicle.make} {vehicle.model}
        </h2>
        <p className="text-sm text-slate-600">
          {TYPE_LABEL[vehicle.vehicleType]} · {vehicle.year}
        </p>
        <p className="text-sm text-slate-600">{vehicle.currentKm.toLocaleString("he-IL")} ק״מ</p>
      </div>
      <span
        dir="ltr"
        className="shrink-0 rounded border-2 border-slate-800 bg-yellow-300 px-2 py-1 font-mono text-sm font-bold"
      >
        {vehicle.plate}
      </span>
    </Card>
  );
}
