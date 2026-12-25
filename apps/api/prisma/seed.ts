import {
  FuelType,
  PrismaClient,
  ReminderStatus,
  ReminderType,
  Role,
  VehicleType,
} from "@prisma/client";
import * as bcrypt from "bcrypt";
import { loadTemplates } from "./load-templates";
import { assertSeedAllowed } from "./seed-guard";

const prisma = new PrismaClient();

async function main() {
  // Local development only: see seed-guard.ts.
  assertSeedAllowed(process.env);

  const passwordHash = await bcrypt.hash("Password123!", 10);

  // 1. Test user
  const user = await prisma.user.upsert({
    where: { email: "test@cmt.local" },
    update: {},
    create: {
      email: "test@cmt.local",
      passwordHash,
      role: Role.PRIVATE,
    },
  });

  // 2. Load all validated service templates from data/service-templates/
  const { filesCount, servicesCount } = await loadTemplates(prisma);

  // 3. Two test vehicles (matching real loaded templates: Toyota Corolla 2021 & Yamaha XMAX 300 2022)
  const corolla = await prisma.vehicle.upsert({
    where: {
      userId_plate: {
        userId: user.id,
        plate: "12345678",
      },
    },
    update: {},
    create: {
      userId: user.id,
      plate: "12345678",
      make: "Toyota",
      model: "Corolla",
      year: 2021,
      vehicleType: VehicleType.CAR,
      fuelType: FuelType.HYBRID,
      currentKm: 42500,
      kmUpdatedAt: new Date("2026-11-20T10:00:00.000Z"),
    },
  });

  const xmax = await prisma.vehicle.upsert({
    where: {
      userId_plate: {
        userId: user.id,
        plate: "9876543",
      },
    },
    update: {},
    create: {
      userId: user.id,
      plate: "9876543",
      make: "Yamaha",
      model: "XMAX 300",
      year: 2022,
      vehicleType: VehicleType.MOTORCYCLE,
      fuelType: FuelType.PETROL,
      currentKm: 11200,
      kmUpdatedAt: new Date("2026-11-20T10:00:00.000Z"),
    },
  });

  // 4. Service records (only insert if vehicle has none yet so seed stays idempotent)
  const existingCorollaRecords = await prisma.serviceRecord.count({
    where: { vehicleId: corolla.id },
  });

  if (existingCorollaRecords === 0) {
    await prisma.serviceRecord.createMany({
      data: [
        {
          vehicleId: corolla.id,
          serviceKey: "oil-change",
          date: new Date("2025-05-10T08:00:00.000Z"),
          km: 15000,
          cost: 550,
          notes: "טיפול 15,000 ראשון",
        },
        {
          vehicleId: corolla.id,
          serviceKey: "oil-change",
          date: new Date("2026-03-15T08:00:00.000Z"),
          km: 30000,
          cost: 620,
          notes: "טיפול 30,000 + בדיקת בלמים",
        },
      ],
    });
  }

  const existingXmaxRecords = await prisma.serviceRecord.count({
    where: { vehicleId: xmax.id },
  });

  if (existingXmaxRecords === 0) {
    await prisma.serviceRecord.create({
      data: {
        vehicleId: xmax.id,
        serviceKey: "oil-change",
        date: new Date("2026-06-01T09:00:00.000Z"),
        km: 6000,
        cost: 285,
        notes: "טיפול 6,000 ק״מ",
      },
    });
  }

  // 5. Sample reminders
  const existingReminders = await prisma.reminder.count({
    where: { vehicleId: corolla.id },
  });

  if (existingReminders === 0) {
    await prisma.reminder.createMany({
      data: [
        {
          vehicleId: corolla.id,
          type: ReminderType.SERVICE,
          targetKey: "seed:sample",
          dueDate: new Date("2027-03-15T08:00:00.000Z"),
          dueKm: 45000,
          status: ReminderStatus.PENDING,
        },
        {
          vehicleId: xmax.id,
          type: ReminderType.SERVICE,
          targetKey: "seed:sample",
          dueDate: new Date("2027-06-01T09:00:00.000Z"),
          dueKm: 11000,
          status: ReminderStatus.PENDING,
        },
      ],
    });
  }

  console.log("Seed completed:", {
    user: user.email,
    templates: { filesCount, servicesCount },
    vehicles: [corolla.plate, xmax.plate],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
