import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { IEP_NARRATIVE_PARTS, IEP_TRACKER_KINDS, iepTypeOfReview, type IepTrackerKind, keepsCoordinators, ReviewPhaseRole, WaitingRole } from "../constants/iep-narrative";
import { IEP_PROGRAM_REQUIRED_SECTIONS } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ClassNarrativeDecision, ClassNarrativeStatus, IepAction, IepEvidenceReview, IepEvidenceStatus, IepNarrativeDecision, IepProgramAction, IepProgramStatus, IepReportStatus, IepReportType, ReviewKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportTrackerEvent } from "../model/class-report-model";
import type { IepReportTrackerCell, IepReportTrackerItem, IepReportTrackerResponse, IepTrackerWeek } from "../model/iep-report-tracker-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import type { IepReportTrackerQuery } from "../validation/iep-report-validation";
import { ClassReportTrackerService, MID_MONTH } from "./class-report-tracker-service";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { IepReportWaitingService } from "./iep-report-waiting-service";
import { IepWeekService } from "./iep-week-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

type Trail = ClassReportTrackerEvent[];
// A document of one student as it was read, before who has it now is worked out.
type Document = {
  id: string;
  // What it is reported under: the report, the week or the Plan IEP, as in the list of what waits.
  key: string;
  status: ClassNarrativeStatus;
  version: number;
  phase: number;
  approved: ReadonlySet<string>;
  progress: { done: number; total: number } | null;
  delivery_state: IepReportTrackerCell["delivery_state"];
  send_on: Date | null;
  signed_off: boolean;
  trail: Trail;
};
type Actor = { full_name: string | null; email: string };

const actor = { select: { full_name: true, email: true } } as const;
const nameOf = (user: Actor | null) => user?.full_name ?? user?.email ?? "";
const studentSelect = {
  id: true,
  full_name: true,
  class: { select: { name: true, grade: { select: { unit_id: true, unit: { select: { name: true } } } } } },
  supports: { select: { member_person_id: true, member_name: true }, orderBy: { member_name: "asc" } },
} as const;
const byText = (left: string, right: string) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
const monthOf = (day: Date) => formatIsoDate(day).slice(0, 7);
const event = (decision: ClassNarrativeDecision, at: Date, by: Actor | null, phase: number | null = null, points = 0): ClassReportTrackerEvent => ({ decision, actor_name: nameOf(by), at: at.toISOString(), phase, points });

const NARRATIVE_EVENT: Record<IepNarrativeDecision, ClassNarrativeDecision> = {
  [IepNarrativeDecision.SUBMITTED]: ClassNarrativeDecision.SUBMITTED,
  [IepNarrativeDecision.APPROVED]: ClassNarrativeDecision.APPROVED,
  [IepNarrativeDecision.REVISION_REQUESTED]: ClassNarrativeDecision.REVISION_REQUESTED,
};
const PROGRAM_EVENT: Partial<Record<IepProgramAction, ClassNarrativeDecision>> = {
  [IepProgramAction.SUBMITTED]: ClassNarrativeDecision.SUBMITTED,
  [IepProgramAction.RETURNED]: ClassNarrativeDecision.REVISION_REQUESTED,
  [IepProgramAction.PHASE_APPROVED]: ClassNarrativeDecision.APPROVED,
  [IepProgramAction.APPROVED]: ClassNarrativeDecision.APPROVED,
  [IepProgramAction.PULLED_BACK]: ClassNarrativeDecision.WITHDRAWN,
  [IepProgramAction.REOPENED]: ClassNarrativeDecision.RETURNED_TO_DRAFT,
};
// A report from before the narratives has only its own state.
const REPORT_STATUS: Partial<Record<IepReportStatus, ClassNarrativeStatus>> = {
  [IepReportStatus.APPROVED]: ClassNarrativeStatus.APPROVED,
  [IepReportStatus.REVISION_REQUESTED]: ClassNarrativeStatus.REVISION_REQUESTED,
};

