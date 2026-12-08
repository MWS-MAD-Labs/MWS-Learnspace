import { IepErrorMessage } from "../constants/iep";
import { IepEvidenceStatus, IepEvidenceVersionAction, IepGoalStatus, IepWeekPlanStatus, TeacherRole } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { parseIsoDate } from "../utils/date";
import { fillTokens, type TokenValues } from "../utils/narrative-tokens";
import { serializable } from "../utils/iep-transaction";
import type { IepWeekNarrativeGroup, IepWeekNarrativeRequest } from "../validation/iep-evidence-validation";
import { IepAccessService } from "./iep-access-service";
import { ClassNarrativeService } from "./class-narrative-service";
import { assertWeekStarted, recordVersion } from "./iep-evidence-service";
import { weekUnitsOf } from "./iep-week-plan-service";

const NICK = "#N";

export type IepWeekNarrativeResponse = {
  week_starting: string;
  version: number;
  students: { id: string; full_name: string; locked: boolean }[];
  // The subjects taught in the classes of these students, for the word that names the teacher of one subject.
  subjects: string[];
  // The last week of the month also asks for the observation and the recommendations of the month.
  is_last_week: boolean;
  groups: IepWeekNarrativeGroup[];
};

export type Target = { student_id: string; full_name: string; nick_name: string; plan_id: string; locked: boolean; last: boolean };

