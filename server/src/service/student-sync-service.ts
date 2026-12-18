import { CentralPath } from "../constants/central";
import { Religion } from "../generated/prisma/client";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SYNC_LOCK_TTL_SECONDS, SYNC_TRANSACTION_TIMEOUT_MS, SyncStatus } from "../constants/sync";
import { Cache } from "../lib/cache";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { StudentSyncResult, StudentSyncSummary } from "../model/academic-sync-model";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { todayIn } from "../utils/date";
import { unique } from "../validation/central-academic-validation";
import { centralReligionSchema, centralSpecialEducationSchema, centralStudentSchema, type CentralStudent } from "../validation/central-student-validation";
import { AcademicSyncValidationError, fetchAllPages } from "./central-sync-fetch";
import { STUDENT_ROSTER_PREFIX } from "./student-service";
import { StudentPeriodService } from "./student-period-service";
import { hasStudentChanges, planStudentSync, toStudentRow, type ReligionMap, type SpecialEducationMap, type StudentRow } from "./student-sync-plan";

// Central id to Learnspace id for the classes and grades the students point at.
async function resolveIds(students: CentralStudent[]) {
  const classCentralIds = students.flatMap((student) => (student.current_class_id ? [student.current_class_id] : []));
  const gradeCentralIds = students.map((student) => student.current_grade_id);
  const [classes, grades] = await Promise.all([
    prismaClient.class.findMany({ where: { central_id: { in: [...new Set(classCentralIds)] } }, select: { id: true, central_id: true } }),
    prismaClient.grade.findMany({ where: { central_id: { in: [...new Set(gradeCentralIds)] } }, select: { id: true, central_id: true } }),
  ]);
  return {
    classIds: new Map(classes.map((row) => [row.central_id, row.id])),
    gradeIds: new Map(grades.map((row) => [row.central_id, row.id])),
  };
}

async function writeStudents(rows: StudentRow[], syncedAt: Date) {
  const today = todayIn(SCHOOL_TIME_ZONE, syncedAt);
  await prismaClient.$transaction(
    async (tx) => {
      for (const row of rows) {
        const data = { ...row, is_active: true, synced_at: syncedAt };
        const student = await tx.student.upsert({ where: { central_id: row.central_id }, create: data, update: data });
        await StudentPeriodService.reconcile(tx, student.id, row.class_id, today);
      }
      // Students who left stay for history; only the flag changes, and the class they were in is closed.
      const left = await tx.student.findMany({
        where: { is_active: true, central_id: { notIn: rows.map((row) => row.central_id) } },
        select: { id: true },
      });
      await tx.student.updateMany({ where: { id: { in: left.map((student) => student.id) } }, data: { is_active: false } });
      for (const student of left) await StudentPeriodService.reconcile(tx, student.id, null, today);
    },
    { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
  );
}

// A Central that cannot answer leaves the stored flags as they are, instead of clearing them.
async function fetchSpecialEducation(): Promise<SpecialEducationMap | undefined> {
  try {
    const items = await fetchAllPages(CentralPath.SPECIAL_EDUCATION_STUDENTS, centralSpecialEducationSchema);
    return new Map(items.map((item) => [item.id, {
      needTypes: item.need_types,
      learningSupportSummary: item.learning_support_summary,
      classroomAccommodations: item.accommodations,
      ...(item.birth_date !== undefined
        ? {
            profile: {
              // Central sends the day at midnight UTC.
              birthDate: new Date(item.birth_date.slice(0, 10)),
              address: item.address ?? null,
              phone: item.phone ?? null,
              principalName: item.team?.principal?.full_name ?? null,
              seHeadName: item.team?.se_head?.full_name ?? null,
            },
          }
        : {}),
    }]));
  } catch (error) {
    logger.warn("Special Education roster not read, flags kept as they were", { error: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

// The same for religions: read with their own scope, so a Central that refuses leaves the stored ones.
async function fetchReligions(): Promise<ReligionMap | undefined> {
  try {
    const items = await fetchAllPages(CentralPath.STUDENT_RELIGIONS, centralReligionSchema);
    return new Map(items.map((item) => [item.student_id, { religion: item.religion, religionOther: item.religion === Religion.OTHER ? item.religion_other : null }]));
  } catch (error) {
    logger.warn("Student religions not read, kept as they were", { error: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

async function run(dryRun: boolean): Promise<StudentSyncSummary> {
  const students = await fetchAllPages(CentralPath.STUDENTS, centralStudentSchema);
  // A repeat means a row moved between pages and another may be missing.
  if (!unique(students.map((student) => student.id))) {
    throw new AcademicSyncValidationError("Central students changed during sync");
  }

  const { classIds, gradeIds } = await resolveIds(students);
  const specialEducation = await fetchSpecialEducation();
  const religions = await fetchReligions();
  const rows = students.map((student) => toStudentRow(student, classIds, gradeIds, specialEducation, religions));
  const centralIds = rows.map((row) => row.central_id);
  const [existing, activeElsewhere] = await Promise.all([
    prismaClient.student.findMany({ where: { central_id: { in: centralIds } } }),
    prismaClient.student.count({ where: { is_active: true, central_id: { notIn: centralIds } } }),
  ]);
  const summary = planStudentSync(existing, rows, activeElsewhere);
  if (dryRun) return summary;

  // Central dates are instants; a school day is the date in the school's time zone.
  const starts = new Map(
    students.flatMap((student): [string, string | null][] =>
      student.enrollment_start_date === undefined
        ? []
        : [[student.id, student.enrollment_start_date === null ? null : todayIn(SCHOOL_TIME_ZONE, new Date(student.enrollment_start_date))]],
    ),
  );
  if (hasStudentChanges(summary)) {
    await writeStudents(rows, new Date());
    await Cache.delByPrefix(STUDENT_ROSTER_PREFIX);
  }
  // A start date can change with nothing else about the student changing.
  const ids = new Map((await prismaClient.student.findMany({ where: { central_id: { in: centralIds } }, select: { id: true, central_id: true } })).map((row) => [row.central_id, row.id]));
  await StudentPeriodService.applyStarts(
    prismaClient,
    new Map([...starts].flatMap(([centralStudentId, start]): [string, string | null][] => (ids.has(centralStudentId) ? [[ids.get(centralStudentId)!, start]] : []))),
  );
  return summary;
}

export class StudentSyncService {
  static async syncStudents({ dryRun = false }: { dryRun?: boolean } = {}): Promise<StudentSyncResult> {
    const lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.STUDENTS), SYNC_LOCK_TTL_SECONDS, () => run(dryRun));
    if (!lock.acquired) {
      logger.info("Student sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }

    if (lock.value.students_without_class > 0) {
      logger.warn("Students point at classes Learnspace has not synced", { count: lock.value.students_without_class });
    }
    logger.info("Student sync finished", { dryRun, ...lock.value });
    return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
  }
}
