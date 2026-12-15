import { ReportPhotoSlot } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ClassReportPhotoService } from "./class-report-photo-service";

// What a report is checked for after approval, before it goes to the families: a monthly one, a highlight photo of every student; a Mid Semester or Semester
// one, the formal and the signature photo of every student and a photo of each student in every event of Excellence.
export enum FinalCheckKey {
  HIGHLIGHTS = "HIGHLIGHTS",
  FORMAL = "FORMAL",
  SIGNATURE = "SIGNATURE",
  EXCELLENCE = "EXCELLENCE",
}

export type FinalCheck = { key: FinalCheckKey; have: number; total: number };

export class ReportFinalCheckService {
  static async of(reportId: string): Promise<FinalCheck[]> {
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { class_id: true, kind: true, semester_id: true } });
    const students = (await prismaClient.student.findMany({ where: { class_id: report.class_id, is_active: true }, select: { id: true } })).map((row) => row.id);
    const total = students.length;
    if (report.kind === "MONTHLY") return [{ key: FinalCheckKey.HIGHLIGHTS, have: total - (await ClassReportPhotoService.studentsWithoutPhoto(reportId)).length, total }];
    const photos = await prismaClient.classReportPhoto.findMany({ where: { student_report: { report_id: reportId, student_id: { in: students } } }, select: { slot: true, event_id: true, student_report: { select: { student_id: true } } } });
    const count = (has: (studentId: string) => boolean) => students.filter(has).length;
    const holds = (studentId: string, match: (photo: (typeof photos)[number]) => boolean) => photos.some((photo) => photo.student_report.student_id === studentId && match(photo));
    const checks: FinalCheck[] = [
      { key: FinalCheckKey.FORMAL, have: count((id) => holds(id, (photo) => photo.slot === ReportPhotoSlot.FORMAL)), total },
      { key: FinalCheckKey.SIGNATURE, have: count((id) => holds(id, (photo) => photo.slot === ReportPhotoSlot.SIGNATURE)), total },
    ];
    const events = report.semester_id ? await prismaClient.classNarrativeEvent.findMany({ where: { narrative: { class_id: report.class_id, kind: report.kind, semester_id: report.semester_id } }, select: { id: true } }) : [];
    if (events.length > 0) checks.push({ key: FinalCheckKey.EXCELLENCE, have: count((id) => events.every((event) => holds(id, (photo) => photo.event_id === event.id))), total });
    return checks;
  }

  // Something is still short: the report waits, scheduled, until it is not.
  static async short(reportId: string): Promise<boolean> {
    return (await ReportFinalCheckService.of(reportId)).some((check) => check.have < check.total);
  }
}
