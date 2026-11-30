import type { Guardian, GuardianRelationship } from "../generated/prisma/client";
import type { GuardianSyncSummary } from "../model/academic-sync-model";
import { guardianEmail, type CentralGuardian } from "../validation/central-guardian-validation";

// What a synced guardian row should hold, with Central's student resolved to Learnspace's.
export type GuardianRow = {
  central_id: string;
  student_id: string;
  full_name: string;
  email: string;
  relationship: GuardianRelationship;
  is_primary: boolean;
  phone: string | null;
};

// Null when the address is not usable.
export function toGuardianRow(guardian: CentralGuardian, studentId: string): GuardianRow | null {
  const email = guardianEmail(guardian.email);
  if (email === null) return null;
  return { central_id: guardian.id, student_id: studentId, full_name: guardian.full_name, email, relationship: guardian.type, is_primary: guardian.is_primary, phone: guardian.phone };
}

export const sameGuardian = (local: Guardian, row: GuardianRow) =>
  local.is_active &&
  local.student_id === row.student_id &&
  local.full_name === row.full_name &&
  local.email === row.email &&
  local.relationship === row.relationship &&
  local.is_primary === row.is_primary &&
  local.phone === row.phone;

// Counts what a guardian sync would change, without touching the database.
export function planGuardianSync(existing: Guardian[], rows: Map<string, GuardianRow>, withoutStudent: number, invalidEmail: number): GuardianSyncSummary {
  const summary: GuardianSyncSummary = {
    guardians_created: 0,
    guardians_updated: 0,
    guardians_deactivated: 0,
    guardians_without_student: withoutStudent,
    guardians_invalid_email: invalidEmail,
  };
  const local = new Map(existing.map((guardian) => [guardian.central_id, guardian]));
  for (const [centralId, row] of rows) {
    const found = local.get(centralId);
    if (!found) summary.guardians_created += 1;
    else if (!sameGuardian(found, row)) summary.guardians_updated += 1;
  }
  for (const guardian of existing) if (guardian.is_active && !rows.has(guardian.central_id)) summary.guardians_deactivated += 1;
  return summary;
}

export const hasGuardianChanges = (summary: GuardianSyncSummary) => summary.guardians_created + summary.guardians_updated + summary.guardians_deactivated > 0;
