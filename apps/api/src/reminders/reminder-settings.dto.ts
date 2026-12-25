import type { ReminderSettings, UpdateReminderSettingsRequest } from "@cmt/shared";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, ValidateIf } from "class-validator";

/** A missing switch is left as it is; anything that is sent, null included, must be true or false. */
const IfSent = () => ValidateIf((_object: object, value: unknown) => value !== undefined);

/** Body of PATCH /users/me/reminder-settings. Only the switches that are sent change. */
export class UpdateReminderSettingsDto implements UpdateReminderSettingsRequest {
  @ApiPropertyOptional({ description: "Email when a service is due soon or overdue" })
  @IfSent()
  @IsBoolean()
  service?: boolean;

  @ApiPropertyOptional({ description: "Email before the annual test expires" })
  @IfSent()
  @IsBoolean()
  test?: boolean;

  @ApiPropertyOptional({ description: "Email when the mileage was not updated for 30 days" })
  @IfSent()
  @IsBoolean()
  updateKm?: boolean;
}

export class ReminderSettingsResponseDto implements ReminderSettings {
  @ApiProperty()
  service!: boolean;

  @ApiProperty()
  test!: boolean;

  @ApiProperty()
  updateKm!: boolean;
}