// Where the documents of the IEP stand for one month: a row for each student in reach, for one kind of document.
export class IepReportTrackerService {
  static async tracker(query: IepReportTrackerQuery, principal: AuthPrincipal): Promise<IepReportTrackerResponse> {
    const { month } = query;
    const today = todayIn(SCHOOL_TIME_ZONE);
    const reach = await IepAccessService.reach(principal);
    const semesters = await prismaClient.semester.findMany({ select: { id: true, name: true, start_date: true, half_end_date: true, end_date: true }, orderBy: { start_date: "asc" } });
    const weeks: IepTrackerWeek[] = (await IepWeekService.calendar(prismaClient)).weeks.filter((week) => week.month === month).map((week) => ({ week_number: week.week_number, start: week.start, end: week.end }));
    const semesterOf: Record<IepTrackerKind, (typeof semesters)[number] | undefined> = {
      [ReviewKind.IEP_WEEKLY]: undefined,
      [ReviewKind.IEP_MONTHLY]: undefined,
      [ReviewKind.IEP_MID_SEMESTER]: semesters.find((semester) => semester.half_end_date !== null && monthOf(semester.half_end_date) === month),
      [ReviewKind.IEP_SEMESTER]: semesters.find((semester) => monthOf(semester.end_date) === month),
      [ReviewKind.IEP_PROGRAM]: semesters.findLast((semester) => monthOf(semester.start_date) <= month && month <= monthOf(semester.end_date)),
    };
    const byWeek = (kind: IepTrackerKind) => kind === ReviewKind.IEP_WEEKLY || kind === ReviewKind.IEP_MONTHLY;
    const kinds = IEP_TRACKER_KINDS.filter((kind) => (byWeek(kind) ? weeks.length > 0 : semesterOf[kind] !== undefined));
    const kind = kinds.includes(query.kind) ? query.kind : ReviewKind.IEP_MONTHLY;
    const semester = semesterOf[kind];
    const week = kind !== ReviewKind.IEP_WEEKLY ? undefined : (weeks.find((item) => query.week !== undefined && item.start <= query.week && query.week <= item.end) ?? weeks.findLast((item) => item.start <= today) ?? weeks[0]);
    // The Plan IEP is not of the notes a portal period waits for.
    const deadline = kind === ReviewKind.IEP_PROGRAM ? null : await ClassReportTrackerService.deadlineOf(week?.start ?? `${month}-${MID_MONTH}`);
    const response = {
      month,
      kind,
      kinds,
      weeks,
      week: week?.start ?? null,
      semester: semester ? { id: semester.id, name: semester.name } : null,
      last_month: await IepReportTrackerService.lastMonth(reach, today.slice(0, 7)),
      fill_deadline: deadline,
      items: [] as IepReportTrackerItem[],
    };
    if (!kinds.includes(kind)) return response;

    const students = await prismaClient.student.findMany({ where: reach, select: studentSelect, take: LIMITS.IEP_TRACKER_STUDENTS_MAX });
    if (students.length === 0) return response;
    const ids = students.map((student) => student.id);
    const documents =
      kind === ReviewKind.IEP_PROGRAM
        ? await IepReportTrackerService.programs(ids, semester!.id)
        : week
          ? await IepReportTrackerService.weeks(ids, week)
          : await IepReportTrackerService.reports(ids, kind, semester ? semester.start_date : parseIsoDate(weeks[0]!.start), semester ? semester.start_date : parseIsoDate(weeks.at(-1)!.end));
    // A week with nothing written is waited for only where it is asked for.
    const owed = week ? await IepReportTrackerService.owed(ids.filter((id) => !documents.has(id)), week) : null;
    const mine = new Set((await IepReportWaitingService.forPerson(principal)).map((item) => item.id));
    const people = [...new Set(students.flatMap((student) => student.supports.map((row) => row.member_person_id)))];
    const users = new Map((await prismaClient.user.findMany({ where: { central_person_id: { in: people } }, select: { id: true, central_person_id: true } })).map((user) => [user.central_person_id, user.id]));
    const chains = new Map<string | null, ReviewChain>();

    for (const student of students) {
      const found = documents.get(student.id);
      const writer = student.supports.length > 0 ? WaitingRole.SE_TEACHER : null;
      let review: IepReportTrackerCell["review"] = null;
      let waitingFor: WaitingRole | null = writer;
      if (!found && owed && !owed.has(student.id)) waitingFor = null;
      if (found?.status === ClassNarrativeStatus.APPROVED) waitingFor = null;
      if (found?.status === ClassNarrativeStatus.EDITOR_REVIEW) {
        const unitId = student.class?.grade.unit_id ?? null;
        if (!chains.has(unitId)) chains.set(unitId, await ReviewChainService.forUnit(unitId, kind));
        // Who supports the student writes it and does not review it.
        const chain = ReviewChainService.excluding(chains.get(unitId)!, new Set(student.supports.flatMap((row) => users.get(row.member_person_id) ?? [])));
        ({ review, waitingFor } = IepReportTrackerService.review(kind, chain, found, mine.has(found.key)));
      }
      const sent = found?.trail.find((row) => row.decision === ClassNarrativeDecision.SUBMITTED);
      response.items.push({
        student: { id: student.id, full_name: student.full_name },
        class_name: student.class?.name ?? null,
        unit_name: student.class?.grade.unit?.name ?? null,
        se_teachers: student.supports.map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
        document_id: found?.id ?? null,
        report: {
          narrative_status: found?.status ?? null,
          delivery_state: found?.delivery_state ?? null,
          send_on: found?.send_on ? formatIsoDate(found.send_on) : null,
          progress: found?.progress ?? null,
          review,
          late: deadline !== null && sent !== undefined && todayIn(SCHOOL_TIME_ZONE, new Date(sent.at)) > deadline,
          signed_off: found?.signed_off ?? false,
          waiting_for: waitingFor,
          waiting_for_me: found !== undefined && mine.has(found.key),
          trail: found?.trail.slice(-LIMITS.TRACKER_TRAIL_MAX) ?? [],
        },
      });
    }
    // Unit first (students without one last), then class, then student.
    response.items.sort((left, right) => {
      if ((left.unit_name === null) !== (right.unit_name === null)) return left.unit_name === null ? 1 : -1;
      return byText(left.unit_name ?? "", right.unit_name ?? "") || byText(left.class_name ?? "", right.class_name ?? "") || byText(left.student.full_name, right.student.full_name);
    });
    return response;
  }

