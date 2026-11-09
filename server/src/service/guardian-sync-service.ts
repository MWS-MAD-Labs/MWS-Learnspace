import { CentralPath } from "../constants/central";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_SYNC_LOCK_TTL_SECONDS, SYNC_TRANSACTION_TIMEOUT_MS, SyncJob, SyncStatus } from "../constants/sync";
import { LIMITS } from "../constants/limits";
import type { Guardian } from "../generated/prisma/client";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { GuardianSyncResult, GuardianSyncSummary } from "../model/academic-sync-model";
import { centralGuardianSchema, type CentralGuardian } from "../validation/central-guardian-validation";
import { AcademicSyncValidationError, fetchAllPages } from "./central-sync-fetch";
import { hasGuardianChanges, planGuardianSync, sameGuardian, toGuardianRow, type GuardianRow } from "./guardian-sync-plan";

type Catalog = { rows: Map<string, GuardianRow>; withoutStudent: number; invalidEmail: number };

// Guardians of students Learnspace does not hold are skipped, and so are rows with an address nobody can sign in with.
async function buildCatalog(guardians: CentralGuardian[]): Promise<Catalog> {
  const students = await prismaClient.student.findMany({
    where: { central_id: { in: [...new Set(guardians.map((guardian) => guardian.student_id))] } },
    select: { id: true, central_id: true },
  });
  const studentIds = new Map(students.map((student) => [student.central_id, student.id]));

  const rows = new Map<string, GuardianRow>();
  let withoutStudent = 0;
  let invalidEmail = 0;
  for (const guardian of guardians) {
    if (rows.has(guardian.id)) throw new AcademicSyncValidationError("Central guardians changed during sync");
    const studentId = studentIds.get(guardian.student_id);
    if (!studentId) {
      withoutStudent += 1;
      continue;
    }
    const row = toGuardianRow(guardian, studentId);
    if (!row) {
      invalidEmail += 1;
      continue;
    }
    rows.set(guardian.id, row);
  }
  return { rows, withoutStudent, invalidEmail };
}

// One query at a time in the transaction (docs/rules.md, Database).
async function writeGuardians(existing: Guardian[], rows: Map<string, GuardianRow>, syncedAt: Date) {
  const local = new Map(existing.map((guardian) => [guardian.central_id, guardian]));
  await prismaClient.$transaction(
    async (tx) => {
      for (const [centralId, row] of rows) {
        const found = local.get(centralId);
        if (!found) await tx.guardian.create({ data: { ...row, is_active: true, synced_at: syncedAt } });
        else if (!sameGuardian(found, row)) await tx.guardian.update({ where: { id: found.id }, data: { ...row, is_active: true, synced_at: syncedAt } });
      }
      // Guardians who left Central stay for what was published to them; only the flag changes.
      const gone = existing.filter((guardian) => guardian.is_active && !rows.has(guardian.central_id)).map((guardian) => guardian.id);
      await tx.guardian.updateMany({ where: { id: { in: gone } }, data: { is_active: false } });
    },
    { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
  );
}

async function run(dryRun: boolean): Promise<GuardianSyncSummary> {
  const guardians = await fetchAllPages(CentralPath.STUDENT_GUARDIANS, centralGuardianSchema, LIMITS.GUARDIAN_PAGES_MAX);
  const { rows, withoutStudent, invalidEmail } = await buildCatalog(guardians);
  const existing = await prismaClient.guardian.findMany();
  const summary = planGuardianSync(existing, rows, withoutStudent, invalidEmail);
  if (dryRun || !hasGuardianChanges(summary)) return summary;

  await writeGuardians(existing, rows, new Date());
  return summary;
}

export class GuardianSyncService {
  static async syncGuardians({ dryRun = false }: { dryRun?: boolean } = {}): Promise<GuardianSyncResult> {
    const lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.GUARDIANS), GUARDIAN_SYNC_LOCK_TTL_SECONDS, () => run(dryRun));
    if (!lock.acquired) {
      logger.info("Guardian sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }
    if (lock.value.guardians_invalid_email > 0) logger.warn("Central guardians with an email nobody can sign in with", { count: lock.value.guardians_invalid_email });
    logger.info("Guardian sync finished", { dryRun, ...lock.value });
    return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
  }
}
