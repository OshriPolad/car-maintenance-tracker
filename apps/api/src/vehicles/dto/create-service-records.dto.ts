import type { CreateServiceRecordsRequest } from "@cmt/shared";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { DATE_ONLY_PATTERN } from "./last-service.validators";

/** One visit to the garage: the services done on one day at one mileage. */
export class CreateServiceRecordsDto implements CreateServiceRecordsRequest {
  @ApiProperty({ example: "2026-12-01", description: "Day of the service (YYYY-MM-DD)" })
  @Matches(DATE_ONLY_PATTERN, { message: "date must be a date in the form YYYY-MM-DD" })
  @IsISO8601({ strict: true })
  date!: string;

  @ApiProperty({ example: 75000, minimum: 0, maximum: 2_000_000 })
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  km!: number;

  @ApiProperty({
    example: ["oil-change", "air-filter"],
    minItems: 1,
    maxItems: 30,
    description: "Service keys from this vehicle's schedule (see next-services)",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(100, { each: true })
  serviceKeys!: string[];

  @ApiPropertyOptional({
    example: 850,
    minimum: 0,
    maximum: 1_000_000,
    description: "Total cost of the visit in NIS",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  cost?: number;

  @ApiPropertyOptional({ example: "Replaced front brake pads too", maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
