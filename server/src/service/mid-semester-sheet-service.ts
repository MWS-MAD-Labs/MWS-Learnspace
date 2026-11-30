import { ClassReportErrorMessage } from "../constants/class-report";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import { mediaStorage } from "../lib/media-storage";
import type { AuthPrincipal } from "../model/auth-model";
import type { MidSemesterSheetResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { midSemesterFileName, renderMidSemesterPdf } from "../utils/mid-semester-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import { reportPeople } from "./iep-report-query";
import { MidSemesterReportService } from "./mid-semester-report-service";
import sharp from "sharp";

// The Mid Semester report of one student as it is read and printed: the profile on the cover, then the activities under their pillars with the gallery of each.
// It is read, not made: a report that was never opened has no sheet.
export class MidSemesterSheetService {
  static async forStudent(classId: string, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<MidSemesterSheetResponse> {
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const report = await MidSemesterReportService.student(classId, semesterId, studentId, principal);
    const row = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId }, select: { birth_date: true, address: true, phone: true, class: { select: { name: true } } } });
    if (!row) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    const people = await reportPeople(prismaClient, studentId);
    const parent = (relationship: "FATHER" | "MOTHER") => people.guardians.find((guardian) => guardian.relationship === relationship)?.name ?? null;
    return {
      student: { id: report.student.id, full_name: report.student.full_name, nick_name: report.student.nick_name },
      class: { name: row.class?.name ?? "", label: report.class_label ?? row.class?.name ?? "" },
      semester: report.semester,
      status: report.status,
      profile: { birth_date: row.birth_date ? formatIsoDate(row.birth_date) : null, father: parent("FATHER"), mother: parent("MOTHER"), phone: row.phone, address: row.address },
      pillars: report.pillars,
    };
  }

  // The bytes of the photos of the gallery as JPEG for the PDF, which has no WebP, at the size the page shows them. One gone from the storage is left out.
  private static async photos(sheet: MidSemesterSheetResponse): Promise<Map<string, Uint8Array>> {
    const photos = new Map<string, Uint8Array>();
    for (const photo of sheet.pillars.flatMap((group) => group.activities.flatMap((activity) => activity.photos))) {
      const row = await prismaClient.classReportPhoto.findUnique({ where: { id: photo.id }, select: { storage_key: true } });
      const bytes = row ? await mediaStorage.get(row.storage_key) : null;
      if (bytes) photos.set(photo.id, new Uint8Array(await sharp(bytes).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()));
    }
    return photos;
  }

  static async pdf(classId: string, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    const sheet = await MidSemesterSheetService.forStudent(classId, semesterId, studentId, principal);
    return { bytes: await renderMidSemesterPdf(sheet, await MidSemesterSheetService.photos(sheet)), headers: pdfHeaders(midSemesterFileName(sheet)) };
  }
}
