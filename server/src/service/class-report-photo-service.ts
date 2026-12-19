import { createHash } from "node:crypto";
import sharp from "sharp";
import { AuthErrorMessage } from "../constants/auth";
import { ClassReportErrorMessage, photosOpen } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAttachmentType } from "../generated/prisma/client";
import { mediaStorage, newMediaKey } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { MEDIA_TYPE, sniffAttachmentType } from "../utils/file-type";
import { serializable } from "../utils/iep-transaction";
import { PhotoError, processEvidencePhoto } from "../utils/image-processing";
import { ClassAccessService } from "./class-access-service";
import { cleanFileName } from "./iep-attachment-service";
import { assertNarrativePhotosEditable } from "./class-narrative-photo-lock";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);

// The photos of the highlights of the month of a student, in the report of the student: added by the homeroom teacher while the report can be written,
// read by the staff who read the report, and never shown to anyone by the place of the file. A photo is kept as every photo of the school is: turned
// the right way up, cut to 4:3 and kept as WebP, with nothing of the camera in it.
export class ClassReportPhotoService {
  // The active students of the class of a monthly report who have no highlight photo yet: none may be left before it is sent.
  static async studentsWithoutPhoto(reportId: string): Promise<string[]> {
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { class_id: true } });
    const students = await prismaClient.student.findMany({ where: { class_id: report.class_id, is_active: true }, select: { id: true } });
    const rows = await prismaClient.classReportPhoto.findMany({ where: { student_report: { report_id: reportId } }, distinct: ["student_report_id"], select: { student_report: { select: { student_id: true } } } });
    const have = new Set(rows.map((row) => row.student_report.student_id));
    return students.map((student) => student.id).filter((id) => !have.has(id));
  }

  // The photos of a student's report as the sheet lists them: the main one first, then the oldest.
  private static async context(classId: string, month: string, studentId: string) {
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true, delivery_state: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return report;
  }

  private static async assertMayWrite(classId: string, principal: AuthPrincipal) {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(await ClassAccessService.isHomeroom(classId, principal))) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
  }

  private static async normalize(bytes: Uint8Array): Promise<Uint8Array> {
    try {
      return await processEvidencePhoto(bytes);
    } catch (error) {
      if (!(error instanceof PhotoError)) throw error;
      throw new ResponseError(400, error.reason === "TOO_SMALL" ? ClassReportErrorMessage.PHOTO_TOO_SMALL : ClassReportErrorMessage.PHOTO_UNREADABLE);
    }
  }

  static async upload(classId: string, month: string, studentId: string, file: File, principal: AuthPrincipal): Promise<void> {
    await ClassReportPhotoService.assertMayWrite(classId, principal);
    const report = await ClassReportPhotoService.context(classId, month, studentId);
    if (!photosOpen(report)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable(report.id);
    if (file.size === 0) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) throw new ResponseError(413, ClassReportErrorMessage.PHOTO_TOO_BIG);
    const original = new Uint8Array(await file.arrayBuffer());
    if (!sniffAttachmentType(original)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_TYPE);
    const bytes = await ClassReportPhotoService.normalize(original);
    const key = newMediaKey(studentId);
    await mediaStorage.put(key, bytes);
    try {
      await serializable(async (tx) => {
        const current = await tx.classReport.findUniqueOrThrow({ where: { id: report.id }, select: { status: true, delivery_state: true } });
        if (!photosOpen(current)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
        // The report of the student may not exist yet: it is made empty, as when a subject teacher writes first, and its version stays 0.
        const existing = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: report.id, student_id: studentId } }, select: { id: true } });
        const row = existing ?? (await tx.studentReport.create({ data: { report_id: report.id, student_id: studentId, version: 0 }, select: { id: true } }));
        const count = await tx.classReportPhoto.count({ where: { student_report_id: row.id } });
        if (count >= LIMITS.REPORT_PHOTOS_MAX) throw new ResponseError(409, ClassReportErrorMessage.PHOTO_TOO_MANY);
        await tx.classReportPhoto.create({
          data: { student_report_id: row.id, uploaded_by_id: principal.user.id, original_name: cleanFileName(file.name), size_bytes: bytes.length, checksum_sha256: createHash("sha256").update(bytes).digest("hex"), storage_key: key, is_main: count === 0 },
        });
      });
    } catch (error) {
      await mediaStorage.delete(key);
      throw error;
    }
  }

  // The photo of a student of this class and month, or 404.
  private static async photoOf(classId: string, month: string, studentId: string, photoId: string) {
    const photo = await prismaClient.classReportPhoto.findFirst({
      where: { id: photoId, student_report: { student_id: studentId, report: { class_id: classId, month: monthStart(month) } } },
      select: { id: true, student_report_id: true, is_main: true, original_name: true, storage_key: true, student_report: { select: { report: { select: { status: true, delivery_state: true } } } } },
    });
    if (!photo) throw new ResponseError(404, ClassReportErrorMessage.PHOTO_NOT_FOUND);
    return photo;
  }

  static async remove(classId: string, month: string, studentId: string, photoId: string, principal: AuthPrincipal): Promise<void> {
    await ClassReportPhotoService.assertMayWrite(classId, principal);
    const photo = await ClassReportPhotoService.photoOf(classId, month, studentId, photoId);
    if (!photosOpen(photo.student_report.report)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable((await ClassReportPhotoService.context(classId, month, studentId)).id);
    await serializable(async (tx) => {
      await tx.classReportPhoto.delete({ where: { id: photo.id } });
      // When the main one goes, the oldest that is left takes its place.
      if (photo.is_main) {
        const next = await tx.classReportPhoto.findFirst({ where: { student_report_id: photo.student_report_id }, orderBy: { created_at: "asc" }, select: { id: true } });
        if (next) await tx.classReportPhoto.update({ where: { id: next.id }, data: { is_main: true } });
      }
    });
    await mediaStorage.delete(photo.storage_key);
  }

  static async setMain(classId: string, month: string, studentId: string, photoId: string, principal: AuthPrincipal): Promise<void> {
    await ClassReportPhotoService.assertMayWrite(classId, principal);
    const photo = await ClassReportPhotoService.photoOf(classId, month, studentId, photoId);
    if (!photosOpen(photo.student_report.report)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable((await ClassReportPhotoService.context(classId, month, studentId)).id);
    await serializable(async (tx) => {
      await tx.classReportPhoto.updateMany({ where: { student_report_id: photo.student_report_id }, data: { is_main: false } });
      await tx.classReportPhoto.update({ where: { id: photo.id }, data: { is_main: true } });
    });
  }

  // The file, for the staff who may read the report. It is shown in the sheet, so it goes out inline, and is kept by no cache.
  static async download(classId: string, month: string, studentId: string, photoId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; contentType: string }> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const photo = await ClassReportPhotoService.photoOf(classId, month, studentId, photoId);
    const bytes = await mediaStorage.get(photo.storage_key);
    if (!bytes) throw new ResponseError(404, ClassReportErrorMessage.PHOTO_NOT_FOUND);
    return { bytes, contentType: MEDIA_TYPE[IepAttachmentType.WEBP] };
  }

  // The bytes of the photos of a sheet as JPEG for the PDF, which has no WebP, at the size the sheet shows them. One gone from the storage is left out.
  static async forPdf(sheet: Pick<ClassReportSheetResponse, "photos">): Promise<Map<string, Uint8Array>> {
    const photos = new Map<string, Uint8Array>();
    for (const photo of sheet.photos) {
      const row = await prismaClient.classReportPhoto.findUnique({ where: { id: photo.id }, select: { storage_key: true } });
      const bytes = row ? await mediaStorage.get(row.storage_key) : null;
      if (bytes) photos.set(photo.id, new Uint8Array(await sharp(bytes).resize({ width: 800, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()));
    }
    return photos;
  }
}
