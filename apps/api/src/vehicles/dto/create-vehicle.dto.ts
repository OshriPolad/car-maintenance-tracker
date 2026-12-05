import type { CreateVehicleRequest } from "@cmt/shared";
import { Transform } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsString, Matches, Max, Min } from "class-validator";
import { normalizePlate } from "../../integrations/data-gov-mapper";

export class CreateVehicleDto implements CreateVehicleRequest {
  @ApiProperty({
    example: "1234567",
    minLength: 5,
    maxLength: 9,
    pattern: "^[0-9]{5,9}$",
  })
  @Transform(({ value }) => (typeof value === "string" ? normalizePlate(value) : value))
  @IsString()
  @Matches(/^\d{5,9}$/)
  plate!: string;

  @ApiProperty({ example: 85000, minimum: 0, maximum: 2_000_000 })
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  currentKm!: number;
}
