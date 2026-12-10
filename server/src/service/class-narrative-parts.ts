import { ClassReportKind, ReportPillar } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ClassSubjectService } from "./class-subject-service";

// The subjects of a narrative that have to be marked done before it goes to the editor, read without making anything: the same rule as the narrative itself.
// A monthly one has the subjects of its report, a Mid Semester or Semester one the activities of the class; Passion is written by the mentor, so it has no writer here.
export class ClassNarrativeParts {
  static async needed(classId: string, kind: ClassReportKind, reportId: string | null): Promise<string[]> {
    const subjects = await ClassSubjectService.compose(classId);
    const pillars = new Map((await prismaClient.subject.findMany({ where: { id: { in: subjects.map((row) => row.subject.id) } }, select: { id: true, pillar: true } })).map((row) => [row.id, row.pillar]));
    const written = new Set(subjects.filter((row) => row.writers.length > 0 && pillars.get(row.subject.id) !== ReportPillar.PASSION).map((row) => row.subject.id));
    if (kind !== ClassReportKind.MONTHLY) return subjects.filter((row) => pillars.get(row.subject.id) != null && written.has(row.subject.id)).map((row) => row.subject.id);
    if (!reportId) return [];
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: reportId }, select: { subject_id: true } });
    return sections.map((row) => row.subject_id).filter((id) => written.has(id));
  }
}
