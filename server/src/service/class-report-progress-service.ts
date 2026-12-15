import { ATTENTION_MIN_SUBJECTS, ClassReportStatus, ReportProgress, ReportRailStage } from "../constants/class-report";
import { ClassNarrativeStatus, ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportProgressResponse, ReportObjective, ReportProgressSubject } from "../model/class-report-model";
import { formatIsoDate } from "../utils/date";
import { ClassAccessService } from "./class-access-service";
import { StudentReportService } from "./student-report-service";
import { SubjectScaleService } from "./subject-scale-service";

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const round2 = (value: number) => Math.round(value * 100) / 100;

// How the class stands in its monthly reports: for each month the levels its students stand at in each subject, and for one month how far the
// report is written and which students stand at the first level in several subjects.
export class ClassReportProgressService {
  static async forClass(classId: string, month: string | undefined, principal: AuthPrincipal): Promise<ClassReportProgressResponse> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, full_name: true } });
    const active = new Set(students.map((student) => student.id));
    // Only the reports of a month: a Mid Semester or Semester report starts on the first day of a month too, and would read as that month again.
    const reports = await prismaClient.classReport.findMany({
      where: { class_id: classId, kind: ClassReportKind.MONTHLY },
      orderBy: { month: "asc" },
      select: {
        month: true,
        status: true,
        subjects: { select: { subject_id: true, subject_name: true, scale: true, objectives: true } },
        students: { select: { student_id: true, subjects: { select: { subject_id: true, levels: true } } } },
      },
    });

    // Where the narrative of each month stands and whether any of it is done, so a month that is being written shows it before it goes to the editor.
    const narratives = await prismaClient.classNarrative.findMany({ where: { class_id: classId, kind: ClassReportKind.MONTHLY }, select: { month: true, status: true, summary_done_at: true, subject_scales: true, subjects: { select: { done_at: true } } } });
    const narrativeOf = new Map(narratives.map((row) => [formatIsoDate(row.month).slice(0, 7), row]));
    // The names of the levels: those a month was approved with, else the ones of the unit now.
    const unitNames = await SubjectScaleService.ofClass(classId);

    // The level of a student in a subject: the mean of the objectives marked, rounded; none when nothing is marked.
    const levelsOf = (report: (typeof reports)[number]) => {
      const byStudent = new Map<string, Map<string, number>>();
      for (const section of report.subjects) {
        const ids = (section.objectives as unknown as ReportObjective[]).map((objective) => objective.id);
        for (const student of report.students) {
          if (!active.has(student.student_id)) continue;
          const levels = (student.subjects.find((row) => row.subject_id === section.subject_id)?.levels ?? {}) as Record<string, number>;
          const marked = ids.filter((id) => levels[id] !== undefined).map((id) => levels[id]!);
          if (marked.length === 0) continue;
          const own = byStudent.get(section.subject_id) ?? new Map<string, number>();
          own.set(student.student_id, mean(marked));
          byStudent.set(section.subject_id, own);
        }
      }
      return byStudent;
    };

    const months = reports.map((report) => {
      const levels = levelsOf(report);
      const names = SubjectScaleService.kept(narrativeOf.get(formatIsoDate(report.month).slice(0, 7))?.subject_scales) ?? unitNames;
      const subjects = report.subjects
        .map((section): ReportProgressSubject => {
          const means = [...(levels.get(section.subject_id)?.values() ?? [])];
          const level_names = names[section.scale];
          const counts = level_names.map(() => 0);
          for (const value of means) counts[Math.min(level_names.length, Math.max(1, Math.round(value))) - 1]! += 1;
          return { subject_id: section.subject_id, name: section.subject_name, scale: section.scale, level_names, marked_students: means.length, levels: counts, average: means.length === 0 ? null : round2(mean(means)) };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      const key = formatIsoDate(report.month).slice(0, 7);
      const narrative = narrativeOf.get(key) ?? null;
      const started = narrative !== null && (narrative.status !== ClassNarrativeStatus.DRAFT || narrative.summary_done_at !== null || narrative.subjects.some((row) => row.done_at !== null));
      const stage = report.status === ClassReportStatus.APPROVED ? ReportRailStage.FULL : started || report.status !== ClassReportStatus.DRAFT ? ReportRailStage.HALF : ReportRailStage.NONE;
      return { month: key, status: report.status, narrative_status: narrative?.status ?? null, stage, students: students.length, subjects };
    });

    const chosen = month ?? months.at(-1)?.month ?? null;
    const report = reports.find((row) => formatIsoDate(row.month).slice(0, 7) === chosen);
    if (!chosen || !report) return { month: chosen, months, completion: null, attention: [] };

    const overview = await StudentReportService.overview(classId, chosen, principal);
    const subjectsDone = overview.subjects.filter((subject) => overview.students.length > 0 && overview.students.every((row) => row.subjects[subject.id] === ReportProgress.DONE)).length;
    const studentsDone = overview.students.filter((row) => row.homeroom === ReportProgress.DONE && Object.values(row.subjects).every((value) => value === ReportProgress.DONE)).length;
    const levels = levelsOf(report);
    const names = new Map(report.subjects.map((section) => [section.subject_id, section.subject_name]));
    const attention = students
      .map((student) => ({
        student,
        subjects: [...levels.entries()].filter(([, own]) => Math.round(own.get(student.id) ?? 0) === 1).map(([subjectId]) => names.get(subjectId)!).sort((a, b) => a.localeCompare(b)),
      }))
      .filter((row) => row.subjects.length >= ATTENTION_MIN_SUBJECTS)
      .sort((a, b) => b.subjects.length - a.subjects.length || a.student.full_name.localeCompare(b.student.full_name));
    return {
      month: chosen,
      months,
      completion: { students: overview.students.length, students_done: studentsDone, subjects: overview.subjects.length, subjects_done: subjectsDone, status: report.status },
      attention,
    };
  }
}
