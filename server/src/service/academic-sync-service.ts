import { CentralPath } from "../constants/central";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SYNC_LOCK_TTL_SECONDS, SyncStatus } from "../constants/sync";
import type { Prisma } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { CentralHttpClient } from "../lib/central-http";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import { hasChanges, type AcademicSyncResult, type AcademicSyncSummary } from "../model/academic-sync-model";
import { parseIsoDate } from "../utils/date";
import { centralAcademicYearsSchema, type CentralAcademicYear } from "../validation/central-academic-validation";
import { planAcademicSync } from "./academic-sync-plan";
import { ACADEMIC_YEARS_LIST_KEY } from "./academic-year-service";
import { parseCentral } from "./central-sync-fetch";

export { AcademicSyncValidationError } from "./central-sync-fetch";

async function fetchAcademicYears(): Promise<CentralAcademicYear[]> {
  const response = await CentralHttpClient.get(CentralPath.ACADEMIC_YEARS);
  return parseCentral(centralAcademicYearsSchema, response, CentralPath.ACADEMIC_YEARS).data;
}

async function writeYear(tx: Prisma.TransactionClient, year: CentralAcademicYear, syncedAt: Date) {
  const data = {
    name: year.academic_year,
    start_date: parseIsoDate(year.start_date),
    end_date: year.end_date ? parseIsoDate(year.end_date) : null,
    is_active: true,
    synced_at: syncedAt,
  };
  const saved = await tx.academicYear.upsert({
    where: { central_id: year.academic_year_id },
    create: { central_id: year.academic_year_id, ...data },
    update: data,
  });

  const keepIds = year.semesters.map((semester) => semester.semester_id);
  await tx.semester.deleteMany({ where: { academic_year_id: saved.id, central_id: { notIn: keepIds } } });
  // Positions are unique per year; flip them first so reordering never collides.
  await tx.semester.updateMany({ where: { academic_year_id: saved.id }, data: { position: { multiply: -1 } } });

  for (const semester of year.semesters) {
    const semesterData = {
      academic_year_id: saved.id,
      name: semester.name,
      position: semester.position,
      start_date: parseIsoDate(semester.start_date),
      end_date: parseIsoDate(semester.end_date),
      half_end_date: semester.half_end_date ? parseIsoDate(semester.half_end_date) : null,
      synced_at: syncedAt,
    };
    await tx.semester.upsert({
      where: { central_id: semester.semester_id },
      create: { central_id: semester.semester_id, ...semesterData },
      update: semesterData,
    });
  }
}

async function run(dryRun: boolean): Promise<AcademicSyncSummary> {
  const incoming = await fetchAcademicYears();
  const incomingIds = incoming.map((year) => year.academic_year_id);

  const [existing, activeElsewhere] = await Promise.all([
    prismaClient.academicYear.findMany({ where: { central_id: { in: incomingIds } }, include: { semesters: true } }),
    prismaClient.academicYear.count({ where: { is_active: true, central_id: { notIn: incomingIds } } }),
  ]);
  const summary = planAcademicSync(existing, incoming, activeElsewhere);
  if (dryRun || !hasChanges(summary)) return summary;

  const syncedAt = new Date();
  await prismaClient.$transaction(async (tx) => {
    for (const year of incoming) await writeYear(tx, year, syncedAt);
    // Old years stay for history; only the flag changes.
    await tx.academicYear.updateMany({
      where: { is_active: true, central_id: { notIn: incomingIds } },
      data: { is_active: false },
    });
  });
  await Cache.del(ACADEMIC_YEARS_LIST_KEY);
  return summary;
}

export class AcademicSyncService {
  static async syncAcademicYears({ dryRun = false }: { dryRun?: boolean } = {}): Promise<AcademicSyncResult> {
    const lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.ACADEMIC_YEARS), SYNC_LOCK_TTL_SECONDS, () =>
      run(dryRun),
    );
    if (!lock.acquired) {
      logger.info("Academic sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }

    logger.info("Academic sync finished", { dryRun, ...lock.value });
    return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
  }
}
