import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { logger } from "./logger";

const adapter = new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` });

export const prismaClient = new PrismaClient({
  adapter,
  log: [
    { emit: "event", level: "error" },
    { emit: "event", level: "warn" },
  ],
});

prismaClient.$on("error", (e) => logger.error("Prisma error", e));
prismaClient.$on("warn", (e) => logger.warn("Prisma warning", e));
