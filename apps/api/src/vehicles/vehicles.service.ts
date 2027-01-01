import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PlateLookupService } from "../integrations/plate-lookup.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateVehicleDto } from "./dto/create-vehicle.dto";
import {
  assertLastServiceKmWithinMileage,
  assertNotInFuture,
  dateOnlyToDate,
} from "./dto/last-service.validators";
import { UpdateVehicleDto } from "./dto/update-vehicle.dto";
import { VehicleResponseDto } from "./dto/vehicle-response.dto";

/** A user can keep at most this many vehicles (abuse limit from the sprint 2 security review). */
export const MAX_VEHICLES_PER_USER = 20;

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plateLookup: PlateLookupService,
  ) {}

  async create(userId: string, dto: CreateVehicleDto): Promise<VehicleResponseDto> {
    assertLastServiceKmWithinMileage(dto.lastServiceKm, dto.currentKm);
    if (dto.lastServiceDate != null) {
      assertNotInFuture(dto.lastServiceDate, "lastServiceDate");
    }

    const owned = await this.prisma.vehicle.count({ where: { userId } });
    if (owned >= MAX_VEHICLES_PER_USER) {
      throw new ConflictException(
        `A user can have at most ${MAX_VEHICLES_PER_USER} vehicles. Delete one to add another.`,
      );
    }

    const lookup = await this.plateLookup.lookup(dto.plate);

    try {
      const vehicle = await this.prisma.vehicle.create({
        data: {
          userId,
          plate: lookup.plate,
          make: lookup.make,
          model: lookup.model,
          year: lookup.year,
          vehicleType: lookup.vehicleType,
          fuelType: lookup.fuelType,
          engineCode: lookup.engineCode,
          modelCode: lookup.modelCode,
          currentKm: dto.currentKm,
          kmUpdatedAt: new Date(),
          lastServiceKm: dto.lastServiceKm ?? null,
          lastServiceDate: dto.lastServiceDate ? dateOnlyToDate(dto.lastServiceDate) : null,
        },
      });
      return VehicleResponseDto.fromVehicle(vehicle);
    } catch (error) {
      if (this.isPrismaError(error, "P2002")) {
        throw new ConflictException("This user already has a vehicle with this plate");
      }
      throw error;
    }
  }

  async list(userId: string): Promise<VehicleResponseDto[]> {
    const vehicles = await this.prisma.vehicle.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return vehicles.map(VehicleResponseDto.fromVehicle);
  }

  async findOne(id: string, userId: string): Promise<VehicleResponseDto | null> {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id, userId } });
    return vehicle ? VehicleResponseDto.fromVehicle(vehicle) : null;
  }

  /**
   * Updates the mileage and/or the last-service baseline. A field that is missing is left as it
   * is; `null` for a last-service field means "the user does not know" and clears it.
   */
  async update(id: string, userId: string, dto: UpdateVehicleDto): Promise<VehicleResponseDto> {
    const data: Prisma.VehicleUpdateInput = {};

    if (dto.currentKm !== undefined) {
      data.currentKm = dto.currentKm;
      data.kmUpdatedAt = new Date();
    }

    if (dto.lastServiceKm !== undefined) {
      if (dto.lastServiceKm !== null) {
        const currentKm = dto.currentKm ?? (await this.getOwnedCurrentKm(id, userId));
        assertLastServiceKmWithinMileage(dto.lastServiceKm, currentKm);
      }
      data.lastServiceKm = dto.lastServiceKm;
    }

    if (dto.lastServiceDate !== undefined) {
      if (dto.lastServiceDate !== null) {
        assertNotInFuture(dto.lastServiceDate, "lastServiceDate");
      }
      data.lastServiceDate = dto.lastServiceDate ? dateOnlyToDate(dto.lastServiceDate) : null;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException("At least one vehicle field must be provided");
    }

    try {
      const vehicle = await this.prisma.vehicle.update({ where: { id, userId }, data });
      return VehicleResponseDto.fromVehicle(vehicle);
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("Vehicle not found");
      }
      throw error;
    }
  }

  private async getOwnedCurrentKm(id: string, userId: string): Promise<number> {
    const vehicle = await this.prisma.vehicle.findFirst({
      where: { id, userId },
      select: { currentKm: true },
    });
    if (!vehicle) {
      throw new NotFoundException("Vehicle not found");
    }
    return vehicle.currentKm;
  }

  async remove(id: string, userId: string): Promise<void> {
    const result = await this.prisma.vehicle.deleteMany({ where: { id, userId } });
    if (result.count === 0) {
      throw new NotFoundException("Vehicle not found");
    }
  }

  private isPrismaError(
    error: unknown,
    code: string,
  ): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
  }
}
