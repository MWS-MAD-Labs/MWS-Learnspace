import { doneProblems, monthlyCounts, summaryProblems } from "./class-narrative-done";
import { ReportFinalCheckService } from "./report-final-check-service";
import { SubjectScaleService } from "./subject-scale-service";
import { ReportScaleService } from "./report-scale-service";
import { progressOf, sectionsOf, seesAll, seesSummary, visibleSections, type NarrativeViewer } from "./class-narrative-visibility";
import type { ReportObjective } from "../model/class-report-model";
import { ClassReportCommand, ClassReportErrorMessage, ClassReportStatus, EDITABLE_STATUSES, type PeriodKind } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativeDoneProblem, NarrativePart, NarrativeRevisionStatus, SUMMARY_SECTION } from "../constants/class-narrative";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeDecision, ClassNarrativeStatus, ClassReportDecision, ClassReportKind, Prisma, type ReportScale, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse, NarrativeEventResponse, NarrativeGroupResponse, NarrativeReviewResponse, NarrativeReviewTarget, NarrativeRevisionItem, NarrativeRevisionQuestion, NarrativeSummaryResponse, ReviewPhaseResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { formatIsoDate, todayIn } from "../utils/date";
import { fillTokens, leftTokens, monthLabel, tokenValues, type TokenValues } from "../utils/narrative-tokens";
import { serializable } from "../utils/iep-transaction";
import type { DecideNarrativeRequest, ReturnNarrativeRequest, SaveNarrativeSubjectRequest, SaveNarrativeSummaryRequest } from "../validation/class-narrative-validation";
import { ClassReportService } from "./class-report-service";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { ClassReportPhotoService } from "./class-report-photo-service";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";
import { StudentReportService } from "./student-report-service";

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

