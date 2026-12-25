import { Module } from "@nestjs/common";
import { IntegrationsModule } from "../integrations/integrations.module";
import { VehiclesModule } from "../vehicles/vehicles.module";
import { CronSecretGuard } from "./cron-secret.guard";
import { EmailService } from "./email.service";
import { ReminderSettingsController } from "./reminder-settings.controller";
import { ReminderSettingsService } from "./reminder-settings.service";
import { RemindersController } from "./reminders.controller";
import { RemindersService } from "./reminders.service";

@Module({
  imports: [VehiclesModule, IntegrationsModule],
  controllers: [RemindersController, ReminderSettingsController],
  providers: [RemindersService, ReminderSettingsService, EmailService, CronSecretGuard],
})
export class RemindersModule {}
