import "./instrument";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { applySecurity } from "./security";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Render (and most hosts) put a proxy in front of the app. Trust exactly one hop so req.ip is the
  // real client IP - otherwise the auth rate limit would count every user as the same IP.
  app.getHttpAdapter().getInstance().set("trust proxy", 1);

  applySecurity(app);

  app.setGlobalPrefix("api");
  // CORS_ORIGIN can hold several comma-separated origins (e.g. production + preview URLs).
  const corsOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: corsOrigins });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Car Maintenance Tracker API")
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`API running on http://localhost:${port}/api (docs: /api/docs)`);
}

void bootstrap();
