import { doneProblems, summaryLevelProblems } from "./class-narrative-done";
import { ReportFinalCheckService } from "./report-final-check-service";
import { SubjectScaleService } from "./subject-scale-service";
import { ReportScaleService } from "./report-scale-service";
import { progressOf, sectionsOf, seesAll, seesSummary, visibleSections, type NarrativeViewer } from "./class-narrative-visibility";
import type { ReportObjective } from "../model/class-report-model";
import { ClassReportCommand, ClassReportErrorMessage, ClassReportStatus, EDITABLE_STATUSES, ReportSubjectSource, type PeriodKind } from "../constants/class-report";
import { ClassNarrativeErrorMessage, HomeroomSummarySection, NarrativeDoneProblem, NarrativePart, NarrativeRequiredSection, NarrativeRevisionStatus, SUMMARY_SECTION } from "../constants/class-narrative";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeDecision, ClassNarrativeLearningObjectiveSource, ClassNarrativeLearningObjectiveStatus, ClassNarrativeStatus, ClassReportDecision, ClassReportKind, Prisma, ReportScale, UserNotificationKind, type ReportScale as ReportScaleType, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse, NarrativeEventResponse, NarrativeGroupResponse, NarrativeReviewResponse, NarrativeReviewTarget, NarrativeRevisionItem, NarrativeRevisionQuestion, NarrativeSummaryResponse, ReviewPhaseResponse, NarrativeReligionResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { formatIsoDate, todayIn } from "../utils/date";
import { fillTokens, leftTokens, monthLabel, tokenValues, type TokenValues } from "../utils/narrative-tokens";
import { serializable } from "../utils/iep-transaction";
import type { AddLearningObjectiveRequest, DecideNarrativeRequest, NotApplicableLearningObjectiveRequest, ReturnNarrativeRequest, SaveNarrativeSubjectRequest, SaveNarrativeSummaryRequest } from "../validation/class-narrative-validation";
import { ClassSubjectService } from "./class-subject-service";
import { ClassReportService } from "./class-report-service";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { ClassReportPhotoService } from "./class-report-photo-service";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";
import { StudentReportService } from "./student-report-service";
import { UserNotificationService } from "./user-notification-service";

export type Tx = Parameters<Parameters<typeof serializable>[0]>[0];
const TARGETED_REVISION_PREFIX = "__TARGETED_REVISION__";
type EncodedRevisionItem = Omit<NarrativeRevisionItem, "comment"> & { comment?: string };
const encodeRevisionComment = (comment: string, targets: NarrativeReviewTarget[] | undefined, items?: EncodedRevisionItem[]) => targets && targets.length > 0 ? `${TARGETED_REVISION_PREFIX}${JSON.stringify(items ? { comment: "", items } : { comment, targets })}` : comment;
// Before questions were kept apart, an unclear point had the writer's question added as the last line of the editor's words: read it back apart.
const legacyQuestion = <T extends { comment: string; status: NarrativeRevisionStatus; question?: NarrativeRevisionQuestion }>(item: T): T => {
  if (item.status !== NarrativeRevisionStatus.UNCLEAR || item.question || !item.comment.includes("\n")) return item;
  const at = item.comment.lastIndexOf("\n");
  return { ...item, comment: item.comment.slice(0, at), question: { text: item.comment.slice(at + 1), by: "", at: "" } };
};
const decodeRevisionComment = (comment: string): { comment: string; targets?: NarrativeReviewTarget[]; items?: EncodedRevisionItem[] } => {
  if (!comment.startsWith(TARGETED_REVISION_PREFIX)) return { comment };
  try {
    const parsed = JSON.parse(comment.slice(TARGETED_REVISION_PREFIX.length)) as { comment?: unknown; targets?: NarrativeReviewTarget[]; target?: NarrativeReviewTarget; items?: EncodedRevisionItem[] };
    const shared = parsed.comment;
    if (typeof shared !== "string") return { comment };
    const items = parsed.items?.map((item) => legacyQuestion({ ...item, comment: item.comment ?? shared, status: item.status ?? NarrativeRevisionStatus.OPEN }));
    const targets = parsed.targets ?? (parsed.target ? [parsed.target] : undefined) ?? items?.map((item) => item.target) ?? [];
    const text = shared || items?.map((item) => item.comment).join("\n") || "";
    return targets.length > 0 ? { comment: text, targets, items } : { comment: text };
  } catch {
    return { comment };
  }
};
export const revisionItems = (comment: string) => {
  const decoded = decodeRevisionComment(comment);
  return decoded.items ?? decoded.targets?.map((target) => ({ target, status: NarrativeRevisionStatus.OPEN })) ?? [];
};
const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
export const WRITABLE: ClassNarrativeStatus[] = [ClassNarrativeStatus.DRAFT, ClassNarrativeStatus.REVISION_REQUESTED];
export const HOMEROOM_PARTS = [NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING] as const;
// The parts of the homeroom summary of a monthly narrative.
export const SUMMARY_PARTS = [NarrativePart.HIGHLIGHTS, ...HOMEROOM_PARTS] as const;
const PERIOD_PARTS = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING] as const;
const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);

type Texts = Partial<Record<NarrativePart, string>>;
type ReligionSectionData = { focus: string; objectives: ReportObjective[]; objective_levels: Record<string, Record<string, number>>; version: number; done: boolean };
type GradeSubjectScope = { focus: string; objectives: ReportObjective[]; objective_levels: Record<string, Record<string, number>>; version: number; done: boolean; learning_objective_status: ClassNarrativeLearningObjectiveStatus; learning_objective_reason: string | null };
export const summaryFields = { summary_version: true, summary_done_at: true, summary_focus_done_at: true, summary_levels_done_at: true, focus_general: true, grade_scopes: true } as const;
type SummaryRecord = Prisma.ClassNarrativeGetPayload<{ select: typeof summaryFields }>;
const jsonObject = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

// The religions of the students a religion subject covers, each with its students.
const religionScopes = (section: { is_religion_subject: boolean; religion_coverage_mode: "ALL" | "SELECTED"; religion_codes: string[] }, students: { id: string; religion_code: string | null; religion_other_name: string | null }[]): { code: string; name: string; student_ids: string[] }[] => {
  if (!section.is_religion_subject) return [];
  const codes = section.religion_coverage_mode === "ALL" ? [...new Set(students.flatMap((student) => (student.religion_code ? [student.religion_code] : [])))] : section.religion_codes;
  return codes
    .map((code) => {
      const those = students.filter((student) => student.religion_code === code);
      return { code, name: religionName(code, those[0]?.religion_other_name), student_ids: those.map((student) => student.id) };
    })
    .filter((scope) => scope.student_ids.length > 0);
};

const emptyLegacySubject = (row: { writer_person_id: string | null; learning_objective_source: ClassNarrativeLearningObjectiveSource | null; learning_objective_status: ClassNarrativeLearningObjectiveStatus; focus: string; objectives: unknown; objective_levels: unknown; grade_scopes: unknown; religion_sections: unknown; done_at: Date | null }) => {
  if (row.writer_person_id !== null || row.learning_objective_source === ClassNarrativeLearningObjectiveSource.CUSTOM || row.done_at !== null || row.learning_objective_status === ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE) return false;
  if (row.focus.trim() !== "" || (Array.isArray(row.objectives) && row.objectives.length > 0)) return false;
  if (Object.values(jsonObject(row.objective_levels)).some((value) => Object.keys(jsonObject(value)).length > 0)) return false;
  if (Object.values(jsonObject(row.grade_scopes)).some((value) => {
    const scope = jsonObject(value);
    return scope.done === true || (typeof scope.focus === "string" && scope.focus.trim() !== "") || (Array.isArray(scope.objectives) && scope.objectives.length > 0);
  })) return false;
  return Object.keys(jsonObject(row.religion_sections)).length === 0;
};
const gradeSubjectScope = (value: unknown, fallback: GradeSubjectScope): GradeSubjectScope => {
  const row = jsonObject(value);
  return {
    focus: typeof row.focus === "string" ? row.focus : fallback.focus,
    objectives: Array.isArray(row.objectives) ? row.objectives as ReportObjective[] : fallback.objectives,
    objective_levels: row.objective_levels && typeof row.objective_levels === "object" ? row.objective_levels as Record<string, Record<string, number>> : fallback.objective_levels,
    version: typeof row.version === "number" ? row.version : fallback.version,
    done: row.done === true,
    learning_objective_status: row.learning_objective_status === ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE ? ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE : row.learning_objective_status === ClassNarrativeLearningObjectiveStatus.COMPLETED ? ClassNarrativeLearningObjectiveStatus.COMPLETED : fallback.learning_objective_status,
    learning_objective_reason: typeof row.learning_objective_reason === "string" ? row.learning_objective_reason : fallback.learning_objective_reason,
  };
};
function summaryScope(narrative: SummaryRecord | null, gradeId?: string | null) {
  const grade = gradeId ? jsonObject(jsonObject(narrative?.grade_scopes)[gradeId]) : {};
  const legacyDone = narrative?.summary_done_at != null;
  const gradeDone = typeof grade.done === "boolean" ? grade.done : undefined;
  const focus = typeof grade.focus_general === "string" ? grade.focus_general : (narrative?.focus_general ?? "");
  return {
    focus_general: focus,
    version: typeof grade.version === "number" ? grade.version : (narrative?.summary_version ?? 0),
    focus_done: focus.trim() !== "" && (typeof grade.focus_done === "boolean" ? grade.focus_done : (gradeDone ?? (legacyDone || narrative?.summary_focus_done_at != null))),
    levels_done: typeof grade.levels_done === "boolean" ? grade.levels_done : (gradeDone ?? (legacyDone || narrative?.summary_levels_done_at != null)),
  };
}

export function summaryProgressOf(narrative: SummaryRecord | null, gradeIds: readonly string[]) {
  const scopes = gradeIds.length ? gradeIds.map((id) => summaryScope(narrative, id)) : [summaryScope(narrative)];
  return { focus_done: scopes.every((scope) => scope.focus_done), levels_done: scopes.every((scope) => scope.levels_done) };
}

function summaryCompletion(narrative: SummaryRecord, gradeId: string | undefined, focusDone?: boolean, levelsDone?: boolean) {
  if (gradeId) {
    const scopes = jsonObject(narrative.grade_scopes);
    const grade = jsonObject(scopes[gradeId]);
    return { grade_scopes: { ...scopes, [gradeId]: { ...grade, ...(focusDone !== undefined ? { focus_done: focusDone } : {}), ...(levelsDone !== undefined ? { levels_done: levelsDone } : {}) } } as Prisma.InputJsonValue };
  }
  const now = new Date();
  const base = summaryScope(narrative);
  focusDone ??= base.focus_done;
  levelsDone ??= base.levels_done;
  return { summary_focus_done_at: focusDone ? (narrative.summary_focus_done_at ?? now) : null, summary_levels_done_at: levelsDone ? (narrative.summary_levels_done_at ?? now) : null, summary_done_at: focusDone && levelsDone ? (narrative.summary_done_at ?? now) : null };
}

function resetSummaryGrades(scopes: unknown, focus: boolean, levels: boolean) {
  return Object.fromEntries(Object.entries(jsonObject(scopes)).map(([id, value]) => {
    const grade = jsonObject(value);
    return [id, { ...grade, ...(focus && (grade.focus_done !== undefined || grade.done !== undefined) ? { focus_done: false } : {}), ...(levels && (grade.levels_done !== undefined || grade.done !== undefined) ? { levels_done: false } : {}) }];
  })) as Prisma.InputJsonValue;
}
const religionName = (code: string, otherName?: string | null) => (code === "OTHER" || code.startsWith("CUSTOM_")) && otherName
  ? otherName
  : ({
      ISLAM: "Islam",
      PROTESTANT: "Protestant",
      PROTESTANTISM: "Protestant",
      CATHOLIC: "Catholic",
      CATHOLICISM: "Catholic",
      HINDU: "Hindu",
      HINDUISM: "Hindu",
      BUDDHIST: "Buddhist",
      BUDDHISM: "Buddhist",
      CONFUCIANISM: "Confucian",
    }[code] ?? code);
const religionSection = (value: unknown): ReligionSectionData => {
  if (!value || typeof value !== "object") return { focus: "", objectives: [], objective_levels: {}, version: 0, done: false };
  const row = value as Partial<ReligionSectionData>;
  return { focus: typeof row.focus === "string" ? row.focus : "", objectives: Array.isArray(row.objectives) ? row.objectives as ReportObjective[] : [], objective_levels: row.objective_levels && typeof row.objective_levels === "object" ? row.objective_levels as Record<string, Record<string, number>> : {}, version: typeof row.version === "number" ? row.version : 0, done: row.done === true };
};

// Which narrative: of a month for the monthly report, of a semester for the Mid Semester and the Semester report.
export type NarrativeTarget = { kind: ClassReportKind; classId: string; key: string; gradeId?: string };
export const isPeriod = (kind: ClassReportKind) => kind !== ClassReportKind.MONTHLY;

