import type { UpdateVehicleRequest } from "@cmt/shared";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsInt, IsISO8601, IsOptional, Matches, Max, Min } from "class-validator";
import { DATE_ONLY_PATTERN } from "./last-service.validators";

export class UpdateVehicleDto implements UpdateVehicleRequest {
  @ApiPropertyOptional({ example: 85000, minimum: 0, maximum: 2_000_000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  currentKm?: number;

  @ApiPropertyOptional({
    example: 80000,
    minimum: 0,
    maximum: 2_000_000,
    nullable: true,
    description: "Km at the last service. null or missing: the user does not know.",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  lastServiceKm?: number | null;

  @ApiPropertyOptional({
    example: "2026-05-14",
    nullable: true,
    description: "Day of the last service (YYYY-MM-DD). null or missing: unknown.",
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: "lastServiceDate must be a date in the form YYYY-MM-DD" })
  @IsISO8601({ strict: true })
  lastServiceDate?: string | null;
}