  // Who holds a document in review. Where the coordinators still decide there is one phase without names.
  private static review(kind: IepTrackerKind, chain: ReviewChain, found: Document, waitingForMe: boolean) {
    if (chain.fallback && keepsCoordinators(kind)) return { review: { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: waitingForMe, version: found.version }, waitingFor: WaitingRole.REVIEWER };
    const phase = ReviewChainService.current(chain, found.phase);
    const held = chain.phases[phase];
    const blocked = ReviewChainService.blocked(chain, phase);
    const review = { phase, phase_name: held?.name ?? null, phases: ReviewChainService.count(chain), blocked, reviewers: (held?.reviewers ?? []).filter((reviewer) => !found.approved.has(reviewer.id)), waiting_for_me: waitingForMe, version: found.version };
    const role = kind === ReviewKind.IEP_WEEKLY ? WaitingRole.REVIEWER : held?.role === ReviewPhaseRole.SIGN_OFF ? WaitingRole.PRINCIPAL : WaitingRole.EDITOR;
    return { review, waitingFor: blocked ? WaitingRole.REPORT_SETUP : role };
  }

  // The reports of one kind whose period starts in these days, by student.
  private static async reports(studentIds: string[], kind: IepTrackerKind, from: Date, to: Date): Promise<Map<string, Document>> {
    const type = iepTypeOfReview(kind)!;
    const rows = await prismaClient.iepReport.findMany({
      where: { student_id: { in: studentIds }, report_type: type, period_start: { gte: from, lte: to } },
      orderBy: { period_start: "asc" },
      select: {
        id: true,
        student_id: true,
        status: true,
        delivery_state: true,
        send_on: true,
        version: true,
        narrative: {
          select: {
            status: true,
            version: true,
            review_phase: true,
            sections: { where: { done_at: { not: null } }, select: { id: true } },
            approvals: { select: { phase: true, user_id: true } },
            reviews: { orderBy: { created_at: "asc" }, select: { decision: true, phase: true, created_at: true, actor } },
          },
        },
      },
    });
    return new Map(
      rows.map((row): [string, Document] => {
        const narrative = row.narrative;
        const status = narrative?.status ?? REPORT_STATUS[row.status] ?? ClassNarrativeStatus.DRAFT;
        const writing = status === ClassNarrativeStatus.DRAFT || status === ClassNarrativeStatus.REVISION_REQUESTED;
        const trail = (narrative?.reviews ?? []).map((review) => event(NARRATIVE_EVENT[review.decision], review.created_at, review.actor, review.phase));
        const approval = trail.findLast((item) => item.decision === ClassNarrativeDecision.APPROVED);
        return [
          row.student_id,
          {
            id: row.id,
            key: row.id,
            status,
            version: narrative?.version ?? row.version,
            phase: narrative?.review_phase ?? 0,
            approved: new Set((narrative?.approvals ?? []).filter((item) => item.phase === narrative!.review_phase).map((item) => item.user_id)),
            progress: writing ? { done: narrative?.sections.length ?? 0, total: IEP_NARRATIVE_PARTS[type].length } : null,
            delivery_state: row.delivery_state,
            send_on: row.send_on,
            signed_off: status === ClassNarrativeStatus.APPROVED && (approval?.phase ?? 0) > 0,
            trail,
          },
        ];
      }),
    );
  }

