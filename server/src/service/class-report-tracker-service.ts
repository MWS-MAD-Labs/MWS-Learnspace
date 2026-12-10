import { ClassReportKind } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportTrackerCell, ClassReportTrackerResponse } from "../model/class-report-model";
import { formatIsoDate } from "../utils/date";
import type { ClassReportTrackerQuery } from "../validation/class-report-validation";
import { UnitScopeService } from "./unit-scope-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const monthEnd = (month: string) => {
  const start = monthStart(month);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
};
const EMPTY: ClassReportTrackerCell = { narrative_status: null, delivery_state: null, send_on: null };
const byText = (left: string, right: string) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });

export class ClassReportTrackerService {
  // Every active class in the reach of the person, with where its monthly report of the month and the two reports of the semester of that month stand.
  static async tracker(query: ClassReportTrackerQuery, principal: AuthPrincipal): Promise<ClassReportTrackerResponse> {
    const scope = await UnitScopeService.of(principal);
    const classes = await prismaClient.class.findMany({
      where: { is_active: true, ...UnitScopeService.classWhere(scope) },
      select: { id: true, name: true, academic_year_id: true, grade: { select: { name: true, unit: { select: { name: true } } } } },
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
    const narratives = await prismaClient.classNarrative.findMany({ where: reportWhere, select: { class_id: true, kind: true, semester_id: true, status: true } });
    const reports = await prismaClient.classReport.findMany({ where: reportWhere, select: { class_id: true, kind: true, semester_id: true, delivery_state: true, send_on: true } });
    const homeroom = await prismaClient.teachingAssignment.findMany({
      where: { class_id: { in: ids }, role: TeacherRole.HOMEROOM },
      select: { class_id: true, member_person_id: true, member_name: true },
      orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }],
    });

    const key = (classId: string, kind: ClassReportKind, semesterId: string | null) => `${classId}:${kind}:${kind === ClassReportKind.MONTHLY ? "" : (semesterId ?? "")}`;
    const narrativeOf = new Map(narratives.map((row) => [key(row.class_id, row.kind, row.semester_id), row.status]));
    const reportOf = new Map(reports.map((row) => [key(row.class_id, row.kind, row.semester_id), row]));
    const cell = (classId: string, kind: ClassReportKind, semesterId: string | null): ClassReportTrackerCell => {
      const report = reportOf.get(key(classId, kind, semesterId));
      const status = narrativeOf.get(key(classId, kind, semesterId)) ?? null;
      if (!report && status === null) return EMPTY;
      return { narrative_status: status, delivery_state: report?.delivery_state ?? null, send_on: report?.send_on ? formatIsoDate(report.send_on) : null };
    };

    const items = classes.map((klass) => {
      const semester = semesterOf.get(klass.academic_year_id) ?? null;
      return {
        class: { id: klass.id, name: klass.name, grade_name: klass.grade.name, unit_name: klass.grade.unit?.name ?? null },
        homeroom: homeroom.filter((row) => row.class_id === klass.id).map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
        semester,
        reports: {
          monthly: cell(klass.id, ClassReportKind.MONTHLY, null),
          mid_semester: semester ? cell(klass.id, ClassReportKind.MID_SEMESTER, semester.id) : null,
          semester: semester ? cell(klass.id, ClassReportKind.SEMESTER, semester.id) : null,
        },
      };
    });
    // Unit first (classes without one last), then grade, then class, as the list of classes.
    items.sort((left, right) => {
      if ((left.class.unit_name === null) !== (right.class.unit_name === null)) return left.class.unit_name === null ? 1 : -1;
      return byText(left.class.unit_name ?? "", right.class.unit_name ?? "") || byText(left.class.grade_name, right.class.grade_name) || byText(left.class.name, right.class.name);
    });
    return { month: query.month, items };
  }
}
