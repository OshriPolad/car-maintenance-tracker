import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { VehicleLookupResult } from "./data-gov-mapper";
import { PlateLookupService } from "./plate-lookup.service";

export type { VehicleLookupResult } from "./data-gov-mapper";

@ApiTags("vehicles")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ThrottlerGuard)
@ApiUnauthorizedResponse({ description: "Missing, invalid or expired access token" })
@Controller("vehicles")
export class VehiclesLookupController {
  constructor(private readonly plateLookupService: PlateLookupService) {}

  @Get("lookup/:plate")
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOkResponse({ description: "Vehicle details found in data.gov.il or cache" })
  @ApiNotFoundResponse({ description: "Vehicle plate not found in datasets" })
  @ApiBadGatewayResponse({ description: "External data.gov.il API error or timeout" })
  @ApiTooManyRequestsResponse({ description: "Too many lookup requests" })
  lookup(@Param("plate") plate: string): Promise<VehicleLookupResult> {
    return this.plateLookupService.lookup(plate);
  }
}
