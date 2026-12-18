import { subjectForStudent } from "../constants/religion";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportSheetResponse, ReportObjective } from "../model/class-report-model";
import { classReportFileName, renderClassReportPdf } from "../utils/class-report-pdf";
import { fillTokens, monthLabel, tokenValues } from "../utils/narrative-tokens";
import { pdfHeaders } from "../utils/pdf-kit";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { ClassReportPhotoService } from "./class-report-photo-service";
import { StudentProfileService } from "./student-profile-service";
import { StudentReportService } from "./student-report-service";
import { SubjectScaleService } from "./subject-scale-service";

// One student for one month, whole, for the sheet and the PDF. The report of the month must exist; it is read, never made.
export class ClassReportSheetService {
  static async forStudent(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<ClassReportSheetResponse> {
    // The access, and that the student is in the class and the report exists, are asked of the student's own report.
    await StudentReportService.get(classId, month, studentId, principal);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: new Date(`${month}-01T00:00:00.000Z`) } }, select: { id: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    return ClassReportSheetService.build(report.id, studentId);
  }

  // The sheet of a student made from what is kept, with no one asking: for the sheet that is read, and for the copy that is kept when the report is shared.
  static async build(reportId: string, studentId: string): Promise<ClassReportSheetResponse> {
    const report = await prismaClient.classReport.findUniqueOrThrow({
      where: { id: reportId },
      select: { month: true, status: true, focus_general: true, class: { select: { id: true, name: true } }, subjects: { select: { subject_id: true, subject_name: true, scale: true, focus: true, objectives: true } } },
    });
    const { religion, religion_other, ...student } = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { id: true, full_name: true, nick_name: true, gender: true, religion: true, religion_other: true } });
    const row = await prismaClient.studentReport.findUnique({
      where: { report_id_student_id: { report_id: reportId, student_id: studentId } },
      select: { highlights: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true, subjects: { select: { subject_id: true, highlight: true, levels: true } }, photos: { orderBy: [{ is_main: "desc" }, { created_at: "asc" }], select: { id: true, original_name: true, is_main: true } } },
    });
    const names = await SubjectScaleService.forReportId(reportId);
    const subjects = report.subjects
      .map((section) => {
        const own = row?.subjects.find((entry) => entry.subject_id === section.subject_id);
        const shown = subjectForStudent(section.subject_name, section.objectives as unknown as ReportObjective[], { religion, religion_other });
        return { subject: { id: section.subject_id, name: shown.name }, scale: section.scale, level_names: names[section.scale], focus: section.focus, objectives: shown.objectives, highlight: own?.highlight ?? "", levels: (own?.levels ?? {}) as Record<string, number> };
      })
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const found = await StudentProfileService.of(report.class.id, studentId);
    const month = report.month.toISOString().slice(0, 7);
    // The learning focus is one text for the class; the words in it that change for each student are put in for this one.
    const focus = report.focus_general.includes("{") ? fillTokens(report.focus_general, tokenValues({ full_name: student.full_name, class_label: (await reportSheetMeta(prismaClient, studentId)).class_label }, await reportPeople(prismaClient, studentId), monthLabel(month))) : report.focus_general;
    return {
      student,
      class: report.class,
      ...(found ? { profile: found.profile } : {}),
      month,
      status: report.status,
      focus_general: focus,
      subjects,
      highlights: row?.highlights ?? "",
      areas_of_growth: row?.areas_of_growth ?? "",
      goals_next_month: row?.goals_next_month ?? "",
      classroom_support: row?.classroom_support ?? "",
      parental_support: row?.parental_support ?? "",
      closing: row?.closing ?? "",
      photos: (row?.photos ?? []).map((photo) => ({ id: photo.id, name: photo.original_name, is_main: photo.is_main })),
    };
  }

  // The download of the sheet: a file to keep, never shown in a page, and kept by no cache.
  static async pdf(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    const sheet = await ClassReportSheetService.forStudent(classId, month, studentId, principal);
    return { bytes: await renderClassReportPdf(sheet, await ClassReportPhotoService.forPdf(sheet)), headers: pdfHeaders(classReportFileName(sheet)) };
  }
}
