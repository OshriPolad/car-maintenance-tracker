import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { AuthUser } from "../auth/auth-user";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ReminderSettingsResponseDto, UpdateReminderSettingsDto } from "./reminder-settings.dto";
import { ReminderSettingsService } from "./reminder-settings.service";

@ApiTags("users")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: "Missing, invalid or expired access token" })
@Controller("users/me/reminder-settings")
export class ReminderSettingsController {
  constructor(private readonly settings: ReminderSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Which reminder emails the logged-in user gets" })
  @ApiOkResponse({ type: ReminderSettingsResponseDto })
  get(@CurrentUser() user: AuthUser): Promise<ReminderSettingsResponseDto> {
    return this.settings.get(user.id);
  }

  @Patch()
  @ApiOperation({ summary: "Turn reminder emails on or off, each kind separately" })
  @ApiOkResponse({ type: ReminderSettingsResponseDto })
  @ApiBadRequestResponse({ description: "A switch is not true or false" })
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateReminderSettingsDto,
  ): Promise<ReminderSettingsResponseDto> {
    return this.settings.update(user.id, dto);
  }
}
