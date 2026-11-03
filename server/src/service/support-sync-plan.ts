import type { StudentSupport } from "../generated/prisma/client";
import type { SupportSyncSummary } from "../model/academic-sync-model";
import type { CentralSupport } from "../validation/central-support-validation";

// What a synced support row should hold, with the student resolved to its Learnspace id.
export type SupportRow = Pick<
  StudentSupport,
  "student_id" | "role" | "member_type" | "member_central_id" | "member_person_id" | "member_email" | "member_name"
>;

// Who the member is (person, email, name) is not part of the key, so those changes update the row.
export const supportKey = (row: Pick<SupportRow, "student_id" | "role" | "member_type" | "member_central_id">) =>
  JSON.stringify([row.student_id, row.role, row.member_type, row.member_central_id]);

export const toSupportRow = (support: CentralSupport, studentId: string): SupportRow => ({
  student_id: studentId,
  role: support.role,
  member_type: support.workforce_member.type,
  member_central_id: support.workforce_member.id,
  member_person_id: support.workforce_member.person_id,
  member_email: support.workforce_member.email,
  member_name: support.workforce_member.full_name,
});

export const sameMember = (local: StudentSupport, row: SupportRow) =>
  local.member_person_id === row.member_person_id &&
  local.member_email === row.member_email &&
  local.member_name === row.member_name;

// Counts what a support sync would change, without touching the database.
export function planSupportSync(existing: StudentSupport[], rows: Map<string, SupportRow>, withoutStudent: number) {
  const summary: SupportSyncSummary = {
    supports_created: 0,
    supports_updated: 0,
    supports_deleted: 0,
    supports_without_student: withoutStudent,
  };
  const existingKeys = new Set<string>();
  for (const local of existing) {
    const key = supportKey(local);
    existingKeys.add(key);
    const row = rows.get(key);
    if (!row) summary.supports_deleted += 1;
    else if (!sameMember(local, row)) summary.supports_updated += 1;
  }
  summary.supports_created = [...rows.keys()].filter((key) => !existingKeys.has(key)).length;
  return summary;
}

export const hasSupportChanges = (summary: SupportSyncSummary) =>
  summary.supports_created + summary.supports_updated + summary.supports_deleted > 0;