// Which narrative: of a month for the monthly report, of a semester for the Mid Semester and the Semester report.
export type NarrativeTarget = { kind: ClassReportKind; classId: string; key: string };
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
  sections: { subject_id: string; subject_name: string; homeroom_held: boolean; by_religion: boolean; scale: ReportScale | null; level_names: string[] | null }[];
  monthKey: Date;
  semesterId: string | null;
  period: string;
  // The names of the levels of the unit for this kind of report, lowest first.
  scale: string[];
  schedule: (today: string) => object;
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
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, review_phase: true, summary_version: true, summary_done_at: true, focus_general: true } });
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
    const checking = report !== null && (report.status === ClassReportStatus.APPROVED || narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW);
    const photos = checking && !isPeriod(context.kind) ? await ClassNarrativeService.photosOf(report.id, target.classId) : null;
    const checks = checking ? await ReportFinalCheckService.of(report.id) : null;
    const stored = narrative ? await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, focus: true, objectives: true, objective_levels: true, version: true, done_at: true } }) : [];
    // A subject added by Central after submission must be written before review can continue. This also repairs narratives made when a pillar incorrectly bypassed Narrative.
    const addedRequired = narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW && context.sections.some((section) => (context.writers.get(section.subject_id) ?? []).length > 0 && !stored.some((row) => row.subject_id === section.subject_id));
    if (narrative && addedRequired) {
      await serializable(async (tx) => {
        await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 } } });
        await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      });
      return ClassNarrativeService.get(target, principal);
    }
    const groups = narrative ? await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id }, orderBy: { level: "asc" }, select: { id: true, subject_id: true, level: true, is_rest: true, texts: true } }) : [];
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
      const resubmitted = await serializable(async (tx) => ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id));
      if (resubmitted) return ClassNarrativeService.get(target, principal);
    }
    const revisionTargets = revision?.items ? revision.items.filter((item) => item.status === NarrativeRevisionStatus.OPEN).map((item) => item.target) : revision?.targets ?? [];
    const legacyRevision = status === ClassNarrativeStatus.REVISION_REQUESTED && latestRevision !== null && revisionTargets.length === 0;
    const subjectNeedsRevision = (subjectId: string) => status !== ClassNarrativeStatus.REVISION_REQUESTED || legacyRevision || revisionTargets.some((target) => (target.scope === "SUBJECT" || target.scope === "SUBJECT_PART") && target.subject_id === subjectId);
    const summaryNeedsRevision = status !== ClassNarrativeStatus.REVISION_REQUESTED || legacyRevision || revisionTargets.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY" || target.scope === "SUMMARY_PART");
    const revisionSummaryParts = status === ClassNarrativeStatus.REVISION_REQUESTED
      ? revisionTargets.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY")
        ? [...SUMMARY_PARTS]
        : [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.part).map((target) => target.part!))]
      : [];
    const revisionSummaryLevels = status === ClassNarrativeStatus.REVISION_REQUESTED
      ? revisionTargets.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY")
        ? groups.filter((group) => group.subject_id === null).map((group) => ({ level: group.level, parts: [...SUMMARY_PARTS] }))
        : [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.level !== undefined).map((target) => target.level!))].map((level) => ({ level, parts: [...new Set(revisionTargets.filter((target) => target.scope === "SUMMARY_PART" && target.level === level && target.part).map((target) => target.part!))] }))
      : [];
    const permissions = principal.user.permissions;
    const subjects = context.sections.map((section) => {
      const own = stored.find((row) => row.subject_id === section.subject_id);
      return {
        subject_id: section.subject_id,
        subject_name: section.subject_name,
        homeroom_held: section.homeroom_held,
        by_religion: section.by_religion,
        scale: section.scale,
        level_names: section.level_names,
        focus: own?.focus ?? "",
        objectives: (own?.objectives ?? []) as unknown as ReportObjective[],
        objective_levels: (own?.objective_levels ?? {}) as Record<string, Record<string, number>>,
        version: own?.version ?? 0,
        done: own?.done_at != null,
        can_reopen: own?.done_at != null && (pullable || (writable && subjectNeedsRevision(section.subject_id))) && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        has_writer: (context.writers.get(section.subject_id) ?? []).length > 0,
        writers: context.names.get(section.subject_id) ?? [],
        can_write: writable && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        groups: groups
          .filter((group) => group.subject_id === section.subject_id)
          .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id).map((member) => member.student_id), texts: group.texts as Texts })),
      };
    });
    const summaryDone = narrative?.summary_done_at != null;
    const homeroomWrites = permissions.includes(Permission.REPORT_WRITE) && context.homeroom.includes(principal.claims.sub);
    const summary: NarrativeSummaryResponse | null = isPeriod(context.kind)
      ? null
      : {
          version: narrative?.summary_version ?? 0,
          focus_general: narrative?.focus_general ?? "",
          done: summaryDone && revisionSummaryParts.length === 0,
          revision_parts: revisionSummaryParts,
          revision_levels: revisionSummaryLevels,
          can_reopen: summaryDone && (pullable || (writable && summaryNeedsRevision)) && homeroomWrites,
          has_writer: context.homeroom.length > 0,
          writers: context.homeroomNames,
          can_write: writable && homeroomWrites,
          groups: groups
            .filter((group) => group.subject_id === null)
            .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id).map((member) => member.student_id), texts: group.texts as Texts })),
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
    return {
      status,
      version: narrative?.version ?? 0,
      scale: context.scale,
      summary: summary && seesSummary(viewer) ? summary : null,
      sees_all: seesAll(viewer),
      progress: progressOf(subjects, summary, events),
      sections: sectionsOf(subjects, summary, events),
      token_gaps: canDecide && narrative ? (await ClassNarrativeService.tokenGaps(narrative.id, context)).slice(0, LIMITS.NARRATIVE_TOKEN_GAPS_MAX) : [],
      subjects: visibleSections(subjects, context.writers, viewer),
      events,
      can_add_event: homeroomPeriod && writable && events.length < LIMITS.NARRATIVE_EVENTS_MAX,
      can_decide: canDecide,
      // A reviewer who teaches the class: another reviewer decides.
      teaches_class: holding !== null && teaches && ReviewChainService.isReviewer(full, principal.user.id, permissions),
      can_return: status === ClassNarrativeStatus.APPROVED && ClassNarrativeService.mayReturn(chain, principal),
      // Blocked: nobody decides on it, as the unit has no phases for this report or every reviewer of the phase teaches the class.
      review: { phases: ClassNarrativeService.reviewPhases(chain, holding, approved), phase: holding, blocked: ReviewChainService.blocked(chain, holding) },
      delivery: report ? { state: report.delivery_state, send_on: report.send_on ? formatIsoDate(report.send_on) : null, note: report.delivery_note, photos, checks } : null,
    };
  }

  // What one subject writes: its focus and its groups. Whoever writes the subject may; what was there is replaced, and a stale version is refused.
  static async saveSubject(target: NarrativeTarget, subjectId: string, request: SaveNarrativeSubjectRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (isPeriod(context.kind) && request.objectives.length > 0) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
    const given = request.objectives.flatMap((objective) => (objective.id === undefined ? [] : [objective.id]));
    if (new Set(given).size !== given.length) throw new ResponseError(400, ClassReportErrorMessage.OBJECTIVE_REPEATED);
    const objectives: ReportObjective[] = request.objectives.map((objective) => ({ id: objective.id ?? crypto.randomUUID(), text: objective.text, ...(objective.religion ? { religion: objective.religion } : {}) }));
    if (section.by_religion && request.objectives.some((objective) => !objective.religion)) throw new ResponseError(400, ClassNarrativeErrorMessage.OBJECTIVE_RELIGION_NEEDED);
    if (!section.by_religion && request.objectives.some((objective) => objective.religion)) throw new ResponseError(400, ClassNarrativeErrorMessage.OBJECTIVE_RELIGION_NOT_HERE);
    const perReligion = Map.groupBy(request.objectives, (objective) => objective.religion ?? "");
    if ([...perReligion.values()].some((rows) => rows.length > LIMITS.REPORT_OBJECTIVES_MAX)) throw new ResponseError(400, ClassNarrativeErrorMessage.OBJECTIVES_OF_RELIGION_MAX);
    const allowed = partsFor(context.kind);
    if (!isPeriod(context.kind) && request.groups.length > 0) throw new ResponseError(400, ClassNarrativeErrorMessage.GROUPS_NOT_FOR_MONTH);
    if (request.groups.some((group) => Object.keys(group.texts).some((part) => !allowed.includes(part as NarrativePart)))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    if (request.groups.some((group) => group.level > context.scale.length)) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_NOT_IN_SCALE);
    const named = request.groups.flatMap((group) => group.student_ids);
    const found = await prismaClient.student.count({ where: { id: { in: named }, class_id: target.classId, is_active: true } });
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
    if (section.by_religion && levelled.size > 0) {
      const religionOf = new Map((await prismaClient.student.findMany({ where: { id: { in: [...levelled] } }, select: { id: true, religion: true } })).map((row) => [row.id, row.religion]));
      if (request.objectives.some((objective) => Object.keys(objective.levels).some((studentId) => religionOf.has(studentId) && religionOf.get(studentId) !== objective.religion))) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_OTHER_RELIGION);
    }
    if (levelled.size > 0 && (await prismaClient.student.count({ where: { id: { in: [...levelled] }, class_id: target.classId, is_active: true } })) !== levelled.size) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_STUDENT_UNKNOWN);
    // A month has one learning focus, written by the homeroom teacher in the summary: what a subject sends for it is not kept.
    const focus = isPeriod(context.kind) ? request.focus : "";
    await serializable(async (tx) => {
      const where = ClassNarrativeService.where(context);
      const narrative =
        (await tx.classNarrative.findUnique({ where, select: { id: true, status: true } })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const current = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, version: true, done_at: true } });
      if ((current?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current?.done_at) throw new ResponseError(409, ClassNarrativeErrorMessage.SUBJECT_DONE);
      if (current) await tx.classNarrativeSubject.update({ where: { id: current.id }, data: { focus, objectives, objective_levels: objectiveLevels, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.classNarrativeSubject.create({ data: { narrative_id: narrative.id, subject_id: subjectId, focus, objectives, objective_levels: objectiveLevels, version: 1, updated_by_id: principal.user.id } });
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId } });
      for (const group of request.groups) {
        const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: subjectId, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
        if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: subjectId, student_id: studentId })) });
      }
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The writer says the subject is finished. When every subject that has a writer is, the narrative goes to the editor by itself.
  static async markDone(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      if (latestRevision && revisionItems(latestRevision.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && (item.target.scope === "SUBJECT" || item.target.scope === "SUBJECT_PART") && item.target.subject_id === subjectId)) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      const own = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true } });
      if (!own) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      // Saving is free while it is a draft; marking as done needs the subject to be complete.
      const stored = await tx.classNarrativeSubject.findUniqueOrThrow({ where: { id: own.id }, select: { focus: true, objectives: true, objective_levels: true } });
      const students = await tx.student.findMany({ where: { class_id: context.classId, is_active: true }, select: { id: true, religion: true } });
      const objectives = stored.objectives as unknown as ReportObjective[];
      const levels = stored.objective_levels as Record<string, Record<string, number>>;
      // Every student has a level (or is marked as not assessed) at every objective that assesses them.
      const counts = monthlyCounts(objectives, levels, students, !isPeriod(context.kind) && (context.sections.find((row) => row.subject_id === subjectId)?.by_religion ?? false));
      const groups = await tx.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { level: true, is_rest: true, texts: true } });
      const members = await tx.classNarrativeMember.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { student_id: true } });
      const ids = new Set(students.map((student) => student.id));
      const named = members.filter((member) => ids.has(member.student_id)).length;
      const problems = doneProblems({ monthly: !isPeriod(context.kind), focus: stored.focus, ...counts, parts: partsFor(context.kind), groups: groups.map((group) => ({ level: group.level, is_rest: group.is_rest, texts: group.texts as Record<string, string | undefined> })), students: students.length, named, scale: context.scale.length, subjects: context.sections.map((row) => row.subject_name) });
      if (problems.length > 0) throw new ResponseError(409, problems.includes(NarrativeDoneProblem.UNKNOWN_TOKEN) ? ClassNarrativeErrorMessage.UNKNOWN_TOKEN : ClassNarrativeErrorMessage.NOT_READY);
      await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { done_at: new Date() } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id);
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The phases with who approved: all of those before the one that holds the narrative, those of the held one that did, none after it.
  private static reviewPhases(chain: ReviewChain, holding: number | null, approved: ReadonlySet<string>): ReviewPhaseResponse[] {
    const phases = chain.fallback ? [{ position: 0, name: null, reviewers: [] }] : chain.phases;
    return phases.map((phase) => ({ position: phase.position, name: phase.name ?? null, reviewers: phase.reviewers.map((reviewer) => ({ ...reviewer, approved: holding === null ? false : phase.position < holding || (phase.position === holding && approved.has(reviewer.id)) })) }));
  }

  // The narrative goes to the editor by itself once every subject that has a writer is done, and, for a monthly one with a homeroom teacher, the homeroom summary too.
  static async submitWhenDone(tx: Tx, narrative: { id: string; version: number }, context: NarrativeContext, userId: string): Promise<boolean> {
    const rows = await tx.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, done_at: true } });
    const done = new Set(rows.filter((row) => row.done_at !== null).map((row) => row.subject_id));
    const needed = context.sections.filter((section) => (context.writers.get(section.subject_id) ?? []).length > 0);
    const summary = isPeriod(context.kind) || context.homeroom.length === 0 ? true : (await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { summary_done_at: true } })).summary_done_at !== null;
    if (needed.some((section) => !done.has(section.subject_id)) || !summary) return false;
    // Every event of a Mid Semester or Semester narrative is done too.
    if ((await tx.classNarrativeEvent.count({ where: { narrative_id: narrative.id, done_at: null } })) > 0) return false;
    const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
    if (latestRevision && decodeRevisionComment(latestRevision.comment).items?.some((item) => item.status === NarrativeRevisionStatus.OPEN)) return false;
    // With no one to write anything there is nothing to send.
    if (needed.length === 0 && (isPeriod(context.kind) || context.homeroom.length === 0)) return false;
    await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.EDITOR_REVIEW, review_phase: 0, version: { increment: 1 } } });
    await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
    await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.SUBMITTED, narrative_version: narrative.version + 1, actor_id: userId } });
    return true;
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
    if (request.groups.some((group) => Object.keys(group.texts).some((part) => !(SUMMARY_PARTS as readonly NarrativePart[]).includes(part as NarrativePart)))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    if (request.groups.some((group) => group.level > context.scale.length)) throw new ResponseError(400, ClassNarrativeErrorMessage.LEVEL_NOT_IN_SCALE);
    if (!context.scale.every((_, index) => request.groups.some((group) => group.level === index + 1))) throw new ResponseError(400, ClassNarrativeErrorMessage.SUMMARY_LEVELS_REQUIRED);
    const named = request.groups.flatMap((group) => group.student_ids);
    if ((await prismaClient.student.count({ where: { id: { in: named }, class_id: target.classId, is_active: true } })) !== named.length) throw new ResponseError(400, ClassNarrativeErrorMessage.UNKNOWN_STUDENT);
    await serializable(async (tx) => {
      const narrative =
        (await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, summary_version: true, summary_done_at: true } })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select: { id: true, status: true, summary_version: true, summary_done_at: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      if (narrative.summary_version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (narrative.summary_done_at) {
        const revision = narrative.status === ClassNarrativeStatus.REVISION_REQUESTED
          ? await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } })
          : null;
        const targetedPart = revision && (decodeRevisionComment(revision.comment).targets ?? []).some((target) => target.scope === "SUMMARY_PART");
        if (!targetedPart) throw new ResponseError(409, ClassNarrativeErrorMessage.SUMMARY_DONE);
      }
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: null } });
      for (const group of request.groups) {
        const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: null, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
        if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: null, student_id: studentId })) });
      }
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { summary_version: { increment: 1 }, focus_general: request.focus_general } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  static async markSummaryDone(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.homeroomContext(target, principal);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true, summary_version: true, focus_general: true } });
      if (!narrative || narrative.summary_version === 0) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const latestRevision = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      if (latestRevision && revisionItems(latestRevision.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && (item.target.scope === "GENERAL" || item.target.scope === "SUMMARY" || item.target.scope === "SUMMARY_PART"))) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      const groups = await tx.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id, subject_id: null }, select: { id: true, level: true, is_rest: true, texts: true } });
      const members = await tx.classNarrativeMember.findMany({ where: { narrative_id: narrative.id, subject_id: null }, select: { group_id: true, student_id: true } });
      const students = await tx.student.findMany({ where: { class_id: context.classId, is_active: true }, select: { id: true } });
      const ids = new Set(students.map((student) => student.id));
      const problems = summaryProblems({ focus_general: narrative.focus_general, parts: SUMMARY_PARTS, levels: groups.map((group) => group.level), groups: groups.map((group) => ({ level: group.level, is_rest: group.is_rest, member_count: members.filter((member) => member.group_id === group.id && ids.has(member.student_id)).length, texts: group.texts as Record<string, string | undefined> })), students: students.length, named: members.filter((member) => ids.has(member.student_id)).length, scale: context.scale.length, subjects: context.sections.map((row) => row.subject_name) });
      if (problems.length > 0) throw new ResponseError(409, problems.includes(NarrativeDoneProblem.UNKNOWN_TOKEN) ? ClassNarrativeErrorMessage.UNKNOWN_TOKEN : ClassNarrativeErrorMessage.NOT_READY);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { summary_done_at: new Date() } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id);
    });
    return ClassNarrativeService.get(target, principal);
  }

  private static async photosOf(reportId: string, classId: string) {
    const total = await prismaClient.student.count({ where: { class_id: classId, is_active: true } });
    const missing = (await ClassReportPhotoService.studentsWithoutPhoto(reportId)).length;
    return { have: total - missing, total };
  }

  static async reopenSummary(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.homeroomContext(target, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { summary_done_at: null } });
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
  static async reopen(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, data: { done_at: null } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  private static async writerContext(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    if (!context.sections.some((row) => row.subject_id === subjectId)) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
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
    // A word of the text a student has nothing for would reach the guardians as it is written.
    if (approve && (await ClassNarrativeService.tokenGaps(narrative.id, context)).length > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.TOKENS_MISSING);
    // The photos are the audit before the last phase, the sign-off: earlier phases review the words only.
    if (approve && last && (await ReportFinalCheckService.short(context.reportId))) throw new ResponseError(409, isPeriod(context.kind) ? ClassNarrativeErrorMessage.PERIOD_PHOTOS_MISSING : ClassNarrativeErrorMessage.PHOTOS_MISSING);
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
      // Sent back, every subject is open to write again.
      if (!approve) {
        const targets = request.targets ?? (request.target ? [request.target] : []);
        const subjectIds = [...new Set(targets.filter((target) => target.scope === "SUBJECT" || target.scope === "SUBJECT_PART").map((target) => target.subject_id).filter((id): id is string => id !== undefined))];
        const resetSummary = targets.length === 0 || targets.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY");
        if (subjectIds.length === 0 && targets.length === 0) await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
        else if (subjectIds.length > 0) await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, subject_id: { in: subjectIds } }, data: { done_at: null } });
        if (resetSummary) await tx.classNarrative.update({ where: { id: narrative.id }, data: { summary_done_at: null } });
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

  // An approved narrative back to its writers, with the reason: every part open again, the levels of the unit again, the report a draft and its sending called
  // off. What the guardians already have stays theirs until the report is approved and sent again.
  static async returnToDraft(target: NarrativeTarget, request: ReturnNarrativeRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    if (!ClassNarrativeService.mayReturn(await ReviewChainService.forClass(target.classId, target.kind, context.monthKey), principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (narrative.status !== ClassNarrativeStatus.APPROVED) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_APPROVED);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 }, scale: Prisma.DbNull, subject_scales: Prisma.DbNull, summary_done_at: null } });
      await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
      await tx.classNarrativeEvent.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
      await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.RETURNED_TO_DRAFT, comment: request.reason, narrative_version: narrative.version + 1, actor_id: principal.user.id } });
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
      const homeroomRows = await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true, member_name: true }, orderBy: { member_name: "asc" } });
      const subjectNames = await SubjectScaleService.forReport(target.classId, target.kind, monthStart(target.key));
      const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, scale: true, subject: { select: { homeroom_held: true, by_religion: true } } }, orderBy: { subject_name: "asc" } });
      return {
        kind: target.kind,
        classId: target.classId,
        reportId: context.reportId,
        status: context.status,
        writers: context.writers,
        names: context.names,
        homeroom: context.homeroom,
        homeroomNames: homeroomRows.map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
        sections: sections.map((row) => ({ subject_id: row.subject_id, subject_name: row.subject_name, homeroom_held: row.subject.homeroom_held, by_religion: row.subject.by_religion, scale: row.scale, level_names: subjectNames[row.scale] })),
        monthKey: monthStart(target.key),
        semesterId: null,
        period: monthLabel(target.key),
        scale: await ClassNarrativeService.scaleOf(target.classId, target.kind, monthStart(target.key)),
        schedule: (today) => ClassReportDeliveryService.scheduled(target.key, today),
      };
    }
    const context = await MidSemesterReportService.context(target.kind as PeriodKind, target.classId, target.key, principal);
    const homeroom = (await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true } })).map((row) => row.member_person_id);
    const writers = new Map(context.activities.map((row) => [row.subject.id, row.writers.map((writer) => writer.person_id)]));
    return {
      kind: target.kind,
      classId: target.classId,
      reportId: context.reportId,
      status: context.status,
      writers,
      names: new Map(context.activities.map((row) => [row.subject.id, row.writers.map((writer) => ({ person_id: writer.person_id, name: writer.name }))])),
      homeroom,
      homeroomNames: [],
      sections: context.activities.map((row) => ({ subject_id: row.subject.id, subject_name: row.subject.name, homeroom_held: false, by_religion: false, scale: null, level_names: null })),
      monthKey: context.semester.start_date,
      semesterId: context.semester.id,
      period: context.semester.name,
      scale: await ClassNarrativeService.scaleOf(target.classId, target.kind, context.semester.start_date),
      schedule: (today) => ClassReportDeliveryService.scheduledOn(formatIsoDate(context.semester.period_end), today),
    };
  }

  // The names of the levels of a narrative: those it was approved with, else the scale of the unit now.
  static async scaleOf(classId: string, kind: ClassReportKind, monthKey: Date): Promise<string[]> {
    const kept = (await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind, month: monthKey } }, select: { scale: true } }))?.scale;
    return Array.isArray(kept) && kept.length > 0 && kept.every((name) => typeof name === "string") ? (kept as string[]) : ReportScaleService.forClass(classId, kind);
  }

  static async load(narrativeId: string) {
    const subjects = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, objectives: true, objective_levels: true } });
    const groups = await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrativeId }, select: { id: true, subject_id: true, is_rest: true, level: true, texts: true } });
    const members = await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrativeId }, select: { group_id: true, student_id: true, subject_id: true } });
    return { subjects, groups, members };
  }

  // The words of the student as the tokens of a text name them.
  static async valuesOf(studentId: string, period: string): Promise<TokenValues> {
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { full_name: true } });
    const meta = await reportSheetMeta(prismaClient, studentId);
    return tokenValues({ full_name: student.full_name, class_label: meta.class_label }, await reportPeople(prismaClient, studentId), period);
  }

  // The group that reaches the student: the one that names the student, else the group of the rest, else none. `subjectId` is null for the homeroom summary.
  private static groupOf(data: Awaited<ReturnType<typeof ClassNarrativeService.load>>, subjectId: string | null, studentId: string) {
    const own = data.members.find((member) => member.subject_id === subjectId && member.student_id === studentId);
    return own ? data.groups.find((row) => row.id === own.group_id) : data.groups.find((row) => row.subject_id === subjectId && row.is_rest);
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
    for (const subject of data.subjects) {
      const byObjective = subject.objective_levels as Record<string, Record<string, number>>;
      const own: Record<string, number> = {};
      for (const objective of subject.objectives as unknown as ReportObjective[]) {
        const level = byObjective[objective.id]?.[studentId];
        if (level !== undefined && level >= 1) own[objective.id] = level;
      }
      levels.set(subject.subject_id, own);
    }
    return { perSubject, summary, levels };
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
      const done = isPeriod(context.kind) ? await ClassNarrativeService.applyPeriodStudent(context.reportId, student.id, resolved.perSubject, userId, filled) : await ClassNarrativeService.applyStudent(context.reportId, student.id, resolved.summary, resolved.levels, userId);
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
  private static async applyPeriodStudent(reportId: string, studentId: string, perSubject: Map<string, Texts>, userId: string, events: { event_id: string; title: string; text: string; position: number }[]) {
    return serializable(async (tx) => {
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const custom = await tx.classReportCustomEdit.findMany({ where: { student_report_id: row.id }, select: { subject_key: true, field: true } });
      const out = { written: 0, kept: 0, tooLong: 0 };
      await tx.studentReportEvent.deleteMany({ where: { student_report_id: row.id } });
      if (events.length > 0) await tx.studentReportEvent.createMany({ data: events.map((event) => ({ ...event, student_report_id: row.id })) });
      for (const [subjectId, texts] of perSubject) {
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, texts: true } });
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
        if (changed === 0) continue;
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts: merged, version: { increment: 1 }, updated_by_id: userId } });
        else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts: merged, version: 1, updated_by_id: userId } });
        out.written += changed;
      }
      return out;
    });
  }

  // The highlights and the parts of the homeroom teacher, and the level at each objective, into the report of one student. The levels are the ones of the
  // narrative (a student not assessed at an objective has none); a part written for the student on its own stays.
  private static async applyStudent(reportId: string, studentId: string, summary: Texts, levels: Map<string, Record<string, number>>, userId: string) {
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
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { levels: marked, version: { increment: 1 }, updated_by_id: userId } });
        else if (Object.keys(marked).length > 0) await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: "", levels: marked, version: 1, updated_by_id: userId } });
      }
      return out;
    });
  }
}
