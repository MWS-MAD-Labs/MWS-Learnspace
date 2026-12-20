import type { AcademicYear, Semester } from "../generated/prisma/client";
import type { AcademicSyncSummary } from "../model/academic-sync-model";
import { formatIsoDate } from "../utils/date";
import { CentralAcademicYearStatus, type CentralAcademicYear, type CentralSemester } from "../validation/central-academic-validation";

export type ExistingYear = AcademicYear & { semesters: Semester[] };

export const centralAcademicYearIsActive = (incoming: CentralAcademicYear, now: Date): boolean => {
  if (incoming.status) return incoming.status === CentralAcademicYearStatus.ACTIVE;
  const today = now.toISOString().slice(0, 10);
  return incoming.start_date <= today && (incoming.end_date === null || today <= incoming.end_date);
};

const sameYear = (local: ExistingYear, incoming: CentralAcademicYear, now: Date) =>
  local.name === incoming.academic_year &&
  formatIsoDate(local.start_date) === incoming.start_date &&
  (local.end_date ? formatIsoDate(local.end_date) : null) === incoming.end_date &&
  local.is_active === centralAcademicYearIsActive(incoming, now);

const sameSemester = (local: Semester, incoming: CentralSemester) =>
  local.name === incoming.name &&
  local.position === incoming.position &&
  formatIsoDate(local.start_date) === incoming.start_date &&
  formatIsoDate(local.end_date) === incoming.end_date &&
  (local.half_end_date ? formatIsoDate(local.half_end_date) : null) === incoming.half_end_date;

// Counts what a sync would change, without touching the database.
export function planAcademicSync(
  existing: ExistingYear[],
  incoming: CentralAcademicYear[],
  now: Date = new Date(),
): AcademicSyncSummary {
  const incomingById = new Map(incoming.map((year) => [year.academic_year_id, year]));
  const summary: AcademicSyncSummary = {
    years_created: 0,
    years_updated: 0,
    years_deactivated: existing.filter((year) => year.is_active && (!incomingById.has(year.central_id) || !centralAcademicYearIsActive(incomingById.get(year.central_id)!, now))).length,
    semesters_created: 0,
    semesters_updated: 0,
    semesters_deleted: 0,
  };
  const byCentralId = new Map(existing.map((year) => [year.central_id, year]));

  for (const year of incoming) {
    const local = byCentralId.get(year.academic_year_id);
    if (!local) {
      summary.years_created += 1;
      summary.semesters_created += year.semesters.length;
      continue;
    }
    if (!sameYear(local, year, now)) summary.years_updated += 1;

    const localSemesters = new Map(local.semesters.map((semester) => [semester.central_id, semester]));
    const incomingIds = new Set(year.semesters.map((semester) => semester.semester_id));
    for (const semester of year.semesters) {
      const current = localSemesters.get(semester.semester_id);
      if (!current) summary.semesters_created += 1;
      else if (!sameSemester(current, semester)) summary.semesters_updated += 1;
    }
    summary.semesters_deleted += local.semesters.filter((semester) => !incomingIds.has(semester.central_id)).length;
  }

  return summary;
}
