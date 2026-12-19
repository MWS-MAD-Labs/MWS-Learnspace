import { CentralPath } from "../constants/central";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import { centralGradeSubjectSchema } from "../validation/central-class-validation";
import { fetchAllPages } from "./central-sync-fetch";
import type { IncomingSubject } from "./class-sync-catalog";
import { matchSubjects, writeSubjectRows } from "./class-sync-subjects";
import { SYNC_TRANSACTION_TIMEOUT_MS } from "../constants/sync";

// The subjects of each grade as Central tells them, which is where it is said which subjects a homeroom teacher holds. A grade Central lists subjects for takes
// them: the ones named are added to the grade (a subject new to Learnspace is made), and the ones it no longer names are taken away. The scale a subject is
// marked on is kept by Learnspace. A grade Central names no subject for is left as it is, so nothing is lost before Central has been filled in. Not being able
// to read the list (an older Central) leaves the grades as they are and does not fail the class sync.
export async function syncGradeSubjects(): Promise<{ linked: number; unlinked: number }> {
  try {
    const rows = await fetchAllPages(CentralPath.GRADE_SUBJECTS, centralGradeSubjectSchema);
    if (rows.length === 0) return { linked: 0, unlinked: 0 };

    const subjects = new Map<string, IncomingSubject>(rows.map((row) => [row.subject_id, { centralId: row.subject_id, name: row.subject_name, pillar: row.subject_pillar, homeroomHeld: row.subject_homeroom_held, isReligionSubject: row.subject_is_religion, religionCoverageMode: row.subject_religion_coverage_mode, religionCodes: row.subject_religion_codes }]));
    const wanted = new Map<string, Set<string>>();
    for (const row of rows) wanted.set(row.grade_id, (wanted.get(row.grade_id) ?? new Set()).add(row.subject_id));

    const grades = await prismaClient.grade.findMany({ where: { central_id: { in: [...wanted.keys()] } }, select: { id: true, central_id: true } });
    if (grades.length === 0) return { linked: 0, unlinked: 0 };
    const matches = await matchSubjects(prismaClient, subjects);
    const syncedAt = new Date();
    let linked = 0;
    let unlinked = 0;
    await prismaClient.$transaction(
      async (tx) => {
        const subjectIds = await writeSubjectRows(tx, subjects, matches, syncedAt);
        for (const grade of grades) {
          const keep = [...wanted.get(grade.central_id)!].map((token) => subjectIds.get(token)!);
          const have = await tx.gradeSubject.findMany({ where: { grade_id: grade.id, subject: { own: false } }, select: { subject_id: true } });
          const haveIds = new Set(have.map((row) => row.subject_id));
          const add = keep.filter((id) => !haveIds.has(id));
          if (add.length > 0) await tx.gradeSubject.createMany({ data: add.map((subject_id) => ({ grade_id: grade.id, subject_id })), skipDuplicates: true });
          const gone = await tx.gradeSubject.deleteMany({ where: { grade_id: grade.id, subject_id: { notIn: keep }, subject: { own: false } } });
          await tx.grade.update({ where: { id: grade.id }, data: { subjects_central_at: syncedAt } });
          linked += add.length;
          unlinked += gone.count;
        }
      },
      { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
    );
    return { linked, unlinked };
  } catch (error) {
    logger.warn("The subjects of the grades could not be synced from Central", { error: String(error) });
    return { linked: 0, unlinked: 0 };
  }
}
