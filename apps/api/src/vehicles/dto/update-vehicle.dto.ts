import type { UpdateVehicleRequest } from "@cmt/shared";
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";

export class UpdateVehicleDto implements UpdateVehicleRequest {
  @ApiProperty({ example: 85000, minimum: 0, maximum: 2_000_000 })
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  currentKm!: number;
}
