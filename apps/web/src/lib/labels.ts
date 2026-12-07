import type { FuelType, VehicleType } from "@cmt/shared";

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  CAR: "רכב",
  MOTORCYCLE: "אופנוע",
};

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  PETROL: "בנזין",
  DIESEL: "דיזל",
  HYBRID: "היברידי",
  PLUGIN_HYBRID: "פלאג-אין היברידי",
  ELECTRIC: "חשמלי",
};
