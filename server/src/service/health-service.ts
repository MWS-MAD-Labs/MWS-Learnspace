import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { logger } from "../lib/logger";
import { DependencyStatus, type HealthResponse } from "../model/health-model";

async function probe(name: string, check: () => Promise<unknown>): Promise<DependencyStatus> {
  try {
    await check();
    return DependencyStatus.UP;
  } catch (error) {
    logger.error(`Health check failed: ${name}`, { error });
    return DependencyStatus.DOWN;
  }
}

export class HealthService {
  static pingDatabase() {
    return prismaClient.$queryRaw`SELECT 1`;
  }

  static pingRedis() {
    return redis.ping();
  }

  static async check(): Promise<HealthResponse> {
    const [database, cache] = await Promise.all([
      probe("database", () => HealthService.pingDatabase()),
      probe("redis", () => HealthService.pingRedis()),
    ]);

    const allUp = database === DependencyStatus.UP && cache === DependencyStatus.UP;

    return {
      status: allUp ? DependencyStatus.UP : DependencyStatus.DOWN,
      database,
      redis: cache,
    };
  }
}
