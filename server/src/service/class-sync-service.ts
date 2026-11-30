import { CentralPath } from "../constants/central";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SYNC_LOCK_TTL_SECONDS, SYNC_TRANSACTION_TIMEOUT_MS, SyncStatus } from "../constants/sync";
import type { Prisma } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import { hasChanges, type ClassSyncResult, type ClassSyncSummary } from "../model/academic-sync-model";
import { centralAssignmentSchema, centralClassSchema } from "../validation/central-class-validation";
import { AcademicSyncValidationError, fetchAllPages } from "./central-sync-fetch";
import { CLASSES_LIST_KEY } from "./class-service";
import { assignmentKey, buildClassCatalog, type ClassCatalog } from "./class-sync-catalog";
import {
  EXISTING_ASSIGNMENT_INCLUDE,
  EXISTING_CLASS_INCLUDE,
  EXISTING_GRADE_INCLUDE,
  existingAssignmentKey,
  planClassSync,
  sameMember,
  type ExistingClassState,
} from "./class-sync-plan";
import { syncGradeSubjects } from "./class-sync-grade-subjects";
import { matchSubjects, rekeyAssignments, writeSubjectRows, type SubjectMatches } from "./class-sync-subjects";
import { SUBJECTS_LIST_KEY } from "./subject-service";

type Tx = Prisma.TransactionClient;
type IdMap = Map<string, string>;

// Central id to Learnspace id. Classes need their academic year synced first.
async function academicYearIds(catalog: ClassCatalog): Promise<IdMap> {
  const centralIds = [...new Set(catalog.classes.map((item) => item.academic_year_id))];
  const years = await prismaClient.academicYear.findMany({ where: { central_id: { in: centralIds } } });
  const ids = new Map(years.map((year) => [year.central_id, year.id]));
  const missing = centralIds.find((id) => !ids.has(id));
  if (missing) throw new AcademicSyncValidationError(`Academic year ${missing} has not been synced`);
  return ids;
}

async function loadExisting(catalog: ClassCatalog): Promise<ExistingClassState> {
  const classIds = catalog.classes.map((item) => item.class_id);
  const [units, grades, classes, activeClassesElsewhere, subjectMatches, assignments] = await Promise.all([
    prismaClient.unit.findMany({ where: { central_id: { in: [...catalog.units.keys()] } } }),
    prismaClient.grade.findMany({ where: { central_id: { in: [...catalog.grades.keys()] } }, include: EXISTING_GRADE_INCLUDE }),
    prismaClient.class.findMany({ where: { central_id: { in: classIds } }, include: EXISTING_CLASS_INCLUDE }),
    prismaClient.class.count({ where: { is_active: true, central_id: { notIn: classIds } } }),
    matchSubjects(prismaClient, catalog.subjects),
    prismaClient.teachingAssignment.findMany({ include: EXISTING_ASSIGNMENT_INCLUDE }),
  ]);
  return { units, grades, classes, activeClassesElsewhere, subjectMatches, assignments };
}

async function writeUnits(tx: Tx, catalog: ClassCatalog, syncedAt: Date): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const [centralId, name] of catalog.units) {
    const saved = await tx.unit.upsert({
      where: { central_id: centralId },
      create: { central_id: centralId, name, synced_at: syncedAt },
      update: { name, synced_at: syncedAt },
    });
    ids.set(centralId, saved.id);
  }
  return ids;
}

async function writeGrades(tx: Tx, catalog: ClassCatalog, unitIds: IdMap, syncedAt: Date): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const [centralId, grade] of catalog.grades) {
    const unitId = grade.unitCentralId === null ? null : unitIds.get(grade.unitCentralId)!;
    // A grade seen only as an additional grade keeps the unit it already has.
    const unit = grade.hasUnit ? { unit_id: unitId } : {};
    const saved = await tx.grade.upsert({
      where: { central_id: centralId },
      create: { central_id: centralId, name: grade.name, synced_at: syncedAt, ...unit },
      update: { name: grade.name, synced_at: syncedAt, ...unit },
    });
    ids.set(centralId, saved.id);
  }
  return ids;
}

async function writeClasses(tx: Tx, catalog: ClassCatalog, gradeIds: IdMap, yearIds: IdMap, syncedAt: Date) {
  const ids: IdMap = new Map();
  for (const item of catalog.classes) {
    const data = {
      name: item.class_name,
      grade_id: gradeIds.get(item.grade_id)!,
      academic_year_id: yearIds.get(item.academic_year_id)!,
      is_active: true,
      synced_at: syncedAt,
    };
    const saved = await tx.class.upsert({
      where: { central_id: item.class_id },
      create: { central_id: item.class_id, ...data },
      update: data,
    });
    await tx.classAdditionalGrade.deleteMany({ where: { class_id: saved.id } });
    await tx.classAdditionalGrade.createMany({
      data: item.additional_grade_ids.map((gradeId) => ({ class_id: saved.id, grade_id: gradeIds.get(gradeId)! })),
    });
    ids.set(item.class_id, saved.id);
  }

  // Old classes stay for history; only the flag changes.
  await tx.class.updateMany({
    where: { is_active: true, central_id: { notIn: catalog.classes.map((item) => item.class_id) } },
    data: { is_active: false },
  });
  return ids;
}

