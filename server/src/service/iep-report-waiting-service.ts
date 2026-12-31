import { IEP_REVIEW_KIND, isNarrativeReport, ReviewPhaseRole, WaitingAct } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { IepEvidenceReview, IepEvidenceStatus, IepNarrativeDecision, IepNarrativeStatus, IepProgramAction, IepProgramNoteStatus, IepProgramStatus, IepReportType, ReviewKind, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { WaitingIepReportResponse } from "../model/iep-report-tracker-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { weekOfDay, type CalendarWeek } from "../utils/iep-calendar";
import { IepProgramReviewService } from "./iep-program-review-service";
import { awaitingReportIds } from "./iep-report-review-service";
import { IepWeekReviewerService } from "./iep-week-reviewer-service";
import { IepWeekService } from "./iep-week-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

type Waiting = WaitingIepReportResponse;
type Asks = Pick<Waiting, "act" | "phase_name">;
type Calendar = { weeks: CalendarWeek[]; semesters: { id: string; name: string; start_date: Date }[] };

const student = { select: { id: true, full_name: true } } as const;
const REVISE: Asks = { act: WaitingAct.REVISE, phase_name: null };
const asks = (held: ReviewChain["phases"][number] | null | undefined): Asks => ({ act: held?.role === ReviewPhaseRole.SIGN_OFF ? WaitingAct.SIGN_OFF : WaitingAct.REVIEW, phase_name: held?.name ?? null });
const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

// The documents of the IEP that wait for one person, read from where each stands: a review or a sign-off for its reviewers, a revision for the SE teacher.
export class IepReportWaitingService {
  static async forPerson(principal: AuthPrincipal): Promise<Waiting[]> {
    const { weeks } = await IepWeekService.calendar(prismaClient);
    const calendar = { weeks, semesters: await prismaClient.semester.findMany({ select: { id: true, name: true, start_date: true } }) };
    const waiting = [...(await IepReportWaitingService.toReview(principal, calendar)), ...(await IepReportWaitingService.toRevise(principal, calendar))];
    return waiting.sort((left, right) => (left.since ?? "").localeCompare(right.since ?? "") || left.student.full_name.localeCompare(right.student.full_name) || left.id.localeCompare(right.id));
  }

  static async waiting(principal: AuthPrincipal): Promise<Waiting[]> {
    return (await IepReportWaitingService.forPerson(principal)).slice(0, LIMITS.WAITING_REPORTS_MAX);
  }

  private static async toReview(principal: AuthPrincipal, calendar: Calendar): Promise<Waiting[]> {
    const { permissions } = principal.user;
    if (!permissions.includes(Permission.IEP_MANAGE) && !permissions.includes(Permission.IEP_APPROVE)) return [];
    const reports = await IepReportWaitingService.reports({ id: { in: await awaitingReportIds(principal) } }, [IepNarrativeDecision.SUBMITTED, IepNarrativeDecision.APPROVED], calendar, true);
    const weeks = await IepReportWaitingService.weeks({ id: { in: (await IepWeekReviewerService.awaitingWeeks(principal)).map((week) => week.id) } }, { act: WaitingAct.REVIEW, phase_name: null }, calendar);
    const held = new Map((await IepProgramReviewService.awaitingPrograms(principal)).map((program) => [program.id, asks(program.held)]));
    const programs = await IepReportWaitingService.programs({ id: { in: [...held.keys()] } }, (id) => held.get(id)!);
    return [...reports, ...weeks, ...programs];
  }

  // Sent back to the SE teacher of the student.
  private static async toRevise(principal: AuthPrincipal, calendar: Calendar): Promise<Waiting[]> {
    if (!principal.user.permissions.includes(Permission.IEP_WRITE)) return [];
    const mine = { is_active: true, special_needs: true, supports: { some: { member_person_id: principal.claims.sub } } };
    const reports = await IepReportWaitingService.reports({ student: mine, report_type: { not: IepReportType.WEEKLY }, narrative: { is: { status: IepNarrativeStatus.REVISION_REQUESTED } } }, [IepNarrativeDecision.REVISION_REQUESTED], calendar, false);
    const weeks = await IepReportWaitingService.weeks({ student: mine, status: IepEvidenceStatus.DRAFT, review_status: IepEvidenceReview.REVISION_REQUESTED }, REVISE, calendar);
    const programs = await IepReportWaitingService.programs({ student: mine, status: IepProgramStatus.DRAFT, revision_requested_at: { not: null } }, () => REVISE);
    return [...reports, ...weeks, ...programs];
  }

  // `reviewing`: in a phase of the review, else sent back. `since` is the last of `decisions`.
  private static async reports(where: Prisma.IepReportWhereInput, decisions: IepNarrativeDecision[], calendar: Calendar, reviewing: boolean): Promise<Waiting[]> {
    const rows = await prismaClient.iepReport.findMany({
      where,
      select: {
        id: true,
        report_type: true,
        period_start: true,
        period_end: true,
        student: { select: { id: true, full_name: true, class: { select: { grade: { select: { unit_id: true } } } } } },
        narrative: { select: { review_phase: true, reviews: { where: { decision: { in: decisions } }, orderBy: { created_at: "desc" }, take: 1, select: { created_at: true } } } },
      },
    });
    const chains = new Map<string, ReviewChain>();
    const waiting: Waiting[] = [];
    for (const row of rows) {
      if (!isNarrativeReport(row.report_type)) continue;
      const kind = IEP_REVIEW_KIND[row.report_type] as Waiting["kind"];
      let what = REVISE;
      if (reviewing) {
        const unitId = row.student.class?.grade.unit_id ?? null;
        const key = `${unitId}:${kind}`;
        if (!chains.has(key)) chains.set(key, await ReviewChainService.forUnit(unitId, kind));
        const chain = chains.get(key)!;
        what = asks(chain.phases[ReviewChainService.current(chain, row.narrative?.review_phase ?? 0)]);
      }
      const start = formatIsoDate(row.period_start);
      const monthly = row.report_type === IepReportType.MONTHLY;
      const semester = monthly ? undefined : calendar.semesters.find((item) => formatIsoDate(item.start_date) === start);
      waiting.push({
        id: row.id,
        student: { id: row.student.id, full_name: row.student.full_name },
        kind,
        // A week belongs to the month the calendar puts it in, which may not be the month of its first day.
        month: monthly ? (weekOfDay(calendar.weeks, start)?.month ?? start.slice(0, 7)) : formatIsoDate(row.period_end).slice(0, 7),
        period_start: start,
        week: null,
        semester: semester ? { id: semester.id, name: semester.name } : null,
        ...what,
        points: 0,
        since: iso(row.narrative?.reviews[0]?.created_at),
      });
    }
    return waiting;
  }

  private static async weeks(where: Prisma.IepWeeklyEvidenceWhereInput, what: Asks, calendar: Calendar): Promise<Waiting[]> {
    const rows = await prismaClient.iepWeeklyEvidence.findMany({ where, select: { id: true, week_starting: true, submitted_at: true, reviewed_at: true, student } });
    return rows.map((row) => {
      const start = formatIsoDate(row.week_starting);
      const week = weekOfDay(calendar.weeks, start);
      return {
        id: row.id,
        student: row.student,
        kind: ReviewKind.IEP_WEEKLY,
        month: week?.month ?? start.slice(0, 7),
        period_start: start,
        week: week ? { week_number: week.week_number, start, end: week.end } : null,
        semester: null,
        ...what,
        points: 0,
        since: iso(what.act === WaitingAct.REVISE ? row.reviewed_at : row.submitted_at),
      };
    });
  }

  private static async programs(where: Prisma.IepProgramWhereInput, whatOf: (id: string) => Asks): Promise<Waiting[]> {
    const rows = await prismaClient.iepProgram.findMany({
      where,
      select: {
        id: true,
        submitted_at: true,
        revision_requested_at: true,
        semester: { select: { id: true, name: true, start_date: true } },
        student,
        // The points of the round still to answer.
        notes: { where: { status: IepProgramNoteStatus.OPEN, sent_at: { not: null } }, select: { id: true } },
        changes: { where: { action: { in: [IepProgramAction.SUBMITTED, IepProgramAction.PHASE_APPROVED] } }, orderBy: { created_at: "desc" }, take: 1, select: { created_at: true } },
      },
    });
    return rows.map((row) => {
      const what = whatOf(row.id);
      const revise = what.act === WaitingAct.REVISE;
      return {
        id: row.id,
        student: row.student,
        kind: ReviewKind.IEP_PROGRAM,
        month: formatIsoDate(row.semester.start_date).slice(0, 7),
        period_start: formatIsoDate(row.semester.start_date),
        week: null,
        semester: { id: row.semester.id, name: row.semester.name },
        ...what,
        points: revise ? row.notes.length : 0,
        since: iso(revise ? row.revision_requested_at : (row.changes[0]?.created_at ?? row.submitted_at)),
      };
    });
  }
}
