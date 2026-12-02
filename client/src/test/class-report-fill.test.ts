import { describe, expect, it } from "vitest";
import { ClassReportStatus, ReportFillSkip, ReportPillar, ReportTextField } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { batches, mayFill, planMonthly, planPeriod } from "#lib/utils/class-report-fill.ts";
import type { ClassReportLevelText, StudentReport } from "#lib/validation/class-report.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

const text = (field: string, level: number, body: string, subjectId: string | null = null): ClassReportLevelText => ({ id: `${field}-${level}-${subjectId}`, kind: "MONTHLY", field, level, subject_id: subjectId, grade_id: null, text: body, version: 1 }) as unknown as ClassReportLevelText;
const words = { nick_name: "Ana", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] };
const base = { student: { id: "s1", full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, class_label: "Grade 1", grade_id: null, student_words: words };

const monthly = (over: Partial<{ levels: Record<string, number>; highlight: string; canWrite: boolean; subjectCanWrite: boolean; closing: string }> = {}): StudentReport =>
  ({
    ...base,
    month: "2026-09",
    can_write: over.canWrite ?? false,
    areas_of_growth: "",
    goals_next_month: "",
    classroom_support: "",
    parental_support: "",
    closing: over.closing ?? "",
    subjects: [{ subject: { id: "math", name: "Math", pillar: null }, can_write: over.subjectCanWrite ?? true, highlight: over.highlight ?? "", levels: over.levels ?? { o1: 3 }, objectives: [], scale: "BEGINNER", version: 0, homeroom_held: false }],
  }) as unknown as StudentReport;

describe("planning the texts to put into a class", () => {
  const items = [text(ReportTextField.HIGHLIGHT, 3, "{nick_name} reached the goal.", "math"), text(ReportTextField.CLOSING, 0, "Keep going, {nick_name}!")];

  it("fills the highlight at the level of the marks, with the words of the student, and shows it as a subject and a part", () => {
    const plan = planMonthly(items, [monthly()]);

    expect(plan.entries).toEqual([{ student_id: "s1", subject_id: "math", field: "highlight", text: "Ana reached the goal." }]);
    expect(plan.rows).toEqual([{ studentId: "s1", name: "Ana Lestari", parts: [{ label: "Math", hint: "Highlight" }] }]);
  });

  it("fills the parts of the homeroom teacher only for who may write them", () => {
    expect(planMonthly(items, [monthly()]).entries.map((entry) => entry.field)).toEqual(["highlight"]);
    expect(planMonthly(items, [monthly({ canWrite: true })]).entries.map((entry) => entry.field)).toEqual(["highlight", "closing"]);
  });

  it("leaves out what is written, what the person does not write, no level, no text, and a text too long", () => {
    expect(planMonthly(items, [monthly({ highlight: "Written." })]).left.get(ReportFillSkip.ALREADY_WRITTEN)).toEqual([{ label: "Ana Lestari", hint: expect.any(String) }]);
    expect(planMonthly(items, [monthly({ subjectCanWrite: false })]).entries).toEqual([]);
    expect(planMonthly(items, [monthly({ levels: {} })]).left.get(ReportFillSkip.NO_LEVEL)).toEqual([{ label: "Ana Lestari", hint: "Math, Highlight" }]);
    expect(planMonthly(items, [monthly({ levels: { o1: 1 } })]).left.get(ReportFillSkip.NO_TEXT)).toEqual([{ label: "Ana Lestari", hint: expect.any(String) }]);
    expect(planMonthly([text(ReportTextField.CLOSING, 0, "x".repeat(201))], [monthly({ canWrite: true, subjectCanWrite: false })]).left.get(ReportFillSkip.TOO_LONG)).toEqual([{ label: "Ana Lestari", hint: expect.any(String) }]);
  });

  it("fills the activities of a Mid Semester report except Passion", () => {
    const activity = (id: string, name: string) => ({ subject: { id, name }, can_write: true, accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", learning_focus: "", version: 0, photos: [], homeroom_held: false });
    const student = { ...base, semester: { id: "se", name: "Semester 1", position: 1 }, pillars: [{ pillar: ReportPillar.INTELLECT, activities: [activity("math", "Math")] }, { pillar: ReportPillar.PASSION, activities: [activity("dance", "Dance")] }] } as unknown as MidStudentReport;

    const plan = planPeriod([text(ReportTextField.ACCOMPLISHMENTS, 0, "Did well, {nick_name}.", "math")], [student]);

    expect(plan.entries).toEqual([{ student_id: "s1", subject_id: "math", field: "accomplishments", text: "Did well, Ana." }]);
    expect(plan.left.get(ReportFillSkip.NO_TEXT)).toHaveLength(4);
  });
});

describe("who may fill and how the parts are sent", () => {
  it("offers filling to who writes the reports, while a report can be written", () => {
    expect(mayFill([Permission.REPORT_WRITE], ClassReportStatus.DRAFT)).toBe(true);
    expect(mayFill([Permission.REPORT_WRITE], ClassReportStatus.REVISION_REQUESTED)).toBe(true);
    expect(mayFill([Permission.REPORT_WRITE], ClassReportStatus.APPROVED)).toBe(false);
    expect(mayFill([Permission.REPORT_READ], ClassReportStatus.DRAFT)).toBe(false);
    expect(mayFill([Permission.REPORT_WRITE], null)).toBe(false);
  });

  it("splits the parts into requests of the most one holds", () => {
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batches([], 2)).toEqual([]);
  });
});