async function writeAssignments(
  tx: Tx,
  catalog: ClassCatalog,
  existing: ExistingClassState,
  ids: { classes: IdMap; subjects: IdMap },
  matches: SubjectMatches,
  syncedAt: Date,
) {
  // The subjects are written first, so an assignment is keyed by the row of its subject, as a row there is.
  const incomingByKey = rekeyAssignments(catalog, matches, (assignment, identity) => assignmentKey({ ...assignment, subjectIdentity: identity }));
  const existingKeys = new Set<string>();
  const removed: string[] = [];
  for (const row of existing.assignments) {
    const key = existingAssignmentKey(row);
    existingKeys.add(key);
    const incoming = incomingByKey.get(key);
    if (!incoming) removed.push(row.id);
    else if (!sameMember(row, incoming)) {
      await tx.teachingAssignment.update({
        where: { id: row.id },
        data: {
          member_person_id: incoming.memberPersonId,
          member_email: incoming.memberEmail,
          member_name: incoming.memberName,
          member_job_position: incoming.memberJobPosition,
          synced_at: syncedAt,
        },
      });
    }
  }
  await tx.teachingAssignment.deleteMany({ where: { id: { in: removed } } });

  const added = [...incomingByKey].filter(([key]) => !existingKeys.has(key));
  await tx.teachingAssignment.createMany({
    data: added.map(([, assignment]) => ({
      class_id: ids.classes.get(assignment.classCentralId)!,
      role: assignment.role,
      subject_id: assignment.subjectToken === null ? null : ids.subjects.get(assignment.subjectToken)!,
      member_type: assignment.memberType,
      member_central_id: assignment.memberCentralId,
      member_person_id: assignment.memberPersonId,
      member_email: assignment.memberEmail,
      member_name: assignment.memberName,
      member_job_position: assignment.memberJobPosition,
      synced_at: syncedAt,
    })),
  });
}

async function run(dryRun: boolean): Promise<ClassSyncSummary> {
  const classes = await fetchAllPages(CentralPath.CLASSES, centralClassSchema);
  const assignments = await fetchAllPages(CentralPath.CLASS_TEACHER_ASSIGNMENTS, centralAssignmentSchema);
  const catalog = buildClassCatalog(classes, assignments);
  const yearIds = await academicYearIds(catalog);

  const existing = await loadExisting(catalog);
  const summary = planClassSync(existing, catalog);
  if (dryRun) return summary;
  // The subjects of the grades are read in every run, as they change in Central without a class or an assignment changing.
  const gradeSubjects = async () => {
    const result = await syncGradeSubjects();
    if (result.linked > 0 || result.unlinked > 0) await Promise.all([Cache.del(SUBJECTS_LIST_KEY), Cache.del(CLASSES_LIST_KEY)]);
  };
  if (!hasChanges(summary)) {
    await gradeSubjects();
    return summary;
  }

  const syncedAt = new Date();
  await prismaClient.$transaction(
    async (tx) => {
      const unitIds = await writeUnits(tx, catalog, syncedAt);
      const gradeIds = await writeGrades(tx, catalog, unitIds, syncedAt);
      const classIds = await writeClasses(tx, catalog, gradeIds, yearIds, syncedAt);
      const subjectIds = await writeSubjectRows(tx, catalog.subjects, existing.subjectMatches, syncedAt);
      await writeAssignments(tx, catalog, existing, { classes: classIds, subjects: subjectIds }, existing.subjectMatches, syncedAt);
    },
    { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
  );
  await Promise.all([Cache.del(CLASSES_LIST_KEY), Cache.delByPrefix(`${CacheKey.ACADEMIC_CLASSES}:year:`), Cache.del(SUBJECTS_LIST_KEY)]);
  await gradeSubjects();
  return summary;
}

export class ClassSyncService {
  static async syncClasses({ dryRun = false }: { dryRun?: boolean } = {}): Promise<ClassSyncResult> {
    const lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.CLASSES), SYNC_LOCK_TTL_SECONDS, () => run(dryRun));
    if (!lock.acquired) {
      logger.info("Class sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }

    logger.info("Class sync finished", { dryRun, ...lock.value });
    return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
  }
}
