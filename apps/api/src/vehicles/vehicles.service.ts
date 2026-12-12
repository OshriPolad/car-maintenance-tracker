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
import { UpdateVehicleDto } from "./dto/update-vehicle.dto";
import { VehicleResponseDto } from "./dto/vehicle-response.dto";

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plateLookup: PlateLookupService,
  ) {}

  async create(userId: string, dto: CreateVehicleDto): Promise<VehicleResponseDto> {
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
          currentKm: dto.currentKm,
          kmUpdatedAt: new Date(),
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

  async update(id: string, userId: string, dto: UpdateVehicleDto): Promise<VehicleResponseDto> {
    if (dto.currentKm === undefined) {
      throw new BadRequestException("At least one vehicle field must be provided");
    }

    try {
      const vehicle = await this.prisma.vehicle.update({
        where: { id, userId },
        data: { currentKm: dto.currentKm, kmUpdatedAt: new Date() },
      });
      return VehicleResponseDto.fromVehicle(vehicle);
    } catch (error) {
      if (this.isPrismaError(error, "P2025")) {
        throw new NotFoundException("Vehicle not found");
      }
      throw error;
    }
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