// The report behind a narrative, as far as the narrative needs it: its status, who writes each subject, the homeroom teachers, the subjects, and when the report goes out.
export type NarrativeContext = {
  kind: ClassReportKind;
  classId: string;
  reportId: string;
  status: ClassReportStatus;
  writers: Map<string, string[]>;
  // The same writers with their names, for the card of the subject.
  names: Map<string, { person_id: string; name: string }[]>;
  homeroom: string[];
  homeroomNames: { person_id: string; name: string }[];
  sections: { subject_id: string; subject_name: string; grades: { id: string; name: string }[]; homeroom_held: boolean; is_religion_subject: boolean; religion_coverage_mode: "ALL" | "SELECTED"; religion_codes: string[]; scale: ReportScaleType | null; level_names: string[] | null; learning_objective_source?: ClassNarrativeLearningObjectiveSource; writer_person_id?: string | null }[];
  monthKey: Date;
  semesterId: string | null;
  period: string;
  // The names of the levels of the unit for this kind of report, lowest first.
  scale: string[];
  schedule: (today: string) => object;
  grades: { id: string; name: string; student_ids: string[] }[];
};

// The parts a subject writes: for the Mid Semester and the Semester report every activity has the five texts, with no goals for next month. A monthly subject
// writes no words (the levels of its objectives instead); the highlights and the parts of the homeroom teacher come from the homeroom summary.
export const partsFor = (kind: ClassReportKind): readonly NarrativePart[] => (isPeriod(kind) ? PERIOD_PARTS : []);

// The narrative of a class for a month or a semester, written before the reports: each subject writes what it taught and the words for each group of students,
// an editor (the coordinator) checks it, and when it is approved the words are put into the report of every student and the report is scheduled for the guardians.
// The parts written for one student on their own (with a reason) are kept when it is approved again.
export class ClassNarrativeService {
  static async get(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    const selectedGradeId = target.gradeId ?? null;
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, review_phase: true, photos_done_at: true, ...summaryFields } });
    const { chain, full, teachers } = await ReviewChainService.forNarrative(target.classId, target.kind, context.monthKey);
    const teaches = teachers.has(principal.user.id);
    const holding = narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW ? ReviewChainService.current(chain, narrative.review_phase) : null;
    const approvals = narrative && holding !== null ? await prismaClient.classNarrativeApproval.findMany({ where: { narrative_id: narrative.id, phase: holding }, select: { user_id: true } }) : [];
    const approved = new Set(approvals.map((row) => row.user_id));
    // A writer may pull the narrative back only until a reviewer acted on it: approvals are cleared each time it is sent again, so any is of this round.
    const reviewStarted = holding !== null && (await prismaClient.classNarrativeApproval.count({ where: { narrative_id: narrative!.id } })) > 0;
    const pullable = narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW && !reviewStarted;
    const report = await prismaClient.classReport.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, delivery_state: true, send_on: true, delivery_note: true } });
    // The photos are checked from the review on: what is still short before the narrative can be approved, and after it before the report goes.
    const checking = report !== null;
    const photos = checking && !isPeriod(context.kind) ? await ClassNarrativeService.photosOf(report.id, target.classId) : null;
    const checks = checking ? await ReportFinalCheckService.of(report.id) : null;
    const stored = narrative ? (await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, focus: true, objectives: true, objective_levels: true, religion_sections: true, grade_scopes: true, version: true, done_at: true, learning_objective_source: true, learning_objective_status: true, learning_objective_reason: true, writer_person_id: true } })).filter((row) => !emptyLegacySubject(row)) : [];
    // A subject added after submission must be written before review can continue. Monthly narratives also require at least one Learning Objective owned by a Homeroom or Supporting Homeroom teacher. Return older submissions that bypassed either gate to Draft so teachers can complete them.
    const homeroomWriters = !isPeriod(context.kind)
      ? new Set((await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } }, select: { member_person_id: true } })).map((row) => row.member_person_id))
      : new Set<string>();
    const hasRequiredHomeroomObjective = stored.some((row) => row.learning_objective_source === ClassNarrativeLearningObjectiveSource.CUSTOM || (row.writer_person_id !== null && homeroomWriters.has(row.writer_person_id)));
    const gradeSummaryScopes = jsonObject(narrative?.grade_scopes);
    const staleSummaryScopeIds = Object.entries(gradeSummaryScopes).flatMap(([gradeId, value]) => {
      const scope = jsonObject(value);
      const focus = typeof scope.focus_general === "string" ? scope.focus_general : narrative?.focus_general ?? "";
      return (scope.focus_done ?? scope.done) === true && focus.trim() === "" ? [gradeId] : [];
    });
    const staleBaseFocus = narrative !== null && (narrative.summary_done_at !== null || narrative.summary_focus_done_at !== null) && (narrative.focus_general ?? "").trim() === "";
    const staleSummaryDone = staleBaseFocus || staleSummaryScopeIds.length > 0;
    const missingRequired = narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW && (
      context.sections.some((section) => (context.writers.get(section.subject_id) ?? []).length > 0 && !stored.some((row) => row.subject_id === section.subject_id))
      || (!isPeriod(context.kind) && !hasRequiredHomeroomObjective)
      || staleSummaryDone
    );
    if (narrative && missingRequired) {
      await serializable(async (tx) => {
        await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 }, ...summaryCompletion(narrative, undefined, false, false), grade_scopes: resetSummaryGrades(narrative.grade_scopes, true, true) } });
        await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      });
      return ClassNarrativeService.get(target, principal);
    }
    if (narrative && narrative.status !== ClassNarrativeStatus.APPROVED && staleSummaryDone) {
      const resetSummaryScopes = Object.fromEntries(Object.entries(gradeSummaryScopes).map(([gradeId, value]) => [gradeId, staleSummaryScopeIds.includes(gradeId) ? { ...jsonObject(value), focus_done: false } : value]));
      await prismaClient.classNarrative.update({ where: { id: narrative.id }, data: { ...(staleBaseFocus ? summaryCompletion(narrative, undefined, false, summaryScope(narrative).levels_done) : {}), grade_scopes: resetSummaryScopes as Prisma.InputJsonValue } });
      return ClassNarrativeService.get(target, principal);
    }
    const groups = narrative ? await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id }, orderBy: { level: "asc" }, select: { id: true, subject_id: true, religion_code: true, grade_id: true, level: true, is_rest: true, texts: true } }) : [];
    const members = narrative ? await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrative.id }, select: { group_id: true, student_id: true } }) : [];
    const status = narrative?.status ?? null;
    const writable = status === null || WRITABLE.includes(status);
    const latestRevision = narrative && status === ClassNarrativeStatus.REVISION_REQUESTED
      ? await prismaClient.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } })
      : null;
    const revision = latestRevision ? decodeRevisionComment(latestRevision.comment) : null;
    // A resolve request and the final teacher save can race, or an older build may
    // have stored the last resolved item without changing the narrative status.
    // Repair that state when the narrative is read so the teacher is not stranded
    // on the revision screen with every section already complete.
    if (narrative && status === ClassNarrativeStatus.REVISION_REQUESTED && revision?.items && revision.items.length > 0 && revision.items.every((item) => item.status !== NarrativeRevisionStatus.OPEN)) {
      const resubmitted = await serializable(async (tx) => ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false));
      if (resubmitted) return ClassNarrativeService.get(target, principal);
    }
    const revisionTargets = revision?.items ? revision.items.filter((item) => item.status === NarrativeRevisionStatus.OPEN).map((item) => item.target) : revision?.targets ?? [];
    const legacyRevision = status === ClassNarrativeStatus.REVISION_REQUESTED && latestRevision !== null && revisionTargets.length === 0;
    const subjectNeedsRevision = (subjectId: string) => status !== ClassNarrativeStatus.REVISION_REQUESTED || legacyRevision || revisionTargets.some((target) => (target.scope === "SUBJECT" || target.scope === "SUBJECT_PART") && target.subject_id === subjectId);
    const summaryNeedsRevision = status !== ClassNarrativeStatus.REVISION_REQUESTED || legacyRevision || revisionTargets.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY" || target.scope === "SUMMARY_PART");
    const revisionSummaryParts = status === ClassNarrativeStatus.REVISION_REQUESTED
      ? revisionTargets.some((target) => target.scope === "GENERAL")
        ? [...SUMMARY_PARTS]
        : [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.part).map((target) => target.part!))]
      : [];
    const revisionSummaryLevels = status === ClassNarrativeStatus.REVISION_REQUESTED
      ? revisionTargets.some((target) => target.scope === "GENERAL")
        ? groups.filter((group) => group.subject_id === null).map((group) => ({ level: group.level, parts: [...SUMMARY_PARTS] }))
        : [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.level !== undefined).map((target) => target.level!))].map((level) => ({ level, parts: [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.level === level && target.part).map((target) => target.part!))] }))
      : [];
    const permissions = principal.user.permissions;
    const homeroomOrSupporting = !isPeriod(context.kind) && (await prismaClient.teachingAssignment.count({ where: { class_id: target.classId, member_person_id: principal.claims.sub, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } } })) > 0;
    const classReligionStudents = await prismaClient.student.findMany({ where: { class_id: target.classId, is_active: true, religion_code: { not: null } }, select: { id: true, religion_code: true, religion_other_name: true }, orderBy: { full_name: "asc" } });
<<<<<<< HEAD
=======
    const religionScopes = (section: NarrativeContext["sections"][number]) => {
      if (!section.is_religion_subject) return [] as { code: string; name: string; student_ids: string[] }[];
      const codes = section.religion_coverage_mode === "ALL" ? [...new Set(classReligionStudents.flatMap((student) => student.religion_code ? [student.religion_code] : []))] : section.religion_codes;
      return codes.map((code) => ({ code, name: religionName(code, classReligionStudents.find((student) => student.religion_code === code)?.religion_other_name), student_ids: classReligionStudents.filter((student) => student.religion_code === code).map((student) => student.id) })).filter((scope) => scope.student_ids.length > 0);
    };
