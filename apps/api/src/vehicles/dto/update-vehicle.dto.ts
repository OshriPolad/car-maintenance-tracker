import type { UpdateVehicleRequest } from "@cmt/shared";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsInt, IsOptional, Max, Min } from "class-validator";

export class UpdateVehicleDto implements UpdateVehicleRequest {
  @ApiPropertyOptional({ example: 85000, minimum: 0, maximum: 2_000_000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  currentKm?: number;
}
