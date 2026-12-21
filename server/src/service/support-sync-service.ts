import { CentralPath } from "../constants/central";
import { CacheKey, cacheKey } from "../constants/cache";
import {
  SyncJob,
  SYNC_LOCK_TTL_SECONDS,
  SYNC_TRANSACTION_TIMEOUT_MS,
  SyncStatus,
} from "../constants/sync";
import type { StudentSupport } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type {
  SupportSyncResult,
  SupportSyncSummary,
} from "../model/academic-sync-model";
import {
  centralSupportSchema,
  type CentralSupport,
} from "../validation/central-support-validation";
import {
  AcademicSyncValidationError,
  fetchAllPages,
} from "./central-sync-fetch";
import { STUDENT_ROSTER_PREFIX } from "./student-service";
import {
  hasSupportChanges,
  planSupportSync,
  sameMember,
  supportKey,
  toSupportRow,
  type SupportRow,
} from "./support-sync-plan";

type Catalog = { rows: Map<string, SupportRow>; withoutStudent: number };

// Assignments for students Learnspace does not hold (for example REGISTERED ones) are skipped.
async function buildCatalog(supports: CentralSupport[]): Promise<Catalog> {
  const students = await prismaClient.student.findMany({
    where: {
      central_id: {
        in: [...new Set(supports.map((support) => support.student_id))],
      },
    },
    select: { id: true, central_id: true, special_needs: true, is_active: true },
  });
  const studentIds = new Map(
    students.map((student) => [student.central_id, student]),
  );

  const rows = new Map<string, SupportRow>();
  const seen = new Set<string>();
  const supportedStudents = new Set<string>();
  let withoutStudent = 0;
  for (const support of supports) {
    const raw = JSON.stringify([
      support.student_id,
      support.role,
      support.workforce_member.type,
      support.workforce_member.id,
    ]);
    if (seen.has(raw))
      throw new AcademicSyncValidationError(
        "Central student-support-assignments changed during sync",
      );
    seen.add(raw);
    if (supportedStudents.has(support.student_id)) {
      throw new AcademicSyncValidationError(
        `Central student-support-assignments has more than one active SE Teacher for student ${support.student_id}`,
      );
    }
    supportedStudents.add(support.student_id);

    const student = studentIds.get(support.student_id);
    // An archived student needs no SE Teacher, even if Central still lists one.
    if (!student || !student.is_active) {
      withoutStudent += 1;
      continue;
    }
    if (!student.special_needs) {
      throw new AcademicSyncValidationError(
        `Central assigned an SE Teacher to student ${support.student_id} without Special Needs eligibility`,
      );
    }
    const row = toSupportRow(support, student.id);
    rows.set(supportKey(row), row);
  }
  return { rows, withoutStudent };
}

async function writeSupports(
  existing: StudentSupport[],
  rows: Map<string, SupportRow>,
  syncedAt: Date,
) {
  await prismaClient.$transaction(
    async (tx) => {
      const existingKeys = new Set<string>();
      const removed: string[] = [];
      for (const local of existing) {
        const key = supportKey(local);
        existingKeys.add(key);
        const row = rows.get(key);
        if (!row) removed.push(local.id);
        else if (!sameMember(local, row)) {
          await tx.studentSupport.update({
            where: { id: local.id },
            data: { ...row, synced_at: syncedAt },
          });
        }
      }
      await tx.studentSupport.deleteMany({ where: { id: { in: removed } } });
      await tx.studentSupport.createMany({
        data: [...rows]
          .filter(([key]) => !existingKeys.has(key))
          .map(([, row]) => ({ ...row, synced_at: syncedAt })),
      });
    },
    { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
  );
}

async function run(dryRun: boolean): Promise<SupportSyncSummary> {
  const supports = await fetchAllPages(
    CentralPath.STUDENT_SUPPORT_ASSIGNMENTS,
    centralSupportSchema,
  );
  const { rows, withoutStudent } = await buildCatalog(supports);
  const existing = await prismaClient.studentSupport.findMany();
  const summary = planSupportSync(existing, rows, withoutStudent);
  if (dryRun || !hasSupportChanges(summary)) return summary;

  await writeSupports(existing, rows, new Date());
  await Cache.delByPrefix(STUDENT_ROSTER_PREFIX);
  return summary;
}

export class SupportSyncService {
  static async syncSupports({
    dryRun = false,
  }: { dryRun?: boolean } = {}): Promise<SupportSyncResult> {
    const lock = await withLock(
      cacheKey(CacheKey.SYNC_LOCK, SyncJob.SUPPORTS),
      SYNC_LOCK_TTL_SECONDS,
      () => run(dryRun),
    );
    if (!lock.acquired) {
      logger.info("Support sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }

    if (lock.value.supports_without_student > 0) {
      logger.warn(
        "Support assignments point at students Learnspace does not hold",
        {
          count: lock.value.supports_without_student,
        },
      );
    }
    logger.info("Support sync finished", { dryRun, ...lock.value });
    return {
      status: SyncStatus.COMPLETED,
      dry_run: dryRun,
      summary: lock.value,
    };
  }
}
