import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { SentryGlobalFilter, SentryModule } from "@sentry/nestjs/setup";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { HealthModule } from "./health/health.module";
import { IntegrationsModule } from "./integrations/integrations.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RemindersModule } from "./reminders/reminders.module";
import { UsersModule } from "./users/users.module";
import { VehiclesModule } from "./vehicles/vehicles.module";

export const GLOBAL_RATE_LIMIT_PER_MINUTE = 120;

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] }),
    // Global rate limit: every route allows 120 requests a minute per client IP. Routes that
    // need less set their own number with @Throttle (auth 10, vehicle creation 10, lookup 20,
    // logging a visit 30). The health check is excluded with @SkipThrottle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: GLOBAL_RATE_LIMIT_PER_MINUTE }]),
    PrismaModule,
    HealthModule,
    IntegrationsModule,
    UsersModule,
    VehiclesModule,
    AuthModule,
    RemindersModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    // One ThrottlerGuard for the whole app. Controllers must NOT add their own
    // @UseGuards(ThrottlerGuard): a second guard would count every request twice.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
