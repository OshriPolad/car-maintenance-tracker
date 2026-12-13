import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import type { NextServicesResponse } from "@cmt/shared";
import type { AuthUser } from "../auth/auth-user";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateServiceRecordsDto } from "./dto/create-service-records.dto";
import { ServiceRecordResponseDto } from "./dto/service-record-response.dto";
import { VehicleServicesService } from "./vehicle-services.service";

@ApiTags("vehicle services")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: "Missing, invalid or expired access token" })
@ApiNotFoundResponse({ description: "Vehicle not found (or it belongs to another user)" })
@Controller("vehicles/:vehicleId")
export class VehicleServicesController {
  constructor(private readonly services: VehicleServicesService) {}

  @Get("next-services")
  @ApiOperation({
    summary: "The next services of a vehicle",
    description:
      'Returns match "no-template" with empty lists when we have no schedule for the model. ' +
      "That is not an error.",
  })
  @ApiOkResponse({ description: "NextServicesResponse (see @cmt/shared)" })
  @ApiBadRequestResponse({ description: "Vehicle id must be a UUID" })
  getNextServices(
    @CurrentUser() user: AuthUser,
    @Param("vehicleId", ParseUUIDPipe) vehicleId: string,
  ): Promise<NextServicesResponse> {
    return this.services.getNextServices(vehicleId, user.id);
  }

  @Post("service-records")
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: "Log one garage visit: one record per service, same date and km" })
  @ApiCreatedResponse({ type: ServiceRecordResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: "Invalid date, km, cost or service keys" })
  @ApiTooManyRequestsResponse({ description: "Too many requests" })
  createRecords(
    @CurrentUser() user: AuthUser,
    @Param("vehicleId", ParseUUIDPipe) vehicleId: string,
    @Body() dto: CreateServiceRecordsDto,
  ): Promise<ServiceRecordResponseDto[]> {
    return this.services.createRecords(vehicleId, user.id, dto);
  }

  @Get("service-records")
  @ApiOperation({ summary: "The service history of a vehicle, newest first" })
  @ApiOkResponse({ type: ServiceRecordResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: "Vehicle id must be a UUID" })
  listRecords(
    @CurrentUser() user: AuthUser,
    @Param("vehicleId", ParseUUIDPipe) vehicleId: string,
  ): Promise<ServiceRecordResponseDto[]> {
    return this.services.listRecords(vehicleId, user.id);
  }

  @Delete("service-records/:recordId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "Service record deleted" })
  @ApiBadRequestResponse({ description: "Ids must be UUIDs" })
  removeRecord(
    @CurrentUser() user: AuthUser,
    @Param("vehicleId", ParseUUIDPipe) vehicleId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
  ): Promise<void> {
    return this.services.removeRecord(vehicleId, user.id, recordId);
  }
}