>>>>>>> upstream/staging
    const selectedSummaryScope = summaryScope(narrative, selectedGradeId);
    const selectedGroupGrade = selectedGradeId && groups.some((group) => group.subject_id === null && group.grade_id === selectedGradeId) ? selectedGradeId : null;
    const selectedGradeStudents = selectedGradeId ? new Set(context.grades.find((grade) => grade.id === selectedGradeId)?.student_ids) : null;
    const subjects = context.sections.filter((section) => !selectedGradeId || section.grades.some((grade) => grade.id === selectedGradeId)).map((section) => {
      const own = stored.find((row) => row.subject_id === section.subject_id);
      const baseSubjectScope: GradeSubjectScope = { focus: own?.focus ?? "", objectives: (own?.objectives ?? []) as unknown as ReportObjective[], objective_levels: (own?.objective_levels ?? {}) as Record<string, Record<string, number>>, version: own?.version ?? 0, done: own?.done_at != null, learning_objective_status: own?.learning_objective_status ?? (own?.done_at ? ClassNarrativeLearningObjectiveStatus.COMPLETED : ClassNarrativeLearningObjectiveStatus.PENDING), learning_objective_reason: own?.learning_objective_reason ?? null };
      const subjectGradeScopes = jsonObject(own?.grade_scopes);
      const selectedSubjectScope = selectedGradeId && subjectGradeScopes[selectedGradeId] !== undefined ? gradeSubjectScope(subjectGradeScopes[selectedGradeId], baseSubjectScope) : baseSubjectScope;
      const selectedSubjectGrade = selectedGradeId && subjectGradeScopes[selectedGradeId] !== undefined ? selectedGradeId : null;
      const religionSections = own?.religion_sections && typeof own.religion_sections === "object" ? own.religion_sections as Record<string, unknown> : {};
      const religions: NarrativeReligionResponse[] = religionScopes(section, classReligionStudents).map((scope) => {
        const saved = religionSection(religionSections[scope.code]);
        const eligible = new Set(scope.student_ids);
        return { ...scope, focus: saved.focus, objectives: saved.objectives, objective_levels: saved.objective_levels, version: saved.version, done: saved.done, groups: groups.filter((group) => group.subject_id === section.subject_id && group.religion_code === scope.code && group.grade_id === selectedSubjectGrade).map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id && eligible.has(member.student_id)).map((member) => member.student_id), texts: group.texts as Texts })) };
      });
      return {
        subject_id: section.subject_id,
        subject_name: section.subject_name,
        grades: section.grades,
        homeroom_held: section.homeroom_held,
        is_religion_subject: section.is_religion_subject,
        religion_coverage_mode: section.religion_coverage_mode,
        religion_codes: section.religion_codes,
        religions,
        scale: section.scale,
        level_names: section.level_names,
        focus: selectedSubjectScope.focus,
        objectives: selectedSubjectScope.objectives,
        objective_levels: selectedSubjectScope.objective_levels,
        version: selectedSubjectScope.version,
        done: section.is_religion_subject ? religions.length > 0 && religions.every((religion) => religion.done) : selectedSubjectScope.done,
        can_reopen: (section.is_religion_subject ? religions.some((religion) => religion.done) : selectedSubjectScope.done) && (pullable || (writable && subjectNeedsRevision(section.subject_id))) && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        has_writer: (context.writers.get(section.subject_id) ?? []).length > 0,
        writers: context.names.get(section.subject_id) ?? [],
        can_write: writable && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        groups: groups
          .filter((group) => group.subject_id === section.subject_id && group.religion_code === null && group.grade_id === selectedSubjectGrade)
          .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id).map((member) => member.student_id), texts: group.texts as Texts })),
        learning_objective_source: own?.learning_objective_source,
        learning_objective_status: selectedSubjectScope.learning_objective_status,
        can_mark_learning_objectives_not_applicable: !isPeriod(context.kind) && !section.is_religion_subject && !homeroomOrSupporting && writable && permissions.includes(Permission.REPORT_WRITE) && !selectedSubjectScope.done && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
      };
    });
    const homeroomWrites = permissions.includes(Permission.REPORT_WRITE) && context.homeroom.includes(principal.claims.sub);
    const summary: NarrativeSummaryResponse | null = isPeriod(context.kind)
      ? null
      : {
          version: selectedSummaryScope.version,
          focus_general: selectedSummaryScope.focus_general,
          done: selectedSummaryScope.focus_done && selectedSummaryScope.levels_done && revisionSummaryParts.length === 0,
          focus_done: selectedSummaryScope.focus_done,
          levels_done: selectedSummaryScope.levels_done && revisionSummaryParts.length === 0,
          focus_can_reopen: selectedSummaryScope.focus_done && (pullable || writable) && homeroomWrites,
          levels_can_reopen: selectedSummaryScope.levels_done && (pullable || writable) && homeroomWrites,
          revision_parts: revisionSummaryParts,
          revision_levels: revisionSummaryLevels,
          can_reopen: selectedSummaryScope.focus_done && selectedSummaryScope.levels_done && (pullable || (writable && summaryNeedsRevision)) && homeroomWrites,
          has_writer: context.homeroom.length > 0,
          writers: context.homeroomNames,
          can_write: writable && homeroomWrites,
          groups: groups
            .filter((group) => group.subject_id === null && group.grade_id === selectedGroupGrade)
            .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id && (!selectedGradeStudents || selectedGradeStudents.has(member.student_id))).map((member) => member.student_id), texts: group.texts as Texts })),
        };
    const homeroomPeriod = isPeriod(context.kind) && homeroomWrites;
    const eventNeedsRevision = (eventId: string) => status !== ClassNarrativeStatus.REVISION_REQUESTED || legacyRevision || revisionTargets.some((target) => target.scope === "EVENT" && target.event_id === eventId);
    const events: NarrativeEventResponse[] = narrative && isPeriod(context.kind)
      ? (await prismaClient.classNarrativeEvent.findMany({ where: { narrative_id: narrative.id }, orderBy: { position: "asc" }, select: { id: true, title: true, text: true, version: true, done_at: true } })).map((row) => ({
          id: row.id,
          title: row.title,
          text: row.text,
          version: row.version,
          done: row.done_at !== null,
          can_write: writable && homeroomPeriod,
          can_reopen: row.done_at !== null && (pullable || (writable && eventNeedsRevision(row.id))) && homeroomPeriod,
        }))
      : [];
    const viewer: NarrativeViewer = {
      personId: principal.claims.sub,
      reviewer: ReviewChainService.isReviewer(chain, principal.user.id, permissions),
      manages: permissions.includes(Permission.REPORT_MANAGE),
      readsAll: permissions.includes(Permission.STUDENTS_READ_ALL),
      homeroom: context.homeroom.includes(principal.claims.sub),
    };
    const canDecide = holding !== null && !teaches && !approved.has(principal.user.id) && ReviewChainService.may(chain, holding, principal.user.id, permissions);
    const classSubjects = !isPeriod(context.kind) ? await ClassSubjectService.compose(target.classId) : [];
    const existing = new Set(subjects.map((row) => row.subject_id));
    const learningObjectiveOptions = classSubjects.filter((row) => !existing.has(row.subject.id)).map((row) => ({ id: row.subject.id, name: row.subject.name, can_add: homeroomOrSupporting || row.writers.some((writer) => writer.person_id === principal.claims.sub) })).filter((row) => row.can_add);
    const activeGradeIds = context.grades.filter((grade) => grade.student_ids.length > 0).map((grade) => grade.id);
    const summaryProgress = summary && { ...summary, ...summaryProgressOf(narrative, activeGradeIds) };
    return {
      grades: context.grades,
      selected_grade_id: selectedGradeId,
      status,
      version: narrative?.version ?? 0,
      scale: context.scale,
      summary: summary && seesSummary(viewer) ? summary : null,
      sees_all: seesAll(viewer),
      progress: progressOf(subjects, summaryProgress, events, report ? { name: isPeriod(context.kind) ? NarrativeRequiredSection.PHOTOS : NarrativeRequiredSection.MONTHLY_PHOTOS, done: narrative?.photos_done_at != null && (checks ?? []).every((check) => check.have >= check.total) } : undefined),
      sections: sectionsOf(subjects, summary, events),
      token_gaps: canDecide && narrative ? (await ClassNarrativeService.tokenGaps(narrative.id, context)).slice(0, LIMITS.NARRATIVE_TOKEN_GAPS_MAX) : [],
      religion_gaps: canDecide && narrative ? (await ClassNarrativeService.religionGaps(narrative.id, context)).slice(0, LIMITS.NARRATIVE_TOKEN_GAPS_MAX) : [],
      subjects: visibleSections(subjects, context.writers, viewer),
      learning_objective_options: learningObjectiveOptions,
      can_add_custom_learning_objective: !isPeriod(context.kind) && writable && homeroomOrSupporting,
      can_add_learning_objective: !isPeriod(context.kind) && writable && (homeroomOrSupporting || learningObjectiveOptions.some((row) => row.can_add)),
      events,
      can_add_event: homeroomPeriod && writable && events.length < LIMITS.NARRATIVE_EVENTS_MAX,
      can_decide: canDecide,
      // A reviewer who teaches the class: another reviewer decides.
      teaches_class: holding !== null && teaches && ReviewChainService.isReviewer(full, principal.user.id, permissions),
      can_return: status === ClassNarrativeStatus.APPROVED && ClassNarrativeService.mayReturn(chain, principal),
      photos_done: narrative?.photos_done_at != null && (checks ?? []).every((check) => check.have >= check.total),
      photos_can_done: narrative?.photos_done_at == null && writable && homeroomWrites,
      photos_can_reopen: narrative?.photos_done_at != null && (pullable || writable) && homeroomWrites,
      // Blocked: nobody decides on it, as the unit has no phases for this report or every reviewer of the phase teaches the class.
      review: { phases: ClassNarrativeService.reviewPhases(chain, holding, approved), phase: holding, blocked: ReviewChainService.blocked(chain, holding) },
      delivery: report ? { state: report.delivery_state, send_on: report.send_on ? formatIsoDate(report.send_on) : null, note: report.delivery_note, photos, checks } : null,
    };
  }

  // Adds one Monthly Learning Objective. Custom titles belong to Homeroom/Supporting Homeroom; Subject mode
  // is always backed by a class subject and the current writer's assignment.
  static async addLearningObjective(target: NarrativeTarget, request: AddLearningObjectiveRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    if (isPeriod(target.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_ONLY_MONTHLY);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await ClassAccessService.assertActiveClass(target.classId);
    await ClassAccessService.assertCanSee(target.classId, principal);
    const homeroomOrSupporting = (await prismaClient.teachingAssignment.count({ where: { class_id: target.classId, member_person_id: principal.claims.sub, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } } })) > 0;
    if (request.mode === "CUSTOM" && !homeroomOrSupporting) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const classSubjects = await ClassSubjectService.compose(target.classId);
    const selected = request.subject_id ? classSubjects.find((row) => row.subject.id === request.subject_id) : undefined;
    if (request.mode === "SUBJECT" && !selected) throw new ResponseError(404, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    if (request.mode === "SUBJECT" && !homeroomOrSupporting && !selected!.writers.some((writer) => writer.person_id === principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    const context = await ClassNarrativeService.context(target, principal);
    await serializable(async (tx) => {
      const narrative = (await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true } }))
        ?? (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const count = await tx.classNarrativeSubject.count({ where: { narrative_id: narrative.id } });
      if (count >= LIMITS.LEARNING_OBJECTIVES_MAX) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_LIMIT);
      const previous = selected ? await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: selected.subject.id } }, select: { id: true, writer_person_id: true, learning_objective_source: true, learning_objective_status: true, focus: true, objectives: true, objective_levels: true, grade_scopes: true, religion_sections: true, done_at: true } }) : null;
      if (previous && !emptyLegacySubject(previous)) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_DUPLICATE);
      const subject = selected
        ? selected.subject
        : await tx.subject.create({ data: { name: request.title!.trim(), name_key: `learning-objective:${crypto.randomUUID()}`, own: true, synced_at: new Date() }, select: { id: true, name: true } });
      if (!selected) await tx.classReportSubject.create({ data: { report_id: context.reportId, subject_id: subject.id, subject_name: subject.name, scale: ReportScale.EXPLORING } });
      const data = {
        learning_objective_source: request.mode === "CUSTOM" ? ClassNarrativeLearningObjectiveSource.CUSTOM : ClassNarrativeLearningObjectiveSource.SUBJECT,
        writer_person_id: principal.claims.sub,
        updated_by_id: principal.user.id,
      };
      if (previous) await tx.classNarrativeSubject.update({ where: { id: previous.id }, data });
      else await tx.classNarrativeSubject.create({
        data: {
          narrative_id: narrative.id,
          subject_id: subject.id,
          ...data,
        },
      });
    });
    return ClassNarrativeService.get(target, principal);
  }

  static async removeLearningObjective(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    if (isPeriod(target.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_ONLY_MONTHLY);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true } });
    if (!narrative) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_NOT_SAVED);
    if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    await serializable(async (tx) => {
      const own = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { learning_objective_source: true, subject: { select: { own: true, central_id: true } } } });
      if (!own) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_NOT_SAVED);
      await tx.classNarrativeMember.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId } });
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId } });
      await tx.classNarrativeSubject.delete({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } } });
      // Older custom objectives were created before learning_objective_source existed.
      const custom = own.learning_objective_source === ClassNarrativeLearningObjectiveSource.CUSTOM || (own.learning_objective_source === null && own.subject.own && own.subject.central_id === null);
      if (custom) {
        await tx.classReportSubject.deleteMany({ where: { report_id: context.reportId, subject_id: subjectId } });
        await tx.subject.delete({ where: { id: subjectId } });
      }
    });
    return ClassNarrativeService.get(target, principal);
  }

  // What one subject writes: its focus and its groups. Whoever writes the subject may; what was there is replaced, and a stale version is refused.
  static async saveSubject(target: NarrativeTarget, subjectId: string, request: SaveNarrativeSubjectRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (isPeriod(context.kind) && request.objectives.length > 0) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
    const religionCode = section.is_religion_subject ? request.religion_code : undefined;
    if (section.is_religion_subject && !religionCode) throw new ResponseError(400, ClassNarrativeErrorMessage.NOT_COMPLETE);
    if (religionCode && section.religion_coverage_mode === "SELECTED" && !section.religion_codes.includes(religionCode)) throw new ResponseError(400, ClassNarrativeErrorMessage.NOT_COMPLETE);
    const given = request.objectives.flatMap((objective) => (objective.id === undefined ? [] : [objective.id]));
    if (new Set(given).size !== given.length) throw new ResponseError(400, ClassReportErrorMessage.OBJECTIVE_REPEATED);
    const objectives: ReportObjective[] = request.objectives.map((objective) => ({ id: objective.id ?? crypto.randomUUID(), text: objective.text }));
    const allowed = partsFor(context.kind);
    if (!isPeriod(context.kind) && request.groups.length > 0) throw new ResponseError(400, ClassNarrativeErrorMessage.GROUPS_NOT_FOR_MONTH);
    if (request.title && section.learning_objective_source === ClassNarrativeLearningObjectiveSource.SUBJECT && request.title !== section.subject_name) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_TITLE_LOCKED);
    if (request.groups.some((group) => Object.keys(group.texts).some((part) => !allowed.includes(part as NarrativePart)))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    if (request.groups.some((group) => group.level > context.scale.length)) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_NOT_IN_SCALE);
    const named = request.groups.flatMap((group) => group.student_ids);
    const eligibleWhere = { class_id: target.classId, is_active: true, ...(target.gradeId ? { grade_id: target.gradeId } : {}), ...(religionCode ? { religion_code: religionCode } : {}) };
    const found = await prismaClient.student.count({ where: { id: { in: named }, ...eligibleWhere } });
    if (found !== named.length) throw new ResponseError(400, ClassNarrativeErrorMessage.UNKNOWN_STUDENT);
    // The level of each student at each objective, kept by the id the objective has now.
    const objectiveLevels: Record<string, Record<string, number>> = {};
    const levelled = new Set<string>();
    // A level is one of the scale of the subject, as the unit names it.
    const top = section.level_names?.length ?? 0;
    if (request.objectives.some((objective) => Object.values(objective.levels).some((level) => level > top))) throw new ResponseError(400, ClassNarrativeErrorMessage.OBJECTIVE_LEVEL_NOT_IN_SCALE);
    request.objectives.forEach((objective, index) => {
      objectiveLevels[objectives[index]!.id] = objective.levels;
      for (const studentId of Object.keys(objective.levels)) levelled.add(studentId);
    });
    if (levelled.size > 0 && (await prismaClient.student.count({ where: { id: { in: [...levelled] }, ...eligibleWhere } })) !== levelled.size) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_STUDENT_UNKNOWN);
    // A month has one learning focus, written by the homeroom teacher in the summary: what a subject sends for it is not kept.
    const focus = isPeriod(context.kind) ? request.focus : "";
    await serializable(async (tx) => {
      const where = ClassNarrativeService.where(context);
      const narrative =
        (await tx.classNarrative.findUnique({ where, select: { id: true, status: true } })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const current = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, version: true, done_at: true, learning_objective_source: true, learning_objective_status: true, learning_objective_reason: true, focus: true, objectives: true, objective_levels: true, grade_scopes: true, religion_sections: true } });
      const baseScope: GradeSubjectScope = { focus: current?.focus ?? "", objectives: (current?.objectives ?? []) as unknown as ReportObjective[], objective_levels: (current?.objective_levels ?? {}) as Record<string, Record<string, number>>, version: current?.version ?? 0, done: current?.done_at != null, learning_objective_status: current?.learning_objective_status ?? ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: current?.learning_objective_reason ?? null };
      const gradeScopes = jsonObject(current?.grade_scopes);
      const currentScope = target.gradeId && gradeScopes[target.gradeId] !== undefined ? gradeSubjectScope(gradeScopes[target.gradeId], baseScope) : baseScope;
      if (currentScope.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      const currentReligion = religionCode ? religionSection((current?.religion_sections as Record<string, unknown> | undefined)?.[religionCode]) : null;
      if (currentScope.done || currentReligion?.done) throw new ResponseError(409, ClassNarrativeErrorMessage.SUBJECT_DONE);
      if (current?.learning_objective_source === ClassNarrativeLearningObjectiveSource.CUSTOM && request.title) {
        await tx.subject.update({ where: { id: subjectId }, data: { name: request.title } });
        await tx.classReportSubject.updateMany({ where: { report_id: context.reportId, subject_id: subjectId }, data: { subject_name: request.title } });
      }
      const religionSections = current?.religion_sections && typeof current.religion_sections === "object" ? { ...(current.religion_sections as Record<string, unknown>) } : {};
      if (religionCode) religionSections[religionCode] = { focus, objectives, objective_levels: objectiveLevels, version: (currentReligion?.version ?? 0) + 1, done: false };
      const scopedValue = { focus, objectives, objective_levels: objectiveLevels, version: currentScope.version + 1, done: false, learning_objective_status: currentScope.learning_objective_status, learning_objective_reason: currentScope.learning_objective_reason };
      const nextGradeScopes = { ...gradeScopes, ...(target.gradeId ? { [target.gradeId]: scopedValue } : {}) };
      if (current) await tx.classNarrativeSubject.update({ where: { id: current.id }, data: religionCode ? { religion_sections: religionSections as Prisma.InputJsonValue, version: { increment: 1 }, updated_by_id: principal.user.id } : target.gradeId ? { grade_scopes: nextGradeScopes as Prisma.InputJsonValue, updated_by_id: principal.user.id } : { focus, objectives, objective_levels: objectiveLevels, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.classNarrativeSubject.create({ data: { narrative_id: narrative.id, subject_id: subjectId, focus: religionCode ? "" : target.gradeId ? "" : focus, objectives: religionCode || target.gradeId ? [] : objectives, objective_levels: religionCode || target.gradeId ? {} : objectiveLevels, grade_scopes: nextGradeScopes as Prisma.InputJsonValue, religion_sections: religionSections as Prisma.InputJsonValue, version: target.gradeId ? 1 : 1, updated_by_id: principal.user.id } });
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId, grade_id: target.gradeId ?? null, ...(religionCode ? { religion_code: religionCode } : { religion_code: null }) } });
      for (const group of request.groups) {
        const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: subjectId, religion_code: religionCode ?? null, grade_id: target.gradeId ?? null, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
        if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: subjectId, student_id: studentId })) });
      }
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The writer says the subject is finished. When every subject that has a writer is, the narrative goes to the editor by itself.
  static async markDone(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal, religionCode?: string): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, grade_scopes: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      if (latestRevision && revisionItems(latestRevision.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && (item.target.scope === "SUBJECT" || item.target.scope === "SUBJECT_PART") && item.target.subject_id === subjectId)) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      const own = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, religion_sections: true, done_at: true, grade_scopes: true, focus: true, objectives: true, objective_levels: true, version: true, learning_objective_status: true, learning_objective_reason: true } });
      if (!own) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      const section = context.sections.find((row) => row.subject_id === subjectId)!;
      const baseScope: GradeSubjectScope = { focus: own.focus, objectives: own.objectives as unknown as ReportObjective[], objective_levels: own.objective_levels as Record<string, Record<string, number>>, version: own.version, done: own.done_at !== null, learning_objective_status: own.learning_objective_status, learning_objective_reason: own.learning_objective_reason };
      const gradeScopes = jsonObject(own.grade_scopes);
      const activeScope = target.gradeId && gradeScopes[target.gradeId] !== undefined ? gradeSubjectScope(gradeScopes[target.gradeId], baseScope) : baseScope;
      if (activeScope.done) throw new ResponseError(409, ClassNarrativeErrorMessage.SUBJECT_DONE);
      if (section.is_religion_subject) {
        if (!religionCode) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
        const students = await tx.student.findMany({ where: { class_id: context.classId, is_active: true, ...(target.gradeId ? { grade_id: target.gradeId } : {}), religion_code: religionCode }, select: { id: true } });
        const saved = religionSection((own.religion_sections as Record<string, unknown> | undefined)?.[religionCode]);
        const objectives = saved.objectives;
        const levels = saved.objective_levels;
        const unleveled = objectives.reduce((sum, objective) => sum + students.filter((student) => levels[objective.id]?.[student.id] === undefined).length, 0);
        const groups = await tx.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId, grade_id: target.gradeId ?? null, religion_code: religionCode }, select: { level: true, is_rest: true, texts: true } });
        const members = await tx.classNarrativeMember.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { student_id: true } });
        const ids = new Set(students.map((student) => student.id));
        const problems = doneProblems({ monthly: !isPeriod(context.kind), focus: saved.focus, objectives: objectives.length, unleveled, parts: partsFor(context.kind), groups: groups.map((group) => ({ level: group.level, is_rest: group.is_rest, texts: group.texts as Record<string, string | undefined> })), students: students.length, named: members.filter((member) => ids.has(member.student_id)).length, scale: context.scale.length, subjects: context.sections.map((row) => row.subject_name) });
        if (problems.length > 0) throw new ResponseError(409, problems.includes(NarrativeDoneProblem.UNKNOWN_TOKEN) ? ClassNarrativeErrorMessage.UNKNOWN_TOKEN : ClassNarrativeErrorMessage.NOT_READY);
        const religionSections = { ...(own.religion_sections as Record<string, unknown> ?? {}) };
        religionSections[religionCode] = { ...saved, done: true };
        const scopes = section.religion_coverage_mode === "ALL" ? (await tx.student.findMany({ where: { class_id: context.classId, is_active: true, religion_code: { not: null } }, select: { religion_code: true } })).flatMap((row) => row.religion_code ? [row.religion_code] : []) : section.religion_codes;
        const allDone = [...new Set(scopes)].every((code) => religionSection(religionSections[code]).done);
        await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { religion_sections: religionSections as Prisma.InputJsonValue, done_at: allDone ? new Date() : null, ...(allDone ? { learning_objective_status: ClassNarrativeLearningObjectiveStatus.COMPLETED, learning_objective_reason: null } : {}) } });
        if (allDone) await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
        return;
      }
      // Saving is free while it is a draft; marking as done needs the subject to be complete.
      const stored = activeScope;
      const students = await tx.student.findMany({ where: { class_id: context.classId, is_active: true, ...(target.gradeId ? { grade_id: target.gradeId } : {}) }, select: { id: true } });
      const objectives = stored.objectives;
      const levels = stored.objective_levels;
      // Every student has a level (or is marked as not assessed) at every objective.
      const unleveled = objectives.reduce((sum, objective) => sum + students.filter((student) => levels[objective.id]?.[student.id] === undefined).length, 0);
      const groups = await tx.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId, grade_id: target.gradeId ?? null }, select: { level: true, is_rest: true, texts: true } });
      const members = await tx.classNarrativeMember.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { student_id: true } });
      const ids = new Set(students.map((student) => student.id));
      const named = members.filter((member) => ids.has(member.student_id)).length;
      const problems = doneProblems({ monthly: !isPeriod(context.kind), focus: stored.focus, objectives: objectives.length, unleveled, parts: partsFor(context.kind), groups: groups.map((group) => ({ level: group.level, is_rest: group.is_rest, texts: group.texts as Record<string, string | undefined> })), students: students.length, named, scale: context.scale.length, subjects: context.sections.map((row) => row.subject_name) });
      if (problems.length > 0) throw new ResponseError(409, problems.includes(NarrativeDoneProblem.UNKNOWN_TOKEN) ? ClassNarrativeErrorMessage.UNKNOWN_TOKEN : ClassNarrativeErrorMessage.NOT_READY);
      if (target.gradeId) await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { grade_scopes: { ...gradeScopes, [target.gradeId]: { ...activeScope, done: true, learning_objective_status: ClassNarrativeLearningObjectiveStatus.COMPLETED, learning_objective_reason: null } } as Prisma.InputJsonValue } });
      else await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { done_at: new Date(), learning_objective_status: ClassNarrativeLearningObjectiveStatus.COMPLETED, learning_objective_reason: null } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
    });
    return ClassNarrativeService.get(target, principal);
  }

  // A Subject Teacher or Mentor PC may explicitly state that the subject has no Learning Objectives this month.
  // Homeroom and Supporting Homeroom writers cannot use this shortcut, and Religion remains per-religion required.
  static async markLearningObjectivesNotApplicable(target: NarrativeTarget, subjectId: string, request: NotApplicableLearningObjectiveRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    if (isPeriod(target.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_ONLY_MONTHLY);
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section || section.is_religion_subject) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_NOT_APPLICABLE_RELIGION);
    const homeroomOrSupporting = (await prismaClient.teachingAssignment.count({ where: { class_id: target.classId, member_person_id: principal.claims.sub, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } } })) > 0;
    if (homeroomOrSupporting || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = (await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } }))
        ?? (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, created_by_id: principal.user.id }, select: { id: true, status: true, version: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      if (latestRevision && revisionItems(latestRevision.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && (item.target.scope === "SUBJECT" || item.target.scope === "SUBJECT_PART") && item.target.subject_id === subjectId)) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      const own = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, version: true, done_at: true, focus: true, objectives: true, objective_levels: true, grade_scopes: true, learning_objective_status: true, learning_objective_reason: true } });
      const base = { focus: own?.focus ?? "", objectives: (own?.objectives ?? []) as unknown as ReportObjective[], objective_levels: (own?.objective_levels ?? {}) as Record<string, Record<string, number>>, version: own?.version ?? 0, done: own?.done_at != null, learning_objective_status: own?.learning_objective_status ?? ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: own?.learning_objective_reason ?? null } satisfies GradeSubjectScope;
      const scopes = jsonObject(own?.grade_scopes);
      const active = target.gradeId && scopes[target.gradeId] !== undefined ? gradeSubjectScope(scopes[target.gradeId], base) : base;
      if (active.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (!own && request.expected_version !== 0) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (active.done) throw new ResponseError(409, ClassNarrativeErrorMessage.SUBJECT_DONE);
      const subject = own ?? await tx.classNarrativeSubject.create({ data: { narrative_id: narrative.id, subject_id: subjectId, writer_person_id: principal.claims.sub, updated_by_id: principal.user.id }, select: { id: true } });
      const next = target.gradeId ? { ...scopes, [target.gradeId]: { ...active, done: true, learning_objective_status: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE, learning_objective_reason: null } } : scopes;
      await tx.classNarrativeSubject.update({ where: { id: subject.id }, data: target.gradeId ? { grade_scopes: next as Prisma.InputJsonValue, updated_by_id: principal.user.id } : { done_at: new Date(), learning_objective_status: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE, learning_objective_reason: null, version: { increment: 1 }, updated_by_id: principal.user.id } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The phases with who approved: all of those before the one that holds the narrative, those of the held one that did, none after it.
  private static reviewPhases(chain: ReviewChain, holding: number | null, approved: ReadonlySet<string>): ReviewPhaseResponse[] {
    const phases = chain.fallback ? [{ position: 0, name: null, reviewers: [] }] : chain.phases;
    return phases.map((phase) => ({ position: phase.position, name: phase.name ?? null, reviewers: phase.reviewers.map((reviewer) => ({ ...reviewer, approved: holding === null ? false : phase.position < holding || (phase.position === holding && approved.has(reviewer.id)) })) }));
  }

  // The narrative goes to the editor by itself once every subject that has a writer is done, and, for a monthly one with a homeroom teacher, the homeroom summary too.
  static async submitWhenDone(tx: Tx, narrative: { id: string; version: number }, context: NarrativeContext, userId: string, enforceLearningObjective = true, enforcePhotoReadiness = true): Promise<boolean> {
    const rows = await tx.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, done_at: true, writer_person_id: true, grade_scopes: true, learning_objective_status: true } });
    const activeGrades = context.grades.filter((grade) => grade.student_ids.length > 0);
    const doneForEveryGrade = (base: boolean, scopes: unknown) => {
      const values = jsonObject(scopes);
      return activeGrades.every((grade) => {
        const scoped = values[grade.id];
        return scoped === undefined ? base : jsonObject(scoped).done === true;
      });
    };
    const done = new Set(rows.filter((row) => doneForEveryGrade(row.done_at !== null || row.learning_objective_status === ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE, row.grade_scopes)).map((row) => row.subject_id));
    const needed = context.sections.filter((section) => (context.writers.get(section.subject_id) ?? []).length > 0);
    if (!isPeriod(context.kind)) {
      const hrPeople = new Set((await tx.teachingAssignment.findMany({ where: { class_id: context.classId, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } }, select: { member_person_id: true } })).map((row) => row.member_person_id));
      if (!rows.some((row) => row.writer_person_id !== null && hrPeople.has(row.writer_person_id))) {
        if (enforceLearningObjective) throw new ResponseError(409, ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_REQUIRED);
        return false;
      }
    }
    const summaryRow = isPeriod(context.kind) || context.homeroom.length === 0 ? null : await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: summaryFields });
    const completion = summaryProgressOf(summaryRow, activeGrades.map((grade) => grade.id));
    const summary = summaryRow === null || (completion.focus_done && completion.levels_done);
    if (needed.some((section) => !done.has(section.subject_id)) || !summary) return false;
    // Every event of a Mid Semester or Semester narrative is done too.
    if ((await tx.classNarrativeEvent.count({ where: { narrative_id: narrative.id, done_at: null } })) > 0) return false;
    const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
    if (latestRevision && decodeRevisionComment(latestRevision.comment).items?.some((item) => item.status === NarrativeRevisionStatus.OPEN)) return false;
    // With no one to write anything there is nothing to send.
    if (needed.length === 0 && (isPeriod(context.kind) || context.homeroom.length === 0)) return false;
    if (enforcePhotoReadiness && (await ReportFinalCheckService.short(context.reportId))) return false;
    if (enforcePhotoReadiness) {
      const confirmed = await tx.classNarrative.findUnique({ where: { id: narrative.id }, select: { photos_done_at: true } });
      if (!confirmed?.photos_done_at) return false;
    }
    await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.EDITOR_REVIEW, review_phase: 0, version: { increment: 1 } } });
    await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
    const submitted = await tx.classNarrativeReview.create({ select: { id: true }, data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.SUBMITTED, narrative_version: narrative.version + 1, actor_id: userId } });
    await UserNotificationService.reviewers(tx, context, submitted.id, UserNotificationKind.CLASS_REPORT_SUBMITTED, 0);
    return true;
  }

  static async markPhotosDone(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.photosContext(target, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, grade_scopes: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      if (await ReportFinalCheckService.short(context.reportId)) throw new ResponseError(409, isPeriod(context.kind) ? ClassNarrativeErrorMessage.PERIOD_PHOTOS_MISSING : ClassNarrativeErrorMessage.PHOTOS_MISSING);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { photos_done_at: new Date() } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
    });
    return ClassNarrativeService.get(target, principal);
  }

  static async reopenPhotos(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.photosContext(target, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, photos_done_at: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      if (narrative.photos_done_at !== null) await tx.classNarrative.update({ where: { id: narrative.id }, data: { photos_done_at: null } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // Only the homeroom teacher confirms or reopens the photos.
  private static async photosContext(target: NarrativeTarget, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !context.homeroom.includes(principal.claims.sub)) throw new ResponseError(403, ClassNarrativeErrorMessage.NOT_HOMEROOM_PHOTOS);
    return context;
  }

  private static async homeroomContext(target: NarrativeTarget, principal: AuthPrincipal) {
    if (isPeriod(target.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_ONLY_MONTHLY);
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !context.homeroom.includes(principal.claims.sub)) throw new ResponseError(403, ClassNarrativeErrorMessage.NOT_HOMEROOM_WRITER);
    return context;
  }

  // What the homeroom teacher writes for the month: highlights and the parts of the homeroom teacher, for each group of students.
  static async saveSummary(target: NarrativeTarget, request: SaveNarrativeSummaryRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.homeroomContext(target, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    const { focus_general: focus, groups } = request;
    if (groups?.some((group) => Object.keys(group.texts).some((part) => !(SUMMARY_PARTS as readonly NarrativePart[]).includes(part as NarrativePart)))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    if (groups?.some((group) => group.level > context.scale.length)) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_NOT_IN_SCALE);
    if (groups && !context.scale.every((_, index) => groups.some((group) => group.level === index + 1))) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_LEVELS_REQUIRED);
    const named = groups?.flatMap((group) => group.student_ids) ?? [];
    if (named.length > 0 && (await prismaClient.student.count({ where: { id: { in: named }, class_id: target.classId, is_active: true, ...(target.gradeId ? { grade_id: target.gradeId } : {}) } })) !== named.length) throw new ResponseError(400, ClassNarrativeErrorMessage.UNKNOWN_STUDENT);
    await serializable(async (tx) => {
      const select = { id: true, status: true, ...summaryFields } as const;
      const narrative =
        (await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const gradeScopes = jsonObject(narrative.grade_scopes);
      const currentSummary = summaryScope(narrative, target.gradeId);
      if (currentSummary.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      const savesFocus = focus !== undefined && !(groups && currentSummary.focus_done && focus === currentSummary.focus_general);
      if ((savesFocus && currentSummary.focus_done) || (groups && currentSummary.levels_done)) throw new ResponseError(409, ClassNarrativeErrorMessage.SUMMARY_DONE);
      if (groups) {
        await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: null, grade_id: target.gradeId ?? null } });
        for (const group of groups) {
          const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: null, grade_id: target.gradeId ?? null, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
          if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: null, student_id: studentId })) });
        }
      }
      const changes = savesFocus ? { focus_general: focus } : {};
      const next = target.gradeId
        ? { grade_scopes: { ...gradeScopes, [target.gradeId]: { ...jsonObject(gradeScopes[target.gradeId]), ...changes, ...(groups ? { levels_done: false } : {}), ...(savesFocus ? { focus_done: false } : {}), version: currentSummary.version + 1 } } as Prisma.InputJsonValue }
        : { summary_version: { increment: 1 }, ...changes };
      await tx.classNarrative.update({ where: { id: narrative.id }, data: next });
    });
    return ClassNarrativeService.get(target, principal);
  }

  static async markSummaryDone(target: NarrativeTarget, principal: AuthPrincipal, section?: HomeroomSummarySection): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.homeroomContext(target, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, ...summaryFields } });
      if (!narrative) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      const activeSummary = summaryScope(narrative, target.gradeId);
      if (activeSummary.version === 0) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      const focus = section !== HomeroomSummarySection.LEVELS;
      const levels = section !== HomeroomSummarySection.FOCUS;
      if (latestRevision && revisionItems(latestRevision.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && (item.target.scope === "GENERAL" || (focus && item.target.scope === "SUMMARY") || (levels && item.target.scope === "SUMMARY_PART")))) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      if (focus && activeSummary.focus_general.trim() === "") throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_READY);
      if (levels) {
        const matching = { narrative_id: narrative.id, subject_id: null };
        const select = { id: true, level: true, is_rest: true, texts: true } as const;
        let groups = await tx.classNarrativeGroup.findMany({ where: { ...matching, grade_id: target.gradeId ?? null }, select });
        if (target.gradeId && groups.length === 0) groups = await tx.classNarrativeGroup.findMany({ where: { ...matching, grade_id: null }, select });
        const members = await tx.classNarrativeMember.findMany({ where: { group_id: { in: groups.map((group) => group.id) } }, select: { group_id: true, student_id: true } });
        const students = await tx.student.findMany({ where: { class_id: context.classId, is_active: true, ...(target.gradeId ? { grade_id: target.gradeId } : {}) }, select: { id: true } });
        const ids = new Set(students.map((student) => student.id));
        const assigned = members.filter((member) => ids.has(member.student_id));
        const problems = summaryLevelProblems({ parts: SUMMARY_PARTS, levels: groups.map((group) => group.level), groups: groups.map((group) => ({ level: group.level, is_rest: group.is_rest, member_count: assigned.filter((member) => member.group_id === group.id).length, texts: group.texts as Record<string, string | undefined> })), students: students.length, named: assigned.length, scale: context.scale.length, subjects: context.sections.map((row) => row.subject_name) });
        if (problems.length > 0) throw new ResponseError(409, problems.includes(NarrativeDoneProblem.UNKNOWN_TOKEN) ? ClassNarrativeErrorMessage.UNKNOWN_TOKEN : ClassNarrativeErrorMessage.NOT_READY);
      }
      await tx.classNarrative.update({ where: { id: narrative.id }, data: summaryCompletion(narrative, target.gradeId, focus ? true : undefined, levels ? true : undefined) });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
    });
    return ClassNarrativeService.get(target, principal);
  }

  private static async photosOf(reportId: string, classId: string) {
    const total = await prismaClient.student.count({ where: { class_id: classId, is_active: true } });
    const missing = (await ClassReportPhotoService.studentsWithoutPhoto(reportId)).length;
    return { have: total - missing, total };
  }

  static async reopenSummary(target: NarrativeTarget, principal: AuthPrincipal, section?: HomeroomSummarySection): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.homeroomContext(target, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, ...summaryFields } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: summaryCompletion(narrative, target.gradeId, section === HomeroomSummarySection.LEVELS ? undefined : false, section === HomeroomSummarySection.FOCUS ? undefined : false) });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // Before the editor decides, a writer may pull it back: the narrative is a draft again and only the part the writer reopens is open.
  static async pullBack(tx: Tx, narrative: { id: string; status: ClassNarrativeStatus; version: number }, userId: string) {
    const pulling = narrative.status === ClassNarrativeStatus.EDITOR_REVIEW;
    if (!pulling && !WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
    if (!pulling) return;
    if ((await tx.classNarrativeApproval.count({ where: { narrative_id: narrative.id } })) > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.REVIEW_STARTED);
    await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 } } });
    await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
    await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.WITHDRAWN, narrative_version: narrative.version + 1, actor_id: userId } });
  }

  // The writer takes the mark away to write again, until the narrative is approved; while it waits for the editor this pulls it back.
  static async reopen(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal, religionCode?: string): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    if (target.gradeId && !context.grades.some((grade) => grade.id === target.gradeId)) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      const section = context.sections.find((row) => row.subject_id === subjectId);
      if (section?.is_religion_subject && religionCode) {
        const own = await tx.classNarrativeSubject.findUniqueOrThrow({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, religion_sections: true } });
        const religionSections = { ...(own.religion_sections as Record<string, unknown> ?? {}) };
        const saved = religionSection(religionSections[religionCode]);
        religionSections[religionCode] = { ...saved, done: false };
        await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { religion_sections: religionSections as Prisma.InputJsonValue, done_at: null, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } });
      } else if (target.gradeId) {
        const own = await tx.classNarrativeSubject.findUniqueOrThrow({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, grade_scopes: true } });
        const scopes = jsonObject(own.grade_scopes);
        if (scopes[target.gradeId] !== undefined) await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { grade_scopes: { ...scopes, [target.gradeId]: { ...jsonObject(scopes[target.gradeId]), done: false, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } } as Prisma.InputJsonValue } });
      } else {
        await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, data: { done_at: null, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } });
      }
    });
    return ClassNarrativeService.get(target, principal);
  }

  private static async writerContext(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section || (target.gradeId && !section.grades.some((grade) => grade.id === target.gradeId))) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    return context;
  }

  // The editor approves it or sends it back with the reason. Approving puts the words into every student's report and schedules the report for the guardians.
  static async decide(target: NarrativeTarget, request: DecideNarrativeRequest, principal: AuthPrincipal): Promise<NarrativeApplyResponse | null> {
    const context = await ClassNarrativeService.context(target, principal);
    if (request.command === ClassReportCommand.APPROVE && formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, review_phase: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
    if (narrative.status !== ClassNarrativeStatus.EDITOR_REVIEW) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_WAITING);
    // The phase of the unit that holds the narrative decides: only its reviewers who do not teach the class, and an approval counts once each.
    const { chain, teachers } = await ReviewChainService.forNarrative(target.classId, target.kind, context.monthKey);
    if (chain.fallback) throw new ResponseError(409, ClassNarrativeErrorMessage.NO_REVIEW_PHASES);
    if (teachers.has(principal.user.id)) throw new ResponseError(403, ClassNarrativeErrorMessage.WRITER_CANNOT_REVIEW);
    const phase = ReviewChainService.current(chain, narrative.review_phase);
    if (ReviewChainService.blocked(chain, phase)) throw new ResponseError(409, ClassNarrativeErrorMessage.NO_REVIEWER_LEFT);
    if (!ReviewChainService.may(chain, phase, principal.user.id, principal.user.permissions)) throw new ResponseError(403, phase === 0 ? AuthErrorMessage.ACCESS_DENIED : ClassNarrativeErrorMessage.NOT_YOUR_PHASE);
    const approve = request.command === ClassReportCommand.APPROVE;
    // A point about a photo names a student of the class: the photos stay open while it is sent back, so nothing else is opened for it.
    const photoStudents = [...(request.targets ?? []), ...(request.target ? [request.target] : []), ...(request.revision_items ?? []).map((item) => item.target)].filter((point) => point.scope === "PHOTO").map((point) => point.student_id);
    if (photoStudents.length > 0) {
      const known = new Set((await prismaClient.student.findMany({ where: { class_id: target.classId, id: { in: photoStudents.filter((id): id is string => !!id) } }, select: { id: true } })).map((row) => row.id));
      if (photoStudents.some((id) => !id || !known.has(id))) throw new ResponseError(400, ClassNarrativeErrorMessage.PHOTO_STUDENT_REQUIRED);
    }
    const before = new Set((await prismaClient.classNarrativeApproval.findMany({ where: { narrative_id: narrative.id, phase }, select: { user_id: true } })).map((row) => row.user_id));
    if (approve && before.has(principal.user.id)) throw new ResponseError(409, ClassNarrativeErrorMessage.ALREADY_APPROVED);
    // The phase passes when every reviewer in it approved; the last phase approves the narrative.
    const complete = approve && ReviewChainService.pending(chain, phase, new Set([...before, principal.user.id])) === 0;
    const last = phase === ReviewChainService.count(chain) - 1;
    // Every unclear point needs an answer first: closed, or replied to by a point of this request.
    const replying = new Set(approve ? [] : (request.revision_items ?? []).flatMap((item) => (item.reply_to ? [`${item.reply_to.review_id}:${item.reply_to.item_index}`] : [])));
    if ((await ClassNarrativeService.unclearLeft(narrative.id, replying)) > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.UNCLEAR_PENDING);
    // A student whose religion nobody wrote for, as one who joined after it was done, would get an empty part.
    if (approve && (await ClassNarrativeService.religionGaps(narrative.id, context)).length > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.RELIGION_MISSING);
    // A word of the text a student has nothing for would reach the guardians as it is written.
    if (approve && (await ClassNarrativeService.tokenGaps(narrative.id, context)).length > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.TOKENS_MISSING);
    let applied: NarrativeApplyResponse | null = null;
    if (complete && last) {
      if (!EDITABLE_STATUSES.includes(context.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      applied = await ClassNarrativeService.apply(narrative.id, context, principal.user.id);
    }
    // The names of the subject scales of the unit now, kept with the narrative once it is approved.
    const subjectScales = complete && last ? await SubjectScaleService.ofClass(context.classId) : null;
    await serializable(async (tx) => {
      const fresh = await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { status: true, version: true } });
      if (fresh.status !== ClassNarrativeStatus.EDITOR_REVIEW || fresh.version !== narrative.version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      // Approving while others of the phase still have to approve keeps the narrative where it is.
      const waiting = approve && !complete;
      const passing = complete && !last;
      const status = waiting || passing ? ClassNarrativeStatus.EDITOR_REVIEW : approve ? ClassNarrativeStatus.APPROVED : ClassNarrativeStatus.REVISION_REQUESTED;
      // Approved, it keeps the names of its levels whatever the unit names them later.
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status, review_phase: waiting ? phase : passing ? phase + 1 : 0, version: { increment: 1 }, ...(status === ClassNarrativeStatus.APPROVED ? { scale: context.scale, ...(subjectScales ? { subject_scales: subjectScales } : {}) } : {}) } });
      if (approve) await tx.classNarrativeApproval.create({ data: { narrative_id: narrative.id, phase, user_id: principal.user.id } });
      else await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      // Sent back, every applicable subject is open to write again; Not Applicable subjects stay complete.
      if (!approve) {
        const targets = request.targets ?? (request.target ? [request.target] : request.revision_items?.map((item) => item.target) ?? []);
        const subjectIds = [...new Set(targets.filter((target) => target.scope === "SUBJECT" || target.scope === "SUBJECT_PART").map((target) => target.subject_id).filter((id): id is string => id !== undefined))];
        const allSummary = targets.length === 0 || targets.some((target) => target.scope === "GENERAL");
        const resetFocus = allSummary || targets.some((target) => target.scope === "SUMMARY");
        const resetLevels = allSummary || targets.some((target) => target.scope === "SUMMARY_PART");
        if (subjectIds.length === 0 && targets.length === 0) await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, learning_objective_status: { not: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE } }, data: { done_at: null, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } });
        else if (subjectIds.length > 0) await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, subject_id: { in: subjectIds }, learning_objective_status: { not: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE } }, data: { done_at: null, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } });
        if (!isPeriod(context.kind) && (resetFocus || resetLevels)) {
          const current = await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: summaryFields });
          await tx.classNarrative.update({ where: { id: narrative.id }, data: { ...summaryCompletion(current, undefined, resetFocus ? false : undefined, resetLevels ? false : undefined), grade_scopes: resetSummaryGrades(current.grade_scopes, resetFocus, resetLevels) } });
        }
        const eventIds = [...new Set(targets.filter((target) => target.scope === "EVENT").map((target) => target.event_id).filter((id): id is string => id !== undefined))];
        if (targets.length === 0) await tx.classNarrativeEvent.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
        else if (eventIds.length > 0) await tx.classNarrativeEvent.updateMany({ where: { narrative_id: narrative.id, id: { in: eventIds } }, data: { done_at: null } });
      }
      const targets = request.targets ?? (request.target ? [request.target] : undefined);
      const items = request.revision_items?.map((item) => ({ target: item.target, comment: item.comment, status: NarrativeRevisionStatus.OPEN }));
      const made = await tx.classNarrativeReview.create({
        select: { id: true },
        data: { narrative_id: narrative.id, decision: approve ? ClassNarrativeDecision.APPROVED : ClassNarrativeDecision.REVISION_REQUESTED, comment: encodeRevisionComment(request.comment, approve ? undefined : targets, approve ? undefined : items), narrative_version: narrative.version + 1, actor_id: principal.user.id, phase },
      });
      if (!approve) await UserNotificationService.writers(tx, context, made.id, UserNotificationKind.CLASS_REPORT_REVISION_REQUESTED, targets);
      else if (complete && last) await UserNotificationService.writers(tx, context, made.id, UserNotificationKind.CLASS_REPORT_APPROVED);
      else if (passing) await UserNotificationService.reviewers(tx, context, made.id, UserNotificationKind.CLASS_REPORT_REVIEW_ADVANCED, phase + 1);
      // The unclear points this request answers are marked replied, each in its own request.
      for (const reviewId of new Set([...replying].map((key) => key.split(":")[0]!))) {
        const asked = await tx.classNarrativeReview.findFirst({ where: { id: reviewId, narrative_id: narrative.id }, select: { comment: true } });
        const decoded = asked ? decodeRevisionComment(asked.comment) : null;
        if (!decoded?.items) continue;
        const items = decoded.items.map((item, index) => (item.status === NarrativeRevisionStatus.UNCLEAR && replying.has(`${reviewId}:${index}`) ? { ...item, status: NarrativeRevisionStatus.REPLIED, replied_in: made.id } : item));
        await tx.classNarrativeReview.update({ where: { id: reviewId }, data: { comment: encodeRevisionComment(decoded.comment, decoded.targets, items) } });
      }
      if (complete && last) {
        // The parts written for single students were read with the narrative.
        await tx.classReportCustomEdit.updateMany({ where: { reviewed_at: null, student_report: { report_id: context.reportId } }, data: { reviewed_at: new Date(), reviewed_by_id: principal.user.id } });
        const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { version: true } });
        // The trail of the report names who approved it, as the delivery sends it in that name.
        await tx.classReportReview.create({ data: { report_id: context.reportId, decision: ClassReportDecision.DIRECTOR_APPROVED, comment: ClassNarrativeErrorMessage.APPROVED_FROM_NARRATIVE, report_version: report.version + 1, actor_id: principal.user.id } });
        await tx.classReport.update({ where: { id: context.reportId }, data: { status: ClassReportStatus.APPROVED, version: { increment: 1 }, ...context.schedule(todayIn(SCHOOL_TIME_ZONE)) } });
      }
    });
    return applied;
  }

  // An approved narrative back to its writers, with the reason: every applicable part open again, the levels of the unit again, the report a draft and its sending called
  // off. What the guardians already have stays theirs until the report is approved and sent again.
  static async returnToDraft(target: NarrativeTarget, request: ReturnNarrativeRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    if (!ClassNarrativeService.mayReturn(await ReviewChainService.forClass(target.classId, target.kind, context.monthKey), principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, grade_scopes: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (narrative.status !== ClassNarrativeStatus.APPROVED) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_APPROVED);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 }, scale: Prisma.DbNull, subject_scales: Prisma.DbNull, summary_done_at: null, summary_focus_done_at: null, summary_levels_done_at: null, photos_done_at: null, grade_scopes: resetSummaryGrades(narrative.grade_scopes, true, true) } });
      await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, learning_objective_status: { not: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE } }, data: { done_at: null, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null } });
      const scopedSubjects = await tx.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { id: true, grade_scopes: true } });
      for (const subject of scopedSubjects) {
        const scopes = Object.fromEntries(Object.entries(jsonObject(subject.grade_scopes)).map(([gradeId, value]) => [gradeId, { ...jsonObject(value), done: false, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null }]));
        await tx.classNarrativeSubject.update({ where: { id: subject.id }, data: { grade_scopes: scopes as Prisma.InputJsonValue } });
      }
      await tx.classNarrativeEvent.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
      await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      const returned = await tx.classNarrativeReview.create({ select: { id: true }, data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.RETURNED_TO_DRAFT, comment: request.reason, narrative_version: narrative.version + 1, actor_id: principal.user.id } });
      await UserNotificationService.writers(tx, context, returned.id, UserNotificationKind.CLASS_REPORT_RETURNED_TO_DRAFT);
      const report = await tx.classReport.findUnique({ where: { id: context.reportId }, select: { version: true } });
      if (!report) return;
      await tx.classReportReview.create({ data: { report_id: context.reportId, decision: ClassReportDecision.DIRECTOR_REVISION_REQUESTED, comment: request.reason, report_version: report.version + 1, actor_id: principal.user.id } });
      await tx.classReport.update({ where: { id: context.reportId }, data: { status: ClassReportStatus.DRAFT, version: { increment: 1 }, ...ClassReportDeliveryService.cleared() } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // A reviewer of the unit, or one who manages reports, may send an approved narrative back.
  static mayReturn(chain: ReviewChain, principal: AuthPrincipal) {
    return principal.user.permissions.includes(Permission.REPORT_MANAGE) || ReviewChainService.isReviewer(chain, principal.user.id, principal.user.permissions);
  }

  // Where every narrative of the class stands, for the pickers of the month and the semester: the month ("2026-11") of a monthly one, the semester of the others.
  static async statuses(classId: string, principal: AuthPrincipal): Promise<{ kind: ClassReportKind; key: string; status: ClassNarrativeStatus }[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const rows = await prismaClient.classNarrative.findMany({ where: { class_id: classId }, select: { kind: true, month: true, semester_id: true, status: true } });
    return rows.map((row) => ({ kind: row.kind, key: row.kind === ClassReportKind.MONTHLY ? formatIsoDate(row.month).slice(0, 7) : (row.semester_id ?? ""), status: row.status }));
  }

  static async reviews(target: NarrativeTarget, principal: AuthPrincipal): Promise<NarrativeReviewResponse[]> {
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true } });
    if (!narrative) return [];
    const rows = await prismaClient.classNarrativeReview.findMany({ where: { narrative_id: narrative.id }, orderBy: { created_at: "desc" }, select: { id: true, decision: true, comment: true, phase: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => {
      const decoded = decodeRevisionComment(row.comment);
      const legacyItems: NarrativeRevisionItem[] | undefined = decoded.items?.map((item) => ({ ...item, comment: item.comment ?? decoded.comment })) ?? decoded.targets?.map((target) => ({ target, comment: decoded.comment, status: NarrativeRevisionStatus.OPEN }));
      const items = legacyItems?.map((item, index) => ({ ...item, id: `${row.id}:${index}` }));
      return { id: row.id, decision: row.decision, comment: decoded.comment, ...(decoded.targets ? { targets: decoded.targets, target: decoded.targets[0] } : {}), ...(items ? { items } : {}), phase: row.phase, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() };
    });
  }

  static async resolveRevision(target: NarrativeTarget, reviewId: string, itemIndex: number, request: { status: NarrativeRevisionStatus.RESOLVED | NarrativeRevisionStatus.UNCLEAR; note: string }, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true } });
    const review = narrative ? await prismaClient.classNarrativeReview.findFirst({ where: { id: reviewId, narrative_id: narrative.id }, select: { id: true, comment: true, decision: true } }) : null;
    if (!review || review.decision !== ClassNarrativeDecision.REVISION_REQUESTED) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    const decoded = decodeRevisionComment(review.comment);
    const items = decoded.items ?? decoded.targets?.map((target) => ({ target, comment: decoded.comment, status: NarrativeRevisionStatus.OPEN })) ?? [];
    if (!items[itemIndex]) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    const item = items[itemIndex];
    // A point of the summary, the whole narrative, an event or a photo is the homeroom teacher's; one of a subject, or of a photo in its gallery, is its writers'.
    const homeroomPoint = item.target.scope === "PHOTO" ? !item.target.subject_id : item.target.scope === "SUMMARY" || item.target.scope === "SUMMARY_PART" || item.target.scope === "GENERAL" || item.target.scope === "EVENT";
    const allowed = homeroomPoint
      ? context.homeroom.includes(principal.claims.sub)
      : !!item.target.subject_id && (context.writers.get(item.target.subject_id) ?? []).includes(principal.claims.sub);
    if (!allowed || !principal.user.permissions.includes(Permission.REPORT_WRITE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const fresh = await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative!.id }, select: { id: true, status: true, version: true } });
      const freshReview = await tx.classNarrativeReview.findUniqueOrThrow({ where: { id: review.id }, select: { comment: true } });
      const freshDecoded = decodeRevisionComment(freshReview.comment);
      const freshItems = freshDecoded.items ?? freshDecoded.targets?.map((target) => ({ target, comment: freshDecoded.comment, status: NarrativeRevisionStatus.OPEN })) ?? [];
      const question = request.status === NarrativeRevisionStatus.UNCLEAR ? { text: request.note, by: principal.user.full_name ?? principal.user.email, at: new Date().toISOString() } : undefined;
      const freshUpdatedItems = freshItems.map((entry, index) => (index === itemIndex ? { ...entry, status: request.status, ...(question ? { question } : {}) } : entry));
      const freshEncodedItems = freshDecoded.items ? freshUpdatedItems : freshUpdatedItems.map((entry) => ({ target: entry.target, status: entry.status, ...("question" in entry && entry.question ? { question: entry.question } : {}) }));
      await tx.classNarrativeReview.update({ where: { id: review.id }, data: { comment: encodeRevisionComment(freshDecoded.comment, freshDecoded.targets ?? freshItems.map((entry) => entry.target), freshEncodedItems) } });
      // A point fixed or asked about is answered: once none is open, the narrative goes back to the editor when every section is done.
      if (freshUpdatedItems.every((entry) => entry.status !== NarrativeRevisionStatus.OPEN)) await ClassNarrativeService.submitWhenDone(tx, fresh, context, principal.user.id);
    });
    return true;
  }

  // The unclear points of a narrative still waiting for the editor, leaving out those `replying` answers ("reviewId:index").
  private static async unclearLeft(narrativeId: string, replying: ReadonlySet<string>): Promise<number> {
    const rows = await prismaClient.classNarrativeReview.findMany({ where: { narrative_id: narrativeId, decision: ClassNarrativeDecision.REVISION_REQUESTED }, select: { id: true, comment: true } });
    return rows.reduce((sum, row) => sum + (decodeRevisionComment(row.comment).items ?? []).filter((item, index) => item.status === NarrativeRevisionStatus.UNCLEAR && !replying.has(`${row.id}:${index}`)).length, 0);
  }

  // The editor keeps the words as they are and closes an unclear point, so it is not sent again.
  static async closeRevision(target: NarrativeTarget, reviewId: string, itemIndex: number, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, review_phase: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    if (narrative.status !== ClassNarrativeStatus.EDITOR_REVIEW) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_WAITING);
    const { chain, teachers } = await ReviewChainService.forNarrative(target.classId, target.kind, context.monthKey);
    if (chain.fallback) throw new ResponseError(409, ClassNarrativeErrorMessage.NO_REVIEW_PHASES);
    if (teachers.has(principal.user.id)) throw new ResponseError(403, ClassNarrativeErrorMessage.WRITER_CANNOT_REVIEW);
    const phase = ReviewChainService.current(chain, narrative.review_phase);
    if (ReviewChainService.blocked(chain, phase)) throw new ResponseError(409, ClassNarrativeErrorMessage.NO_REVIEWER_LEFT);
    if (!ReviewChainService.may(chain, phase, principal.user.id, principal.user.permissions)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const review = await tx.classNarrativeReview.findFirst({ where: { id: reviewId, narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, select: { comment: true } });
      const decoded = review ? decodeRevisionComment(review.comment) : null;
      const item = decoded?.items?.[itemIndex];
      if (!decoded?.items || !item) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (item.status !== NarrativeRevisionStatus.UNCLEAR) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_UNCLEAR);
      const closed = { by: principal.user.full_name ?? principal.user.email, at: new Date().toISOString() };
      const items = decoded.items.map((entry, index) => (index === itemIndex ? { ...entry, status: NarrativeRevisionStatus.CLOSED, closed } : entry));
      await tx.classNarrativeReview.update({ where: { id: reviewId }, data: { comment: encodeRevisionComment(decoded.comment, decoded.targets, items) } });
    });
    return true;
  }

  static where(context: Pick<NarrativeContext, "classId" | "kind" | "monthKey">) {
    return { class_id_kind_month: { class_id: context.classId, kind: context.kind, month: context.monthKey } };
  }

  // The class must be one the person can see, and it must have its report; the subjects, the writers and the homeroom teachers are those of now.
  static async context(target: NarrativeTarget, principal: AuthPrincipal): Promise<NarrativeContext> {
    await ClassAccessService.assertActiveClass(target.classId);
    await ClassAccessService.assertCanSee(target.classId, principal);
    if (!isPeriod(target.kind)) {
      await ClassReportService.ensure(target.classId, target.key, principal);
      const context = await StudentReportService.open(target.classId, target.key, principal);
      const reportSections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, scale: true } });
      const homeroomRows = await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true, member_name: true }, orderBy: { member_name: "asc" } });
      const subjectNames = await SubjectScaleService.forReport(target.classId, target.kind, monthStart(target.key));
      const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: target.classId, kind: target.kind, month: monthStart(target.key) } }, select: { id: true } });
      const stored = narrative
        ? (await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, focus: true, objectives: true, objective_levels: true, religion_sections: true, grade_scopes: true, done_at: true, learning_objective_status: true, learning_objective_source: true, writer_person_id: true, subject: { select: { name: true, homeroom_held: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } } }, orderBy: { id: "asc" } })).filter((row) => !emptyLegacySubject(row))
        : [];
      const customPeople = await prismaClient.user.findMany({ where: { central_person_id: { in: stored.flatMap((row) => row.writer_person_id ? [row.writer_person_id] : []) } }, select: { central_person_id: true, full_name: true, email: true } });
      const narrativeScale = await ClassNarrativeService.scaleOf(target.classId, target.kind, monthStart(target.key));
      const grades = await ClassNarrativeService.gradesOf(target.classId);
      const classSubjects = await ClassSubjectService.compose(target.classId);
      const customNames = new Map(customPeople.map((row) => [row.central_person_id, { person_id: row.central_person_id, name: row.full_name ?? row.email }]));
      const writers = new Map(context.writers);
      const names = new Map(context.names);
      for (const row of stored) {
        if (row.writer_person_id) {
          const writer = customNames.get(row.writer_person_id);
          if (writer) {
            writers.set(row.subject_id, [writer.person_id]);
            names.set(row.subject_id, [writer]);
          }
        }
      }
      const storedIds = new Set(stored.map((row) => row.subject_id));
      const sectionRows = [
        ...stored.map((row) => ({ subject_id: row.subject_id, subject: row.subject, grades: classSubjects.find((subject) => subject.subject.id === row.subject_id)?.grades ?? grades, learning_objective_source: row.learning_objective_source ?? ClassNarrativeLearningObjectiveSource.SUBJECT, writer_person_id: row.writer_person_id })),
        ...(classSubjects
          .filter((row) => row.source === ReportSubjectSource.SUBJECT_TEACHER && !storedIds.has(row.subject.id))
          .map((row) => ({ subject_id: row.subject.id, subject: { ...row.subject, homeroom_held: row.homeroom_held, is_religion_subject: row.subject.is_religion_subject ?? false, religion_coverage_mode: row.subject.religion_coverage_mode ?? "ALL", religion_codes: row.subject.religion_codes ?? [] }, grades: row.grades, learning_objective_source: ClassNarrativeLearningObjectiveSource.SUBJECT, writer_person_id: null }))),
      ];
      return {
        kind: target.kind,
        classId: target.classId,
        reportId: context.reportId,
        status: context.status,
        writers,
        names,
        homeroom: context.homeroom,
        homeroomNames: homeroomRows.map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
        sections: sectionRows.map((row) => {
          const source = row.learning_objective_source;
          const original = reportSections.find((section) => section.subject_id === row.subject_id);
          return {
            subject_id: row.subject_id,
            subject_name: row.subject.name,
            grades: row.grades.length > 0 ? row.grades : grades,
            homeroom_held: row.subject.homeroom_held,
            is_religion_subject: row.subject.is_religion_subject,
            religion_coverage_mode: row.subject.religion_coverage_mode,
            religion_codes: row.subject.religion_codes,
            scale: source === ClassNarrativeLearningObjectiveSource.CUSTOM ? null : original?.scale ?? ReportScale.BEGINNER,
            level_names: source === ClassNarrativeLearningObjectiveSource.CUSTOM ? narrativeScale : subjectNames[original?.scale ?? ReportScale.BEGINNER],
            learning_objective_source: source,
            writer_person_id: row.writer_person_id,
          };
        }),
        monthKey: monthStart(target.key),
        semesterId: null,
        period: monthLabel(target.key),
        scale: await ClassNarrativeService.scaleOf(target.classId, target.kind, monthStart(target.key)),
        schedule: (today) => ClassReportDeliveryService.scheduled(target.key, today),
        grades,
      };
    }
    const context = await MidSemesterReportService.context(target.kind as PeriodKind, target.classId, target.key, principal);
    const homeroom = (await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true } })).map((row) => row.member_person_id);
    const writers = new Map(context.activities.map((row) => [row.subject.id, row.writers.map((writer) => writer.person_id)]));
    const grades = await ClassNarrativeService.gradesOf(target.classId);
    const classSubjects = await ClassSubjectService.compose(target.classId);
    return {
      kind: target.kind,
      classId: target.classId,
      reportId: context.reportId,
      status: context.status,
      writers,
      names: new Map(context.activities.map((row) => [row.subject.id, row.writers.map((writer) => ({ person_id: writer.person_id, name: writer.name }))])),
      homeroom,
      homeroomNames: [],
      sections: context.activities.map((row) => ({ subject_id: row.subject.id, subject_name: row.subject.name, grades: classSubjects.find((subject) => subject.subject.id === row.subject.id)?.grades ?? grades, homeroom_held: false, is_religion_subject: row.subject.is_religion_subject ?? false, religion_coverage_mode: row.subject.religion_coverage_mode ?? "ALL", religion_codes: row.subject.religion_codes ?? [], scale: null, level_names: null })),
      monthKey: context.semester.start_date,
      semesterId: context.semester.id,
      period: context.semester.name,
      scale: await ClassNarrativeService.scaleOf(target.classId, target.kind, context.semester.start_date),
      schedule: (today) => ClassReportDeliveryService.scheduledOn(formatIsoDate(context.semester.period_end), today),
      grades,
    };
  }

  private static async gradesOf(classId: string) {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { id: true, name: true } }, additional_grades: { select: { grade: { select: { id: true, name: true } } } } } });
    const rows = [klass.grade, ...klass.additional_grades.map((row) => row.grade)];
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true, grade_id: { in: rows.map((row) => row.id) } }, select: { id: true, grade_id: true } });
    return rows.map((grade) => ({ id: grade.id, name: grade.name, student_ids: students.filter((student) => student.grade_id === grade.id).map((student) => student.id) }));
  }

  // The names of the levels of a narrative: those it was approved with, else the scale of the unit now.
  static async scaleOf(classId: string, kind: ClassReportKind, monthKey: Date): Promise<string[]> {
    const kept = (await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind, month: monthKey } }, select: { scale: true } }))?.scale;
    return Array.isArray(kept) && kept.length > 0 && kept.every((name) => typeof name === "string") ? (kept as string[]) : ReportScaleService.forClass(classId, kind);
  }

  static async load(narrativeId: string) {
    const narrative = await prismaClient.classNarrative.findUniqueOrThrow({ where: { id: narrativeId }, select: { class_id: true, grade_scopes: true } });
    const subjects = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, focus: true, objectives: true, objective_levels: true, religion_sections: true, grade_scopes: true } });
    const groups = await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrativeId }, select: { id: true, subject_id: true, religion_code: true, grade_id: true, is_rest: true, level: true, texts: true } });
    const members = await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrativeId }, select: { group_id: true, student_id: true, subject_id: true } });
    // Everyone in the class and everyone a group names: a student only the group of the rest reaches is in no member row.
    const students = await prismaClient.student.findMany({ where: { OR: [{ class_id: narrative.class_id }, { id: { in: members.map((member) => member.student_id) } }] }, select: { id: true, religion_code: true, grade_id: true } });
    return { grade_scopes: narrative.grade_scopes, subjects, groups, members, students };
  }

  // The words of the student as the tokens of a text name them.
  static async valuesOf(studentId: string, period: string): Promise<TokenValues> {
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { full_name: true } });
    const meta = await reportSheetMeta(prismaClient, studentId);
    return tokenValues({ full_name: student.full_name, class_label: meta.class_label }, await reportPeople(prismaClient, studentId), period);
  }

  // The group that reaches the student: the one that names the student, else the group of the rest, else none. `subjectId` is null for the homeroom summary.
  private static groupOf(data: Awaited<ReturnType<typeof ClassNarrativeService.load>>, subjectId: string | null, studentId: string) {
    const student = data.students.find((row) => row.id === studentId);
    const subject = data.subjects.find((row) => row.subject_id === subjectId);
    const gradeId = student?.grade_id ?? null;
    const scopedGrade = gradeId && (subjectId === null
      ? data.groups.some((group) => group.subject_id === null && group.grade_id === gradeId)
      : jsonObject(subject?.grade_scopes)[gradeId] !== undefined) ? gradeId : null;
    const religion = subjectId !== null && subject && subject.religion_sections && typeof subject.religion_sections === "object" && Object.keys(subject.religion_sections as object).length > 0 ? (student?.religion_code ?? null) : null;
    const own = data.members.find((member) => member.subject_id === subjectId && member.student_id === studentId && data.groups.find((group) => group.id === member.group_id)?.grade_id === scopedGrade && data.groups.find((group) => group.id === member.group_id)?.religion_code === religion);
    return own ? data.groups.find((row) => row.id === own.group_id && row.religion_code === religion) : data.groups.find((row) => row.subject_id === subjectId && row.grade_id === scopedGrade && row.religion_code === religion && row.is_rest);
  }

  // What the narrative gives a student, with the tokens put in. `perSubject` is the words of each activity of a Mid Semester or Semester report; `summary` the
  // highlights and the parts of the homeroom teacher of a monthly report; `levels` the level of the student at each objective, by subject (a student an objective
  // does not assess has none at it).
  static resolve(data: Awaited<ReturnType<typeof ClassNarrativeService.load>>, studentId: string, values: TokenValues) {
    const fill = (texts: Texts) => {
      const filled: Texts = {};
      for (const [part, text] of Object.entries(texts)) if (text) filled[part as NarrativePart] = fillTokens(text, values);
      return filled;
    };
    const perSubject = new Map<string, Texts>();
    for (const subject of data.subjects) {
      const group = ClassNarrativeService.groupOf(data, subject.subject_id, studentId);
      if (group) perSubject.set(subject.subject_id, fill(group.texts as Texts));
    }
    const summaryGroup = ClassNarrativeService.groupOf(data, null, studentId);
    const summary: Texts = summaryGroup ? fill(summaryGroup.texts as Texts) : {};
    const levels = new Map<string, Record<string, number>>();
    const objectivesBySubject = new Map<string, ReportObjective[]>();
    const focusBySubject = new Map<string, string>();
    const student = data.students.find((row) => row.id === studentId);
    for (const subject of data.subjects) {
      const religion = student?.religion_code;
      const religionSections = jsonObject(subject.religion_sections);
      const scoped = religion && Object.keys(religionSections).length > 0 ? religionSection(religionSections[religion]) : null;
      const gradeScope = student?.grade_id && jsonObject(subject.grade_scopes)[student.grade_id] !== undefined ? gradeSubjectScope(jsonObject(subject.grade_scopes)[student.grade_id], { focus: "", objectives: subject.objectives as unknown as ReportObjective[], objective_levels: subject.objective_levels as Record<string, Record<string, number>>, version: 0, done: false, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null }) : null;
      const objectives = scoped?.objectives ?? gradeScope?.objectives ?? subject.objectives as unknown as ReportObjective[];
      const byObjective = scoped?.objective_levels ?? gradeScope?.objective_levels ?? subject.objective_levels as Record<string, Record<string, number>>;
      focusBySubject.set(subject.subject_id, scoped?.focus ?? gradeScope?.focus ?? subject.focus);
      objectivesBySubject.set(subject.subject_id, objectives);
      const own: Record<string, number> = {};
      for (const objective of objectives) {
        const level = byObjective[objective.id]?.[studentId];
        if (level !== undefined && level >= 1) own[objective.id] = level;
      }
      levels.set(subject.subject_id, own);
    }
    return { perSubject, summary, levels, objectives: objectivesBySubject, focus: focusBySubject };
  }

  // The current narrative projected onto one student's report, without applying or locking anything.
  // Staff use this while the narrative is still in review; the guardian portal never calls this projection.
  static async previewStudent(narrativeId: string, studentId: string, period: string, focusGeneral: string) {
    const data = await ClassNarrativeService.load(narrativeId);
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { religion_code: true, grade_id: true } });
    const values = await ClassNarrativeService.valuesOf(studentId, period);
    const resolved = ClassNarrativeService.resolve(data, studentId, values);
    const objectives = data.subjects.map((subject) => {
      const religionSections = jsonObject(subject.religion_sections);
      const scoped = student.religion_code && Object.keys(religionSections).length > 0
        ? religionSection(religionSections[student.religion_code])
        : null;
      const gradeScope = student.grade_id && jsonObject(subject.grade_scopes)[student.grade_id] !== undefined ? gradeSubjectScope(jsonObject(subject.grade_scopes)[student.grade_id], { focus: "", objectives: subject.objectives as unknown as ReportObjective[], objective_levels: subject.objective_levels as Record<string, Record<string, number>>, version: 0, done: false, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING, learning_objective_reason: null }) : null;
      return { subject_id: subject.subject_id, objectives: scoped?.objectives ?? gradeScope?.objectives ?? subject.objectives as unknown as ReportObjective[] };
    });
    const gradeFocus = student.grade_id ? jsonObject(jsonObject(data.grade_scopes)[student.grade_id]).focus_general : undefined;
    const events = await prismaClient.classNarrativeEvent.findMany({ where: { narrative_id: narrativeId }, orderBy: { position: "asc" }, select: { id: true, title: true, text: true } });
    return {
      focus_general: fillTokens(typeof gradeFocus === "string" ? gradeFocus : focusGeneral, values),
      summary: resolved.summary,
      perSubject: resolved.perSubject,
      focus: resolved.focus,
      levels: Object.fromEntries([...resolved.levels].map(([subjectId, marked]) => [subjectId, marked] as const)),
      objectives,
      events: events.map((event) => ({ ...event, text: fillTokens(event.text, values) })),
    };
  }

  // The students a written religion subject covers whose religion is not done.
  static async religionGaps(narrativeId: string, context: NarrativeContext): Promise<ClassNarrativeResponse["religion_gaps"]> {
    const sections = context.sections.filter((section) => section.is_religion_subject);
    if (sections.length === 0) return [];
    const rows = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId, subject_id: { in: sections.map((section) => section.subject_id) } }, select: { subject_id: true, religion_sections: true } });
    const students = await prismaClient.student.findMany({ where: { class_id: context.classId, is_active: true, religion_code: { not: null } }, select: { id: true, full_name: true, religion_code: true, religion_other_name: true }, orderBy: { full_name: "asc" } });
    return sections.flatMap((section) => {
      const written = jsonObject(rows.find((row) => row.subject_id === section.subject_id)?.religion_sections);
      if (Object.keys(written).length === 0) return [];
      return religionScopes(section, students)
        .filter((scope) => !religionSection(written[scope.code]).done)
        .flatMap((scope) => scope.student_ids.map((id) => ({ student_id: id, student_name: students.find((student) => student.id === id)!.full_name, section: section.subject_name, religion: scope.name })));
    });
  }

  // The words of the narrative a student has nothing for once filled in, by part; a part written for the student on its own does not count.
  static async tokenGaps(narrativeId: string, context: NarrativeContext): Promise<ClassNarrativeResponse["token_gaps"]> {
    const data = await ClassNarrativeService.load(narrativeId);
    const students = await prismaClient.student.findMany({ where: { class_id: context.classId, is_active: true }, select: { id: true, full_name: true }, orderBy: { full_name: "asc" } });
    const period = isPeriod(context.kind);
    const events = period ? await prismaClient.classNarrativeEvent.findMany({ where: { narrative_id: narrativeId }, orderBy: { position: "asc" }, select: { title: true, text: true } }) : [];
    const edits = await prismaClient.classReportCustomEdit.findMany({ where: { student_report: { report_id: context.reportId } }, select: { subject_key: true, field: true, student_report: { select: { student_id: true } } } });
    const names = new Map(context.sections.map((row) => [row.subject_id, row.subject_name]));
    const gaps: ClassNarrativeResponse["token_gaps"] = [];
    for (const student of students) {
      const values = await ClassNarrativeService.valuesOf(student.id, context.period);
      const resolved = ClassNarrativeService.resolve(data, student.id, values);
      const add = (section: string, key: string, texts: Texts) => {
        for (const [part, text] of Object.entries(texts)) {
          if (!text || edits.some((edit) => edit.student_report.student_id === student.id && edit.subject_key === key && edit.field === part)) continue;
          for (const token of leftTokens(text)) gaps.push({ student_id: student.id, student_name: student.full_name, section, token });
        }
      };
      if (period) for (const [subjectId, texts] of resolved.perSubject) add(names.get(subjectId) ?? "", subjectId, texts);
      else add(SUMMARY_SECTION, "", resolved.summary);
      for (const event of events) for (const token of leftTokens(fillTokens(event.text, values))) gaps.push({ student_id: student.id, student_name: student.full_name, section: event.title, token });
    }
    return gaps;
  }

  // Into the report of every student of the class; a part written for the student on its own stays.
  private static async apply(narrativeId: string, context: NarrativeContext, userId: string): Promise<NarrativeApplyResponse> {
    const data = await ClassNarrativeService.load(narrativeId);
    const students = await prismaClient.student.findMany({ where: { class_id: context.classId, is_active: true }, select: { id: true } });
    const result: NarrativeApplyResponse = { written: 0, kept: 0, too_long: 0 };
    await ClassNarrativeService.applyFocus(narrativeId, context.reportId, userId, isPeriod(context.kind));
    if (!isPeriod(context.kind)) await ClassNarrativeService.applyGeneralFocus(narrativeId, context.reportId);
    const events = isPeriod(context.kind) ? await prismaClient.classNarrativeEvent.findMany({ where: { narrative_id: narrativeId }, orderBy: { position: "asc" }, select: { id: true, title: true, text: true } }) : [];
    for (const student of students) {
      const values = await ClassNarrativeService.valuesOf(student.id, context.period);
      const resolved = ClassNarrativeService.resolve(data, student.id, values);
      const filled = events.map((event, position) => ({ event_id: event.id, title: event.title, text: fillTokens(event.text, values), position }));
      const done = isPeriod(context.kind) ? await ClassNarrativeService.applyPeriodStudent(context.reportId, student.id, resolved.perSubject, resolved.focus, userId, filled) : await ClassNarrativeService.applyStudent(context.reportId, student.id, resolved.summary, resolved.levels, resolved.objectives, userId);
      result.written += done.written;
      result.kept += done.kept;
      result.too_long += done.tooLong;
    }
    return result;
  }

  // What each subject said it taught becomes the learning focus and the learning objectives of the subject in the report; a subject that wrote none keeps the ones it has.
  // A month takes only the objectives: its learning focus is the one text of the summary.
  private static async applyFocus(narrativeId: string, reportId: string, userId: string, withFocus: boolean) {
    const rows = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, focus: true, objectives: true } });
    for (const row of rows) {
      const objectives = row.objectives as unknown as ReportObjective[];
      const data = { ...(!withFocus || row.focus.trim() === "" ? {} : { focus: row.focus }), ...(objectives.length === 0 ? {} : { objectives }) };
      if (Object.keys(data).length === 0) continue;
      await prismaClient.classReportSubject.updateMany({ where: { report_id: reportId, subject_id: row.subject_id }, data: { ...data, version: { increment: 1 }, updated_by_id: userId } });
    }
  }

  // The general focus of the month into the report; one that was not written leaves the report's as it is.
  private static async applyGeneralFocus(narrativeId: string, reportId: string) {
    const row = await prismaClient.classNarrative.findUniqueOrThrow({ where: { id: narrativeId }, select: { focus_general: true } });
    if (row.focus_general.trim() === "") return;
    await prismaClient.classReport.update({ where: { id: reportId }, data: { focus_general: row.focus_general } });
  }

  // The events are kept in the report as they are now, in place of the ones kept before.
  private static async applyPeriodStudent(reportId: string, studentId: string, perSubject: Map<string, Texts>, focusBySubject: Map<string, string>, userId: string, events: { event_id: string; title: string; text: string; position: number }[]) {
    return serializable(async (tx) => {
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const custom = await tx.classReportCustomEdit.findMany({ where: { student_report_id: row.id }, select: { subject_key: true, field: true } });
      const out = { written: 0, kept: 0, tooLong: 0 };
      await tx.studentReportEvent.deleteMany({ where: { student_report_id: row.id } });
      if (events.length > 0) await tx.studentReportEvent.createMany({ data: events.map((event) => ({ ...event, student_report_id: row.id })) });
      const subjectIds = new Set([...perSubject.keys(), ...focusBySubject.keys()]);
      for (const subjectId of subjectIds) {
        const texts = perSubject.get(subjectId) ?? {};
        const focus = focusBySubject.get(subjectId) ?? "";
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, texts: true, focus: true } });
        const merged = { accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", ...((current?.texts ?? {}) as Record<string, string>) };
        let changed = 0;
        for (const part of PERIOD_PARTS) {
          const text = texts[part];
          if (text === undefined) continue;
          if (custom.some((edit) => edit.subject_key === subjectId && edit.field === part)) out.kept += 1;
          else if (text.length > partMax(part)) out.tooLong += 1;
          else {
            merged[part] = text;
            changed += 1;
          }
        }
        const focusChanged = current?.focus !== focus;
        if (changed === 0 && !focusChanged) continue;
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { ...(changed > 0 ? { texts: merged } : {}), ...(focusChanged ? { focus } : {}), version: { increment: 1 }, updated_by_id: userId } });
        else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts: merged, focus, version: 1, updated_by_id: userId } });
        out.written += changed;
      }
      return out;
    });
  }

  // The highlights and the parts of the homeroom teacher, and the level at each objective, into the report of one student. The levels are the ones of the
  // narrative (a student not assessed at an objective has none); a part written for the student on its own stays.
  private static async applyStudent(reportId: string, studentId: string, summary: Texts, levels: Map<string, Record<string, number>>, objectives: Map<string, ReportObjective[]>, userId: string) {
    return serializable(async (tx) => {
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const custom = await tx.classReportCustomEdit.findMany({ where: { student_report_id: row.id }, select: { subject_key: true, field: true } });
      const out = { written: 0, kept: 0, tooLong: 0 };
      const own: Record<string, string> = {};
      for (const part of SUMMARY_PARTS) {
        const text = summary[part];
        if (text === undefined) continue;
        if (custom.some((edit) => edit.subject_key === "" && edit.field === part)) out.kept += 1;
        else if (text.length > partMax(part)) out.tooLong += 1;
        else {
          own[part] = text;
          out.written += 1;
        }
      }
      if (Object.keys(own).length > 0) await tx.studentReport.update({ where: { id: row.id }, data: { ...own, version: { increment: 1 }, updated_by_id: userId } });
      for (const [subjectId, marked] of levels) {
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true } });
        const objectiveSnapshot = objectives.get(subjectId) ?? [];
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { objectives: objectiveSnapshot, levels: marked, version: { increment: 1 }, updated_by_id: userId } });
        else if (Object.keys(marked).length > 0 || objectiveSnapshot.length > 0) await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: "", objectives: objectiveSnapshot, levels: marked, version: 1, updated_by_id: userId } });
      }
      return out;
    });
  }
}
