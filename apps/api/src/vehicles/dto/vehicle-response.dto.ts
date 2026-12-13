import type { VehicleResponse } from "@cmt/shared";
import { ApiProperty } from "@nestjs/swagger";
import { FuelType, type Vehicle, VehicleType } from "@prisma/client";
import { dateToDateOnly } from "./last-service.validators";

export class VehicleResponseDto implements VehicleResponse {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "1234567" })
  plate!: string;

  @ApiProperty({ example: "Toyota" })
  make!: string;

  @ApiProperty({ example: "Corolla" })
  model!: string;

  @ApiProperty({ example: 2022 })
  year!: number;

  @ApiProperty({ enum: VehicleType })
  vehicleType!: VehicleType;

  @ApiProperty({ enum: FuelType })
  fuelType!: FuelType;

  @ApiProperty({ example: 85000 })
  currentKm!: number;

  @ApiProperty({ format: "date-time" })
  kmUpdatedAt!: string;

  @ApiProperty({ example: 80000, nullable: true, type: Number })
  lastServiceKm!: number | null;

  @ApiProperty({ example: "2026-05-14", nullable: true, type: String })
  lastServiceDate!: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;

  static fromVehicle(vehicle: Vehicle): VehicleResponseDto {
    return {
      id: vehicle.id,
      plate: vehicle.plate,
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      vehicleType: vehicle.vehicleType,
      fuelType: vehicle.fuelType,
      currentKm: vehicle.currentKm,
      kmUpdatedAt: vehicle.kmUpdatedAt.toISOString(),
      lastServiceKm: vehicle.lastServiceKm,
      lastServiceDate: vehicle.lastServiceDate ? dateToDateOnly(vehicle.lastServiceDate) : null,
      createdAt: vehicle.createdAt.toISOString(),
      updatedAt: vehicle.updatedAt.toISOString(),
    };
  }
}