  // The results of one week, whose approval approves the weekly report, by student.
  // A week written before the calendar was changed starts on another day of the week it is in.
  private static async weeks(studentIds: string[], week: IepTrackerWeek): Promise<Map<string, Document>> {
    const where = { student_id: { in: studentIds } };
    const days = { gte: parseIsoDate(week.start), lte: parseIsoDate(week.end) };
    const rows = await prismaClient.iepWeeklyEvidence.findMany({
      where: { ...where, week_starting: days },
      orderBy: { week_starting: "asc" },
      select: { id: true, student_id: true, status: true, version: true, review_status: true, reviewed_by: true, reviewed_at: true, changes: { where: { action: { in: [IepAction.EVIDENCE_SUBMITTED, IepAction.EVIDENCE_REOPENED] } }, orderBy: { created_at: "asc" }, select: { action: true, reason: true, created_at: true, changed_by: actor } } },
    });
    const reports = new Map((await prismaClient.iepReport.findMany({ where: { ...where, report_type: IepReportType.WEEKLY, period_start: days }, orderBy: { period_start: "asc" }, select: { id: true, student_id: true, delivery_state: true, send_on: true } })).map((row) => [row.student_id, row]));
    const reviewers = new Map((await prismaClient.user.findMany({ where: { id: { in: rows.flatMap((row) => row.reviewed_by ?? []) } }, select: { id: true, full_name: true, email: true } })).map((user) => [user.id, user]));
    return new Map(
      rows.map((row): [string, Document] => {
        const submitted = row.status === IepEvidenceStatus.SUBMITTED;
        const returned = row.review_status === IepEvidenceReview.REVISION_REQUESTED;
        // A week sent before there was a review is read as approved.
        const status = submitted ? (row.review_status === IepEvidenceReview.IN_REVIEW ? ClassNarrativeStatus.EDITOR_REVIEW : ClassNarrativeStatus.APPROVED) : returned ? ClassNarrativeStatus.REVISION_REQUESTED : ClassNarrativeStatus.DRAFT;
        const trail = row.changes.map((change) => {
          if (change.action === IepAction.EVIDENCE_SUBMITTED) return event(ClassNarrativeDecision.SUBMITTED, change.created_at, change.changed_by);
          const asked = change.reason?.startsWith(IepErrorMessage.REVISION_REASON_PREFIX);
          return event(asked ? ClassNarrativeDecision.REVISION_REQUESTED : ClassNarrativeDecision.RETURNED_TO_DRAFT, change.created_at, change.changed_by, 0);
        });
        if (submitted && row.review_status === IepEvidenceReview.APPROVED && row.reviewed_at) trail.push(event(ClassNarrativeDecision.APPROVED, row.reviewed_at, reviewers.get(row.reviewed_by ?? "") ?? null, 0));
        const report = reports.get(row.student_id);
        return [row.student_id, { id: report?.id ?? row.id, key: row.id, status, version: row.version, phase: 0, approved: new Set(), progress: null, delivery_state: report?.delivery_state ?? null, send_on: report?.send_on ?? null, signed_off: false, trail }];
      }),
    );
  }

