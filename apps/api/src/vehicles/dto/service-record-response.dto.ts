import type { ServiceRecordResponse } from "@cmt/shared";
import { ApiProperty } from "@nestjs/swagger";
import type { ServiceRecord } from "@prisma/client";
import { dateToDateOnly } from "./last-service.validators";

export class ServiceRecordResponseDto implements ServiceRecordResponse {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "oil-change" })
  serviceKey!: string;

  @ApiProperty({ example: "2026-12-01" })
  date!: string;

  @ApiProperty({ example: 75000 })
  km!: number;

  @ApiProperty({ example: 850, nullable: true, type: Number })
  cost!: number | null;

  @ApiProperty({ example: null, nullable: true, type: String })
  notes!: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  static fromRecord(record: ServiceRecord): ServiceRecordResponseDto {
    return {
      id: record.id,
      serviceKey: record.serviceKey,
      date: dateToDateOnly(record.date),
      km: record.km,
      cost: record.cost,
      notes: record.notes,
      createdAt: record.createdAt.toISOString(),
    };
  }
}
