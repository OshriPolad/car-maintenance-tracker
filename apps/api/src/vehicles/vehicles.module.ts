import { Module } from "@nestjs/common";
import { IntegrationsModule } from "../integrations/integrations.module";
import { VehicleServicesController } from "./vehicle-services.controller";
import { VehicleServicesService } from "./vehicle-services.service";
import { VehiclesController } from "./vehicles.controller";
import { VehiclesService } from "./vehicles.service";

@Module({
  imports: [IntegrationsModule],
  controllers: [VehiclesController, VehicleServicesController],
  providers: [VehiclesService, VehicleServicesService],
  // The reminders job reuses the next-services calculation.
  exports: [VehicleServicesService],
})
export class VehiclesModule {}
