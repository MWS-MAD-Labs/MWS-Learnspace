import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepEvidenceState } from "../constants/iep";
import { IepEvidenceReview, IepEvidenceStatus, IepGoalStatus, IepNarrativeStatus, IepProgramStatus, IepReadiness, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { evidenceStateOf } from "../model/iep-evidence-model";
import { toPlanInfo, type IepPlanInfo } from "../model/iep-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { IepCoverageService } from "./iep-coverage-service";
import { IepWeekService } from "./iep-week-service";

// The students an SE teacher still owes evidence for this week, at most this many.
const WORK_MAX = 100;

export type IepWorkItem = {
  student: { id: string; full_name: string };
  plan: IepPlanInfo;
  // Whether the week was started: nothing yet, or a draft that is not submitted.
  state: IepEvidenceState.NOT_STARTED | IepEvidenceState.DRAFT;
  // How many active goals of the plan are the teacher's to write.
  goal_count: number;
};

export type IepWorkResponse = {
  items: IepWorkItem[];
  total: number;
  // The Plan IEPs, weeks and reports sent back to them, still to answer.
  revisions: number;
  // Something waits for the person: the menu shows a dot.
  attention: boolean;
};

// The weekly work of an SE teacher: the students they support whose plan of this week is ready, has an active goal of theirs, and has
// no submitted evidence yet. A week with no school day asks for nothing.
export class IepWorkService {
  static async mine(principal: AuthPrincipal): Promise<IepWorkResponse> {
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const me = principal.claims.sub;
    const plans = await prismaClient.iepPlan.findMany({
      where: {
        readiness: IepReadiness.READY,
        period_start: { lte: today },
        period_end: { gte: today },
        student: { is_active: true, special_needs: true, supports: { some: { member_person_id: me } } },
        goals: { some: { status: IepGoalStatus.ACTIVE, versions: { some: { owners: { some: { member_person_id: me } } } } } },
      },
      select: {
        id: true,
        period_start: true,
        period_end: true,
        weeks: true,
        copied_from_id: true,
        student: { select: { id: true, full_name: true } },
        goals: { where: { status: IepGoalStatus.ACTIVE }, select: { versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { member_person_id: true } } } } } },
        evidence: { select: { week_starting: true, status: true } },
      },
    });
    const calendar = await IepWeekService.calendar(prismaClient);
    const off = new Set(await IepCoverageService.noSchoolWeeks(plans.map((plan) => ({ start: formatIsoDate(plan.period_start), end: formatIsoDate(plan.period_end) }))));
    const items = plans.flatMap((plan): IepWorkItem[] => {
      const start = formatIsoDate(plan.period_start);
      const evidence = plan.evidence.find((row) => formatIsoDate(row.week_starting) === start) ?? null;
      if (evidence?.status === IepEvidenceStatus.SUBMITTED || off.has(start)) return [];
      const mine = plan.goals.filter((goal) => goal.versions[0]?.owners.some((owner) => owner.member_person_id === me)).length;
      if (mine === 0) return [];
      return [{ student: plan.student, plan: toPlanInfo(plan, calendar), state: evidenceStateOf(evidence) as IepWorkItem["state"], goal_count: mine }];
    });
    items.sort((a, b) => a.student.full_name.localeCompare(b.student.full_name) || a.student.id.localeCompare(b.student.id));
    return { items: items.slice(0, WORK_MAX), total: items.length, revisions: await IepWorkService.revisions(me), attention: items.length > 0 };
  }

  private static async revisions(me: string): Promise<number> {
    const student = { is_active: true, special_needs: true, supports: { some: { member_person_id: me } } };
    const programs = await prismaClient.iepProgram.count({ where: { student, status: IepProgramStatus.DRAFT, revision_requested_at: { not: null } } });
    const weeks = await prismaClient.iepWeeklyEvidence.count({ where: { student, status: IepEvidenceStatus.DRAFT, review_status: IepEvidenceReview.REVISION_REQUESTED } });
    const reports = await prismaClient.iepReport.count({ where: { student, report_type: { not: IepReportType.WEEKLY }, narrative: { is: { status: IepNarrativeStatus.REVISION_REQUESTED } } } });
    return programs + weeks + reports;
  }
}
