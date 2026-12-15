import { ClassReportStatus, MID_REQUIRED_TEXTS, MidProgress, MidReportText, MidTextField, STATUS_LABEL } from "#lib/constants/class-report.ts";
import { IepEvidenceText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { MonthPanelRow } from "#lib/utils/iep-month-panel.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import { PERIOD_KIND_CONFIG, PeriodKind, type ReportPillar, type ReportProgress } from "#lib/constants/class-report.ts";
import { progressCounts, statusLevel } from "#lib/utils/class-report.ts";
import type { AcademicYear, Semester } from "#lib/validation/academic.ts";
import type { MidOverview, MidStudentActivity } from "#lib/validation/mid-report.ts";

// The semesters of the academic year of the class that have a mid semester date: only they have a Mid Semester report.
export const midSemesters = (years: readonly AcademicYear[], academicYearId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Semester[] =>
  (years.find((year) => year.id === academicYearId)?.semesters ?? []).filter((semester) => kind === PeriodKind.SEMESTER || semester.half_end_date !== null).sort((a, b) => a.position - b.position);

// The semester asked for in the address when it is one of them, else the one that is going on, else the first.
export function readSemester(asked: string | null, semesters: readonly Semester[], today: string): string {
  if (asked && semesters.some((semester) => semester.id === asked)) return asked;
  return (semesters.find((semester) => semester.start_date <= today && today <= semester.end_date) ?? semesters[0])?.id ?? "";
}

// The card of semesters beside the report, as the card of months is beside the monthly one: the one looked at says where its report stands.
// How far a semester stood when it was last looked at: the rail keeps it for the semesters that are not the one in view.
export type SemesterStand = { status: ClassReportStatus; stage: StageLevel };
const stands = new Map<string, SemesterStand>();
const standKey = (classId: string, kind: PeriodKind, semesterId: string) => `${classId}:${kind}:${semesterId}`;
export const rememberStand = (classId: string, kind: PeriodKind, semesterId: string, status: ClassReportStatus, studentsDone: StageLevel) =>
  void stands.set(standKey(classId, kind, semesterId), { status, stage: status === ClassReportStatus.DRAFT ? studentsDone : statusLevel(status) });
export const recallStand = (classId: string, kind: PeriodKind, semesterId: string): SemesterStand | undefined => stands.get(standKey(classId, kind, semesterId));

export function midRailRows(semesters: readonly Semester[], selected: string, status: ClassReportStatus | null, studentsDone: StageLevel = StageLevel.NONE, kind: PeriodKind = PeriodKind.MID_SEMESTER, recall: (semesterId: string) => SemesterStand | undefined = () => undefined): MonthPanelRow[] {
  return semesters.map((semester) => {
    const here = semester.id === selected && status !== null;
    const kept = here ? undefined : recall(semester.id);
    const shown = here ? status : (kept?.status ?? null);
    const word = shown ? STATUS_LABEL[shown] : PERIOD_KIND_CONFIG[kind].title;
    const stage = here ? (status === ClassReportStatus.DRAFT ? studentsDone : statusLevel(status)) : (kept?.stage ?? StageLevel.NONE);
    return { month: semester.id, label: semester.name, item: null, word, stages: [stage], title: `${semester.name}: ${word}`, hasPlan: true };
  });
}

// The activities of the semester as one list, each with the pillar it is under, for the groups a teacher sees: theirs, the homeroom ones, then the pillars.
export const midActivityItems = <T>(pillars: readonly { pillar: ReportPillar | null; activities: readonly T[] }[]): (T & { pillar: ReportPillar | null })[] => pillars.flatMap((group) => group.activities.map((activity) => ({ ...activity, pillar: group.pillar })));

export const midSectionId = (subjectId: string) => `mid-activity-${subjectId}`;
export const midEventSectionId = (eventId: string) => `mid-event-${eventId}`;

// How far the class is on one activity: the students done, in progress and not started, and the first one still to write (or the first of all).
export const midActivityProgress = (overview: MidOverview, subjectId: string) => progressCounts(overview.students.map((row) => ({ id: row.id, name: row.full_name, state: (row.activities[subjectId] ?? MidProgress.EMPTY) as unknown as ReportProgress })));

export { writtenSentence as midWrittenSentence, writerInitials } from "#lib/utils/class-report.ts";

// An activity of a student has something to write while the learning focus or one of the four texts is empty.
export const midActivityNeeds = (entry: Pick<MidStudentActivity, "learning_focus" | MidTextField>): boolean => entry.learning_focus.trim() === "" || MID_REQUIRED_TEXTS.some((field) => entry[field].trim() === "");

// What is still to write for each student who is not done: the activities whose learning focus or four texts are not all there.
export function midNotReadyRows(overview: MidOverview): { id: string; name: string; missing: string[] }[] {
  return overview.students
    .map((row) => ({ id: row.id, name: row.full_name, missing: overview.activities.filter((activity) => (row.activities[activity.id] ?? MidProgress.EMPTY) !== MidProgress.DONE).map((activity) => activity.name) }))
    .filter((row) => row.missing.length > 0);
}

// How far every student is, over every activity, for the ring and the rail.
export function midStudentsDone(overview: MidOverview): StageLevel {
  if (overview.students.length === 0 || overview.activities.length === 0) return StageLevel.NONE;
  const states = overview.students.flatMap((row) => overview.activities.map((activity) => row.activities[activity.id] ?? MidProgress.EMPTY));
  return states.every((state) => state === MidProgress.DONE) ? StageLevel.FULL : states.every((state) => state === MidProgress.EMPTY) ? StageLevel.NONE : StageLevel.HALF;
}

export const MID_GALLERY_MAX = LIMITS.MID_GALLERY_PHOTOS_MAX;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const midSlotsLabel = (count: number): string => `${count} of ${MID_GALLERY_MAX} photos`;

// Why a file cannot be added to a gallery, or null when it can. The same limits as the server, which has the last word.
export function midPhotoIssue(file: Pick<File, "size" | "type">, alreadyAdded: number): string | null {
  if (alreadyAdded >= MID_GALLERY_MAX) return MidReportText.PHOTO_FULL;
  if (file.size === 0) return IepEvidenceText.ATTACH_EMPTY_ERROR;
  if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) return IepEvidenceText.ATTACH_SIZE_ERROR;
  if (!PHOTO_TYPES.includes(file.type)) return IepEvidenceText.ATTACH_TYPE_ERROR;
  return null;
}
