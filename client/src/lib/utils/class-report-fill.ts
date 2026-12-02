import { MidTextField, ReportFillSkip, ReportPillar, ReportTextField, REPORT_TEXT_FIELD_LABEL, ClassReportStatus } from "#lib/constants/class-report.ts";
import { ReportFillText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { fillTokens, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
import { classTextValues, midTextValues, resolveText, textMaxOf } from "#lib/utils/class-report-texts.ts";
import { suggestedLevel } from "#lib/utils/class-report.ts";
import type { ClassReportLevelText, StudentReport } from "#lib/validation/class-report.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

export type FillEntry = { student_id: string; subject_id?: string; field: string; text: string };
// A part of a student: the subject it is in, and which part it is, shown as a line and a quiet line under it.
export type FillPart = { label: string; hint: string };
export type FillRow = { studentId: string; name: string; parts: FillPart[] };
// A part that is left out: the student, and the part as a subject and its name.
export type FillLeft = { label: string; hint: string };
export type FillPlan = { entries: FillEntry[]; rows: FillRow[]; left: Map<ReportFillSkip, FillLeft[]> };

const HOMEROOM_FIELDS = [ReportTextField.AREAS_OF_GROWTH, ReportTextField.GOALS_NEXT_MONTH, ReportTextField.CLASSROOM_SUPPORT, ReportTextField.PARENTAL_SUPPORT, ReportTextField.CLOSING] as const;

// The button is for who writes the reports, while the report can still be written.
export const mayFill = (permissions: readonly string[], status: ClassReportStatus | null | undefined): boolean =>
  permissions.includes(Permission.REPORT_WRITE) && (status === ClassReportStatus.DRAFT || status === ClassReportStatus.REVISION_REQUESTED);

class Planner {
  readonly entries: FillEntry[] = [];
  readonly rows: FillRow[] = [];
  readonly left = new Map<ReportFillSkip, FillLeft[]>();

  skip(reason: ReportFillSkip, who: string, part: FillPart) {
    this.left.set(reason, [...(this.left.get(reason) ?? []), { label: who, hint: `${part.label}, ${part.hint}` }]);
  }

  // One part of one student: filled only when empty, from the text kept for it, with the words of the student put in.
  part(parts: FillPart[], who: string, base: Omit<FillEntry, "text">, written: string, label: FillPart, text: ClassReportLevelText | undefined, values: NarrativeValues, noText = ReportFillSkip.NO_TEXT) {
    if (written.trim() !== "") return this.skip(ReportFillSkip.ALREADY_WRITTEN, who, label);
    if (!text) return this.skip(noText, who, label);
    const filled = fillTokens(text.text, values);
    if (filled.length > textMaxOf(base.field as ReportTextField)) return this.skip(ReportFillSkip.TOO_LONG, who, label);
    this.entries.push({ ...base, text: filled });
    parts.push(label);
  }

  row(studentId: string, name: string, parts: FillPart[]) {
    if (parts.length > 0) this.rows.push({ studentId, name, parts });
  }

  plan(): FillPlan {
    return { entries: this.entries, rows: this.rows, left: this.left };
  }
}

// The monthly report: the highlight of each subject the person writes, at the level of the marks of the student, and the parts of the homeroom teacher.
export function planMonthly(items: readonly ClassReportLevelText[], students: readonly StudentReport[]): FillPlan {
  const planner = new Planner();
  for (const student of students) {
    const values = classTextValues(student);
    const parts: FillPart[] = [];
    for (const entry of student.subjects) {
      if (!entry.can_write) continue;
      const level = suggestedLevel(entry.levels);
      const text = level === null ? undefined : resolveText(items, ReportTextField.HIGHLIGHT, level, entry.subject.id, student.grade_id);
      planner.part(parts, student.student.full_name, { student_id: student.student.id, subject_id: entry.subject.id, field: ReportTextField.HIGHLIGHT }, entry.highlight, { label: entry.subject.name, hint: REPORT_TEXT_FIELD_LABEL[ReportTextField.HIGHLIGHT] }, text, values, level === null ? ReportFillSkip.NO_LEVEL : ReportFillSkip.NO_TEXT);
    }
    if (student.can_write) {
      for (const field of HOMEROOM_FIELDS) {
        planner.part(parts, student.student.full_name, { student_id: student.student.id, field }, student[field], { label: ReportFillText.HOMEROOM_PART, hint: REPORT_TEXT_FIELD_LABEL[field] }, resolveText(items, field, 0, null, student.grade_id), values);
      }
    }
    planner.row(student.student.id, student.student.full_name, parts);
  }
  return planner.plan();
}

// The Mid Semester and Semester reports: the texts of each activity the person writes, but not Passion, which is the mentor's.
export function planPeriod(items: readonly ClassReportLevelText[], students: readonly MidStudentReport[]): FillPlan {
  const planner = new Planner();
  for (const student of students) {
    const values = midTextValues(student);
    const parts: FillPart[] = [];
    for (const group of student.pillars) {
      if (group.pillar === ReportPillar.PASSION) continue;
      for (const activity of group.activities) {
        if (!activity.can_write) continue;
        for (const field of Object.values(MidTextField)) {
          planner.part(parts, student.student.full_name, { student_id: student.student.id, subject_id: activity.subject.id, field }, activity[field], { label: activity.subject.name, hint: REPORT_TEXT_FIELD_LABEL[field as unknown as ReportTextField] }, resolveText(items, field as unknown as ReportTextField, 0, activity.subject.id, student.grade_id), values);
        }
      }
    }
    planner.row(student.student.id, student.student.full_name, parts);
  }
  return planner.plan();
}

export const SKIP_LABEL: Record<ReportFillSkip, string> = {
  [ReportFillSkip.ALREADY_WRITTEN]: ReportFillText.SKIP_ALREADY_WRITTEN,
  [ReportFillSkip.NO_LEVEL]: ReportFillText.SKIP_NO_LEVEL,
  [ReportFillSkip.NO_TEXT]: ReportFillText.SKIP_NO_TEXT,
  [ReportFillSkip.TOO_LONG]: ReportFillText.SKIP_TOO_LONG,
  [ReportFillSkip.NOT_WRITER]: ReportFillText.SKIP_NOT_WRITER,
  [ReportFillSkip.UNKNOWN_STUDENT]: ReportFillText.SKIP_OTHER,
  [ReportFillSkip.UNKNOWN_SUBJECT]: ReportFillText.SKIP_OTHER,
};

// The entries in the requests that go to the server, none over the most of one.
export const batches = <T>(items: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
