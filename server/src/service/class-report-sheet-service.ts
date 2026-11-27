import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { classReportFileName, renderClassReportPdf } from "../utils/class-report-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import { StudentReportService } from "./student-report-service";

// One student for one month, whole, for the sheet and the PDF. The report of the month must exist; it is read, never made.
export class ClassReportSheetService {
  static async forStudent(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<ClassReportSheetResponse> {
    const student = await StudentReportService.get(classId, month, studentId, principal);
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { id: true, name: true } });
    const report = await prismaClient.classReport.findUnique({ where: { class_id_month: { class_id: classId, month: new Date(`${month}-01T00:00:00.000Z`) } }, select: { id: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: report.id }, select: { subject_id: true, focus: true } });
    const focus = new Map(sections.map((row) => [row.subject_id, row.focus]));
    return {
      student: student.student,
      class: klass,
      month,
      status: student.status,
      subjects: student.subjects.map((entry) => ({ subject: entry.subject, scale: entry.scale, focus: focus.get(entry.subject.id) ?? "", objectives: entry.objectives, highlight: entry.highlight, levels: entry.levels })),
      areas_of_growth: student.areas_of_growth,
      goals_next_month: student.goals_next_month,
      classroom_support: student.classroom_support,
      parental_support: student.parental_support,
      closing: student.closing,
    };
  }

  // The download of the sheet: a file to keep, never shown in a page, and kept by no cache.
  static async pdf(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    const sheet = await ClassReportSheetService.forStudent(classId, month, studentId, principal);
    return { bytes: await renderClassReportPdf(sheet), headers: pdfHeaders(classReportFileName(sheet)) };
  }
}