  private static async programs(studentIds: string[], semesterId: string): Promise<Map<string, Document>> {
    const rows = await prismaClient.iepProgram.findMany({
      where: { student_id: { in: studentIds }, semester_id: semesterId },
      orderBy: { created_at: "asc" },
      select: {
        id: true,
        student_id: true,
        status: true,
        version: true,
        review_phase: true,
        done_sections: true,
        revision_requested_at: true,
        approvals: { select: { phase: true, user_id: true } },
        notes: { where: { round: { not: null } }, select: { round: true } },
        changes: { where: { action: { in: Object.keys(PROGRAM_EVENT) as IepProgramAction[] } }, orderBy: { created_at: "asc" }, select: { action: true, created_at: true, changed_by: actor } },
      },
    });
    return new Map(
      rows.map((row): [string, Document] => {
        const status = row.status === IepProgramStatus.APPROVED ? ClassNarrativeStatus.APPROVED : row.status === IepProgramStatus.IN_REVIEW ? ClassNarrativeStatus.EDITOR_REVIEW : row.revision_requested_at ? ClassNarrativeStatus.REVISION_REQUESTED : ClassNarrativeStatus.DRAFT;
        const writing = row.status === IepProgramStatus.DRAFT;
        // The last return is the last round; one from before there were rounds has no points.
        const returns = row.changes.filter((change) => change.action === IepProgramAction.RETURNED);
        const rounds = Math.max(0, ...row.notes.map((note) => note.round!));
        const pointsOf = (change: (typeof returns)[number]) => {
          const round = rounds - (returns.length - 1 - returns.indexOf(change));
          return returns.includes(change) ? row.notes.filter((note) => note.round === round).length : 0;
        };
        const trail = row.changes.map((change) => event(PROGRAM_EVENT[change.action]!, change.created_at, change.changed_by, null, pointsOf(change)));
        // The sign-off is the approval that follows one of a phase; a coordinator alone signs nothing off.
        const round = row.changes.slice(row.changes.findLastIndex((change) => change.action === IepProgramAction.SUBMITTED) + 1);
        return [
          row.student_id,
          {
            id: row.id,
            key: row.id,
            status,
            version: row.version,
            phase: row.review_phase,
            approved: new Set(row.approvals.filter((item) => item.phase === row.review_phase).map((item) => item.user_id)),
            progress: writing ? { done: IEP_PROGRAM_REQUIRED_SECTIONS.filter((section) => row.done_sections.includes(section)).length, total: IEP_PROGRAM_REQUIRED_SECTIONS.length } : null,
            delivery_state: null,
            send_on: null,
            signed_off: status === ClassNarrativeStatus.APPROVED && round.some((change) => change.action === IepProgramAction.PHASE_APPROVED),
            trail,
          },
        ];
      }),
    );
  }

  // The students whose week is asked for and not written.
  private static async owed(studentIds: string[], week: IepTrackerWeek): Promise<Set<string>> {
    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: { in: studentIds }, period_start: { lte: parseIsoDate(week.end) }, period_end: { gte: parseIsoDate(week.start) } }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    const owed = new Set<string>();
    for (const plan of plans) {
      const { weeks } = await IepCoverageService.forPlan(plan);
      if (weeks.some((item) => week.start <= item.week_starting && item.week_starting <= week.end && item.status === IepCoverageStatus.MISSING)) owed.add(plan.student_id);
    }
    return owed;
  }

  // A semester ahead can be prepared early: its first month can then be opened.
  private static async lastMonth(reach: Awaited<ReturnType<typeof IepAccessService.reach>>, current: string): Promise<string> {
    const latest = await prismaClient.iepProgram.findFirst({ where: { student: reach }, orderBy: { semester: { start_date: "desc" } }, select: { semester: { select: { start_date: true } } } });
    const month = latest ? monthOf(latest.semester.start_date) : current;
    return month > current ? month : current;
  }
}