// The students the person writes for this week: their own, with a plan whose week the coordinator approved.
export async function targetsOf(week: string, principal: AuthPrincipal): Promise<Target[]> {
  const students = await prismaClient.student.findMany({
    where: { AND: [await IepAccessService.reach(principal), { supports: { some: { member_person_id: principal.claims.sub } } }] },
    select: { id: true, full_name: true, nick_name: true },
    orderBy: [{ full_name: "asc" }, { id: "asc" }],
  });
  const plans = await prismaClient.iepPlan.findMany({ where: { student_id: { in: students.map((s) => s.id) }, closed_at: null, period_start: { lte: parseIsoDate(week) }, period_end: { gte: parseIsoDate(week) } }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
  const approved = await prismaClient.iepWeekPlan.findMany({ where: { plan_id: { in: plans.map((p) => p.id) }, week_starting: parseIsoDate(week), status: IepWeekPlanStatus.APPROVED }, select: { plan_id: true } });
  const evidence = await prismaClient.iepWeeklyEvidence.findMany({ where: { plan_id: { in: plans.map((p) => p.id) }, week_starting: parseIsoDate(week) }, select: { plan_id: true, status: true } });
  const targets: Target[] = [];
  for (const plan of plans) {
    if (!approved.some((row) => row.plan_id === plan.id)) continue;
    const student = students.find((s) => s.id === plan.student_id)!;
    targets.push({ student_id: student.id, full_name: student.full_name, nick_name: student.nick_name?.trim() || student.full_name.split(" ")[0]!, plan_id: plan.id, locked: evidence.some((row) => row.plan_id === plan.id && row.status === IepEvidenceStatus.SUBMITTED), last: weekUnitsOf(plan).at(-1)?.start === week });
  }
  return targets;
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const periodOf = (week: string) => `${MONTH_NAMES[Number(week.slice(5, 7)) - 1]} ${week.slice(0, 4)}`;

// #N is the nickname, and the words about the student between braces ({student_name}, {parents} and the rest) are put in as the narratives do.
const fill = (text: string, values: TokenValues, nick: string) => fillTokens(text.replaceAll(NICK, nick), values);

// The outcome, strengths and the rest of the week written once for groups of students, with #N put in as each student's nickname.
export class IepWeekNarrativeService {
  static async get(week: string, principal: AuthPrincipal): Promise<IepWeekNarrativeResponse> {
    const targets = await targetsOf(week, principal);
    const saved = await prismaClient.iepWeekNarrative.findUnique({ where: { author_id_week_starting: { author_id: principal.user.id, week_starting: parseIsoDate(week) } } });
    const classes = await prismaClient.student.findMany({ where: { id: { in: targets.map((t) => t.student_id) }, class_id: { not: null } }, select: { class_id: true } });
    const taught = await prismaClient.teachingAssignment.findMany({ where: { class_id: { in: [...new Set(classes.map((c) => c.class_id!))] }, role: TeacherRole.SUBJECT_TEACHER, subject_id: { not: null } }, select: { subject: { select: { name: true } } } });
    const subjects = [...new Set(taught.flatMap((row) => (row.subject ? [row.subject.name] : [])))].sort((a, b) => a.localeCompare(b));
    return { week_starting: week, version: saved?.version ?? 0, students: targets.map((t) => ({ id: t.student_id, full_name: t.full_name, locked: t.locked })), subjects, is_last_week: targets.some((t) => t.last), groups: (saved?.groups ?? []) as IepWeekNarrativeGroup[] };
  }

  static async save(request: IepWeekNarrativeRequest, principal: AuthPrincipal): Promise<IepWeekNarrativeResponse> {
    if (!principal.user.permissions.includes(Permission.IEP_WRITE)) throw new ResponseError(403, IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
    assertWeekStarted(request.week_starting);
    const targets = await targetsOf(request.week_starting, principal);
    const byId = new Map(targets.map((t) => [t.student_id, t]));
    const named = new Set(request.groups.flatMap((g) => g.student_ids));
    if ([...named].some((id) => !byId.has(id))) throw new ResponseError(400, IepErrorMessage.NARRATIVE_STUDENT_UNKNOWN);
    const writes: { target: Target; group: IepWeekNarrativeGroup }[] = [];
    for (const group of request.groups) {
      const ids = group.is_rest ? targets.filter((t) => !named.has(t.student_id)).map((t) => t.student_id) : group.student_ids;
      for (const id of ids) writes.push({ target: byId.get(id)!, group });
    }
    // The notes of the month belong to the last week of it.
    for (const { target, group } of writes) if (!target.last && (group.observation !== "" || group.recommendations.length > 0)) throw new ResponseError(400, IepErrorMessage.MONTH_NOTES_NOT_LAST_WEEK);
    const week = parseIsoDate(request.week_starting);
    const values = new Map<string, TokenValues>();
    for (const { target } of writes) if (!values.has(target.student_id)) values.set(target.student_id, await ClassNarrativeService.valuesOf(target.student_id, periodOf(request.week_starting)));
    await serializable(async (tx) => {
      const key = { author_id_week_starting: { author_id: principal.user.id, week_starting: week } };
      const held = await tx.iepWeekNarrative.findUnique({ where: key, select: { id: true, version: true } });
      if ((held?.version ?? 0) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (held) await tx.iepWeekNarrative.update({ where: key, data: { groups: request.groups, version: { increment: 1 } } });
      else await tx.iepWeekNarrative.create({ data: { author_id: principal.user.id, week_starting: week, groups: request.groups } });
      for (const { target, group } of writes) {
        if (target.locked) continue;
        const evKey = { plan_id_week_starting: { plan_id: target.plan_id, week_starting: week } };
        const notes = { strengths: fill(group.strengths, values.get(target.student_id)!, target.nick_name), challenges: fill(group.challenges, values.get(target.student_id)!, target.nick_name), special_note: group.special_note ? fill(group.special_note, values.get(target.student_id)!, target.nick_name) : null, home_school_points: group.home_school_points.map((p) => fill(p, values.get(target.student_id)!, target.nick_name)), ...(target.last ? { month_observation: fill(group.observation, values.get(target.student_id)!, target.nick_name), month_recommendations: group.recommendations.map((p) => fill(p, values.get(target.student_id)!, target.nick_name)) } : {}) };
        const found = await tx.iepWeeklyEvidence.findUnique({ where: evKey, select: { id: true } });
        const evidence = found
          ? await tx.iepWeeklyEvidence.update({ where: evKey, data: { ...notes, version: { increment: 1 } }, select: { id: true } })
          : await tx.iepWeeklyEvidence.create({ data: { student_id: target.student_id, plan_id: target.plan_id, week_starting: week, author_id: principal.user.id, ...notes }, select: { id: true } });
        if (group.response_outcome !== "") {
          const goals = await tx.iepGoal.findMany({ where: { plan_id: target.plan_id, status: IepGoalStatus.ACTIVE, versions: { some: { owners: { some: { member_person_id: principal.claims.sub } } } } }, select: { id: true } });
          await tx.iepEvidenceEntry.updateMany({ where: { evidence_id: evidence.id, goal_id: { in: goals.map((g) => g.id) } }, data: { response_outcome: fill(group.response_outcome, values.get(target.student_id)!, target.nick_name) } });
        }
        await recordVersion(tx, evidence.id, IepEvidenceVersionAction.SAVED, principal);
      }
    });
    return IepWeekNarrativeService.get(request.week_starting, principal);
  }
}
