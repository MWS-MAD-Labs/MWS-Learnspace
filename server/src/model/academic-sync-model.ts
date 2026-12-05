import type { SyncStatus } from "../constants/sync";

export type AcademicSyncSummary = {
  years_created: number;
  years_updated: number;
  years_deactivated: number;
  semesters_created: number;
  semesters_updated: number;
  semesters_deleted: number;
};

export type ClassSyncSummary = {
  units_created: number;
  units_updated: number;
  grades_created: number;
  grades_updated: number;
  classes_created: number;
  classes_updated: number;
  classes_deactivated: number;
  subjects_created: number;
  subjects_updated: number;
  assignments_created: number;
  assignments_updated: number;
  assignments_deleted: number;
};

export type StudentSyncSummary = {
  students_created: number;
  students_updated: number;
  students_deactivated: number;
  // Information only: students whose class is not in Learnspace yet.
  students_without_class: number;
};

export type GuardianSyncSummary = {
  guardians_created: number;
  guardians_updated: number;
  guardians_deactivated: number;
  // Information only: guardians of students Learnspace does not hold, and rows whose email is not usable.
  guardians_without_student: number;
  guardians_invalid_email: number;
};

export type SupportSyncSummary = {
  supports_created: number;
  supports_updated: number;
  supports_deleted: number;
  // Information only: assignments for students Learnspace does not hold.
  supports_without_student: number;
};

export type PcSyncSummary = {
  rooms_created: number;
  rooms_updated: number;
  rooms_deactivated: number;
  mentors_created: number;
  mentors_updated: number;
  mentors_deleted: number;
  placements_created: number;
  placements_updated: number;
  placements_deleted: number;
  // Information only: placements for students Learnspace does not hold.
  placements_without_student: number;
};

export type IepCatalogSyncSummary = { created: number; linked: number; updated: number; deactivated: number; conflicts: number };

export type SyncResult<Summary> =
  | { status: SyncStatus.COMPLETED; dry_run: boolean; summary: Summary }
  | { status: SyncStatus.SKIPPED };

export type AcademicSyncResult = SyncResult<AcademicSyncSummary>;
export type ClassSyncResult = SyncResult<ClassSyncSummary>;
export type StudentSyncResult = SyncResult<StudentSyncSummary>;
export type SupportSyncResult = SyncResult<SupportSyncSummary>;
export type PcSyncResult = SyncResult<PcSyncSummary>;
export type GuardianSyncResult = SyncResult<GuardianSyncSummary>;
export type IepCatalogSyncResult = SyncResult<IepCatalogSyncSummary>;

export const hasChanges = (summary: Record<string, number>) => Object.values(summary).some((count) => count > 0);
