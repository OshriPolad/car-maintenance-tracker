import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import type { AuthUser } from "../auth/auth-user";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateVehicleDto } from "./dto/create-vehicle.dto";
import { UpdateVehicleDto } from "./dto/update-vehicle.dto";
import { VehicleResponseDto } from "./dto/vehicle-response.dto";
import { VehiclesService } from "./vehicles.service";

@ApiTags("vehicles")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: "Missing, invalid or expired access token" })
@Controller("vehicles")
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiCreatedResponse({ type: VehicleResponseDto })
  @ApiBadRequestResponse({ description: "Invalid license plate or mileage" })
  @ApiBadGatewayResponse({ description: "External data.gov.il API error or timeout" })
  @ApiNotFoundResponse({ description: "Vehicle plate not found in datasets" })
  @ApiConflictResponse({ description: "This user already has a vehicle with this plate" })
  @ApiTooManyRequestsResponse({ description: "Too many vehicle creation requests" })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateVehicleDto,
  ): Promise<VehicleResponseDto> {
    return this.vehicles.create(user.id, dto);
  }

  @Get()
  @ApiOkResponse({ type: VehicleResponseDto, isArray: true })
  list(@CurrentUser() user: AuthUser): Promise<VehicleResponseDto[]> {
    return this.vehicles.list(user.id);
  }

  @Get(":id")
  @ApiOkResponse({ type: VehicleResponseDto })
  @ApiBadRequestResponse({ description: "Vehicle id must be a UUID" })
  @ApiNotFoundResponse({ description: "Vehicle not found" })
  async findOne(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<VehicleResponseDto> {
    const vehicle = await this.vehicles.findOne(id, user.id);
    if (!vehicle) {
      throw new NotFoundException("Vehicle not found");
    }
    return vehicle;
  }

  @Patch(":id")
  @ApiOkResponse({ type: VehicleResponseDto })
  @ApiBadRequestResponse({ description: "Invalid vehicle id or mileage" })
  @ApiNotFoundResponse({ description: "Vehicle not found" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateVehicleDto,
  ): Promise<VehicleResponseDto> {
    return this.vehicles.update(id, user.id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "Vehicle deleted" })
  @ApiBadRequestResponse({ description: "Vehicle id must be a UUID" })
  @ApiNotFoundResponse({ description: "Vehicle not found" })
  remove(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.vehicles.remove(id, user.id);
  }
}
