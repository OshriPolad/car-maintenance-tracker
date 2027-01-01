import { Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { findTemplatesForVehicle } from "@cmt/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PrismaService } from "../prisma/prisma.service";
import type { VehicleLookupResult } from "./data-gov-mapper";
import { PlateLookupService } from "./plate-lookup.service";

export type { VehicleLookupResult } from "./data-gov-mapper";

@ApiTags("vehicles")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: "Missing, invalid or expired access token" })
@Controller("vehicles")
export class VehiclesLookupController {
  constructor(
    private readonly plateLookupService: PlateLookupService,
    private readonly prisma: PrismaService,
  ) {}

  @Get("lookup/:plate")
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOkResponse({
    description:
      "Vehicle details found in data.gov.il or cache, and whether a service schedule exists for it",
  })
  @ApiNotFoundResponse({ description: "Vehicle plate not found in datasets" })
  @ApiBadGatewayResponse({ description: "External data.gov.il API error or timeout" })
  @ApiTooManyRequestsResponse({ description: "Too many lookup requests" })
  async lookup(@Param("plate") plate: string): Promise<VehicleLookupResult> {
    const result = await this.plateLookupService.lookup(plate);
    const candidates = await this.prisma.serviceTemplate.findMany({
      where: { yearFrom: { lte: result.year }, yearTo: { gte: result.year } },
    });
    const hasSchedule =
      findTemplatesForVehicle(
        {
          make: result.make,
          model: result.model,
          year: result.year,
          fuelType: result.fuelType,
          engineCode: result.engineCode,
          modelCode: result.modelCode,
        },
        candidates,
      ).length > 0;

    return { ...result, hasSchedule };
  }

  @Post("lookup/:plate/request-schedule")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiNoContentResponse({ description: "Model schedule request recorded" })
  @ApiNotFoundResponse({ description: "Vehicle plate not found in datasets" })
  @ApiBadGatewayResponse({ description: "External data.gov.il API error or timeout" })
  @ApiTooManyRequestsResponse({ description: "Too many schedule request attempts" })
  async requestSchedule(@Param("plate") plate: string): Promise<void> {
    const result = await this.plateLookupService.lookup(plate);
    const engineCode = result.engineCode ?? "";

    await this.prisma.modelRequest.upsert({
      where: {
        make_model_year_engineCode: {
          make: result.make,
          model: result.model,
          year: result.year,
          engineCode,
        },
      },
      create: {
        make: result.make,
        model: result.model,
        year: result.year,
        engineCode,
        count: 1,
      },
      update: {
        count: { increment: 1 },
      },
    });
  }
}
