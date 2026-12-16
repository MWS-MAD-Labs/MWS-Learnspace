import { ClassReportKind } from "../constants/class-report";
import { ClassNarrativeStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportTrackerCell, ClassReportTrackerResponse } from "../model/class-report-model";
import { formatIsoDate } from "../utils/date";
import type { ClassReportTrackerQuery } from "../validation/class-report-validation";
import { ClassNarrativeParts } from "./class-narrative-parts";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";
import { UnitScopeService } from "./unit-scope-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const monthEnd = (month: string) => {
  const start = monthStart(month);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
};
const EMPTY: ClassReportTrackerCell = { narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null };
const WRITING: readonly ClassNarrativeStatus[] = [ClassNarrativeStatus.DRAFT, ClassNarrativeStatus.REVISION_REQUESTED];
const byText = (left: string, right: string) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });

export class ClassReportTrackerService {
  // Every active class in the reach of the person, with where its monthly report of the month and the two reports of the semester of that month stand.
  static async tracker(query: ClassReportTrackerQuery, principal: AuthPrincipal): Promise<ClassReportTrackerResponse> {
    const scope = await UnitScopeService.of(principal);
    const classes = await prismaClient.class.findMany({
      where: { is_active: true, ...UnitScopeService.classWhere(scope) },
      select: { id: true, name: true, academic_year_id: true, grade: { select: { name: true, unit_id: true, unit: { select: { name: true } } } } },
    });
    if (classes.length === 0) return { month: query.month, items: [] };
    const ids = classes.map((klass) => klass.id);
    const start = monthStart(query.month);
    const end = monthEnd(query.month);

    // The semester of each year that the month falls in; the first one when the month runs into two.
    const semesters = await prismaClient.semester.findMany({
      where: { academic_year_id: { in: [...new Set(classes.map((klass) => klass.academic_year_id))] }, start_date: { lte: end }, end_date: { gte: start } },
      select: { id: true, name: true, academic_year_id: true },
      orderBy: { position: "asc" },
    });
    const semesterOf = new Map<string, { id: string; name: string }>();
    for (const semester of semesters) if (!semesterOf.has(semester.academic_year_id)) semesterOf.set(semester.academic_year_id, { id: semester.id, name: semester.name });
    const semesterIds = [...new Set([...semesterOf.values()].map((semester) => semester.id))];

    const reportWhere = {
      class_id: { in: ids },
      OR: [{ kind: ClassReportKind.MONTHLY, month: start }, { kind: { in: [ClassReportKind.MID_SEMESTER, ClassReportKind.SEMESTER] }, semester_id: { in: semesterIds } }],
    };
    const narratives = await prismaClient.classNarrative.findMany({ where: reportWhere, select: { id: true, class_id: true, kind: true, semester_id: true, status: true, review_phase: true, summary_done_at: true, version: true } });
    const reports = await prismaClient.classReport.findMany({ where: reportWhere, select: { id: true, class_id: true, kind: true, semester_id: true, delivery_state: true, send_on: true } });
    const writing = narratives.filter((row) => WRITING.includes(row.status)).map((row) => row.id);
    const doneRows = writing.length === 0 ? [] : await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: { in: writing }, done_at: { not: null } }, select: { narrative_id: true, subject_id: true } });
    const reviewing = narratives.filter((row) => row.status === ClassNarrativeStatus.EDITOR_REVIEW).map((row) => row.id);
    const approvals = reviewing.length === 0 ? [] : await prismaClient.classNarrativeApproval.findMany({ where: { narrative_id: { in: reviewing } }, select: { narrative_id: true, phase: true, user_id: true } });
    const homeroom = await prismaClient.teachingAssignment.findMany({
      where: { class_id: { in: ids }, role: TeacherRole.HOMEROOM },
      select: { class_id: true, member_person_id: true, member_name: true },
      orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }],
    });

    // Who teaches a class writes its narratives and does not review them.
    const teachers = reviewing.length === 0 ? new Map<string, Set<string>>() : await ReviewChainService.teachersOf([...new Set(narratives.filter((row) => row.status === ClassNarrativeStatus.EDITOR_REVIEW).map((row) => row.class_id))]);

    const key = (classId: string, kind: ClassReportKind, semesterId: string | null) => `${classId}:${kind}:${kind === ClassReportKind.MONTHLY ? "" : (semesterId ?? "")}`;
    const narrativeOf = new Map(narratives.map((row) => [key(row.class_id, row.kind, row.semester_id), row]));
    const reportOf = new Map(reports.map((row) => [key(row.class_id, row.kind, row.semester_id), row]));
    const chains = new Map<string | null, ReviewChain>();
    const chainOf = async (unitId: string | null) => {
      if (!chains.has(unitId)) chains.set(unitId, await ReviewChainService.forUnit(unitId));
      return chains.get(unitId)!;
    };
    const { id: userId, permissions } = principal.user;

    const cell = async (klass: (typeof classes)[number], kind: ClassReportKind, semesterId: string | null): Promise<ClassReportTrackerCell> => {
      const report = reportOf.get(key(klass.id, kind, semesterId));
      const narrative = narrativeOf.get(key(klass.id, kind, semesterId));
      if (!report && !narrative) return EMPTY;
      let progress: ClassReportTrackerCell["progress"] = null;
      let review: ClassReportTrackerCell["review"] = null;
      if (narrative && WRITING.includes(narrative.status)) {
        const needed = await ClassNarrativeParts.needed(klass.id, kind, report?.id ?? null);
        const done = new Set(doneRows.filter((row) => row.narrative_id === narrative.id).map((row) => row.subject_id));
        const summary = kind === ClassReportKind.MONTHLY && homeroom.some((row) => row.class_id === klass.id);
        progress = { done: needed.filter((id) => done.has(id)).length + (summary && narrative.summary_done_at ? 1 : 0), total: needed.length + (summary ? 1 : 0) };
      }
      if (narrative?.status === ClassNarrativeStatus.EDITOR_REVIEW) {
        const classTeachers = teachers.get(klass.id) ?? new Set<string>();
        const chain = ReviewChainService.excluding(await chainOf(klass.grade.unit_id), classTeachers);
        const phase = ReviewChainService.current(chain, narrative.review_phase);
        const approved = new Set(approvals.filter((row) => row.narrative_id === narrative.id && row.phase === phase).map((row) => row.user_id));
        review = {
          phase,
          phases: ReviewChainService.count(chain),
          reviewers: (chain.phases[phase]?.reviewers ?? []).filter((reviewer) => !approved.has(reviewer.id)),
          waiting_for_me: !classTeachers.has(userId) && ReviewChainService.may(chain, phase, userId, permissions) && !approved.has(userId) && ReviewChainService.pending(chain, phase, approved) > 0,
          // The version to approve it at from the tracker.
          version: narrative.version,
        };
      }
      return { narrative_status: narrative?.status ?? null, delivery_state: report?.delivery_state ?? null, send_on: report?.send_on ? formatIsoDate(report.send_on) : null, progress, review };
    };

    const items = [];
    for (const klass of classes) {
      const semester = semesterOf.get(klass.academic_year_id) ?? null;
      items.push({
        class: { id: klass.id, name: klass.name, grade_name: klass.grade.name, unit_name: klass.grade.unit?.name ?? null },
        homeroom: homeroom.filter((row) => row.class_id === klass.id).map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
        semester,
        reports: {
          monthly: await cell(klass, ClassReportKind.MONTHLY, null),
          mid_semester: semester ? await cell(klass, ClassReportKind.MID_SEMESTER, semester.id) : null,
          semester: semester ? await cell(klass, ClassReportKind.SEMESTER, semester.id) : null,
        },
      });
    }
    // Unit first (classes without one last), then grade, then class, as the list of classes.
    items.sort((left, right) => {
      if ((left.class.unit_name === null) !== (right.class.unit_name === null)) return left.class.unit_name === null ? 1 : -1;
      return byText(left.class.unit_name ?? "", right.class.unit_name ?? "") || byText(left.class.grade_name, right.class.grade_name) || byText(left.class.name, right.class.name);
    });
    return { month: query.month, items };
  }
}
