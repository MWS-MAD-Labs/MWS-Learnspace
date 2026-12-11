import { ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ClassSubjectService } from "./class-subject-service";

// The subjects of a narrative that have to be marked done before it goes to the editor, read without making anything: the same rule as the narrative itself.
  // A monthly one has the subjects of its report; a Mid Semester or Semester one has every Central subject of the class.
  export class ClassNarrativeParts {
  static async needed(classId: string, kind: ClassReportKind, reportId: string | null): Promise<string[]> {
    const subjects = await ClassSubjectService.compose(classId);
    const written = new Set(subjects.filter((row) => row.writers.length > 0).map((row) => row.subject.id));
    if (kind !== ClassReportKind.MONTHLY) return subjects.filter((row) => written.has(row.subject.id)).map((row) => row.subject.id);
    if (!reportId) return [];
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: reportId }, select: { subject_id: true } });
    return sections.map((row) => row.subject_id).filter((id) => written.has(id));
  }
}
