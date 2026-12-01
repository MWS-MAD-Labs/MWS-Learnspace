import type { PeriodKind } from "../constants/class-report";
import { ClassReportErrorMessage, ClassReportStatus } from "../constants/class-report";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import { mediaStorage } from "../lib/media-storage";
import type { AuthPrincipal } from "../model/auth-model";
import type { MidSemesterSheetResponse, MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { CIRCLE, midSemesterFileName, renderMidSemesterPdf } from "../utils/mid-semester-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import { MidSemesterReportService } from "./mid-semester-report-service";
import sharp from "sharp";

// The Mid Semester report of one student as it is read and printed: the profile on the cover, then the activities under their pillars with the gallery of each.
// It is read, not made: a report that was never opened has no sheet.
export class MidSemesterSheetService {
  static async forStudent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<MidSemesterSheetResponse> {
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const report = await MidSemesterReportService.student(kind, classId, semesterId, studentId, principal);
    return MidSemesterSheetService.assemble(classId, studentId, report);
  }

  // The sheet made from what is kept, with no one asking: for the copy that is kept when the report is shared with the guardians.
  static async build(reportId: string, studentId: string): Promise<MidSemesterSheetResponse> {
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { class_id: true, semester_id: true, kind: true } });
    const kind = report.kind as PeriodKind;
    const context = await MidSemesterReportService.contextOf(kind, report.class_id, report.semester_id!);
    return MidSemesterSheetService.assemble(report.class_id, studentId, await MidSemesterReportService.compose(report.class_id, studentId, context, null));
  }

  private static async assemble(classId: string, studentId: string, report: MidStudentReportResponse): Promise<MidSemesterSheetResponse> {
    const row = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId }, select: { birth_date: true, address: true, class: { select: { name: true } } } });
    if (!row) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    // The father and the mother with the number of each; the first of each kind, the primary one first.
    const parents = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true, relationship: { in: ["FATHER", "MOTHER"] } }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }], select: { relationship: true, full_name: true, phone: true } });
    const parent = (relationship: "FATHER" | "MOTHER") => parents.find((guardian) => guardian.relationship === relationship);
    return {
      student: { id: report.student.id, full_name: report.student.full_name, nick_name: report.student.nick_name },
      class: { name: row.class?.name ?? "", label: report.class_label ?? row.class?.name ?? "" },
      semester: report.semester,
      status: report.status,
      profile: { birth_date: row.birth_date ? formatIsoDate(row.birth_date) : null, father: parent("FATHER")?.full_name ?? null, mother: parent("MOTHER")?.full_name ?? null, father_phone: parent("FATHER")?.phone ?? null, mother_phone: parent("MOTHER")?.phone ?? null, address: row.address },
      health: { height_cm: report.health.height_cm, weight_kg: report.health.weight_kg, bmi: report.health.bmi, measures_known: report.health.measures_known, attendance: report.health.attendance, vaccines: report.health.vaccines, health_info: report.health.health_info, dietary_habits: report.health.dietary_habits },
      formal_photo: report.formal_photo,
      main_photo: report.main_photo,
      mtss: report.mtss,
      pillars: report.pillars,
    };
  }

  // The bytes of the photos of the gallery as JPEG for the PDF, which has no WebP, at the size the page shows them. One gone from the storage is left out.
  static async photos(sheet: MidSemesterSheetResponse): Promise<Map<string, Uint8Array>> {
    const photos = new Map<string, Uint8Array>();
    const ids = [...(sheet.main_photo ? [sheet.main_photo] : []), ...(sheet.formal_photo ? [sheet.formal_photo] : []), ...sheet.pillars.flatMap((group) => group.activities.flatMap((activity) => activity.photos))];
    for (const photo of ids) {
      const row = await prismaClient.classReportPhoto.findUnique({ where: { id: photo.id }, select: { storage_key: true } });
      const bytes = row ? await mediaStorage.get(row.storage_key) : null;
      if (!bytes) continue;
      photos.set(photo.id, new Uint8Array(await sharp(bytes).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()));
      // The formal photo is also cut to the circle of the cover.
      if (photo.id === sheet.formal_photo?.id) {
        const mask = Buffer.from('<svg width="432" height="432"><circle cx="216" cy="216" r="216" fill="#fff"/></svg>');
        photos.set(CIRCLE, new Uint8Array(await sharp(bytes).resize(432, 432, { fit: "cover" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer()));
      }
    }
    return photos;
  }

  // The PDF of a copy kept as it was, for the guardian who reads it.
  static async pdfOf(sheet: MidSemesterSheetResponse, inline = false): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    return { bytes: await renderMidSemesterPdf(sheet, await MidSemesterSheetService.photos(sheet)), headers: pdfHeaders(midSemesterFileName(sheet), inline) };
  }

  // `family` is the sheet as the guardians get it: never marked a draft.
  static async pdf(kind: PeriodKind, classId: string, semesterId: string, studentId: string, principal: AuthPrincipal, inline = false, family = false): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
    const found = await MidSemesterSheetService.forStudent(kind, classId, semesterId, studentId, principal);
    const sheet = family ? { ...found, status: ClassReportStatus.APPROVED } : found;
    return { bytes: await renderMidSemesterPdf(sheet, await MidSemesterSheetService.photos(sheet)), headers: pdfHeaders(midSemesterFileName(sheet), inline) };
  }
}
