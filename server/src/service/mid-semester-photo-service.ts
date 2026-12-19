import type { PeriodKind } from "../constants/class-report";
import { ReportPhotoSlot, type ClassReportStatus } from "../generated/prisma/client";
import { createHash } from "node:crypto";
import { AuthErrorMessage } from "../constants/auth";
import { ClassReportErrorMessage, EDITABLE_STATUSES, MidSemesterErrorMessage, photosOpen } from "../constants/class-report";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAttachmentType } from "../generated/prisma/client";
import { mediaStorage, newMediaKey } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { MEDIA_TYPE, sniffAttachmentType } from "../utils/file-type";
import { serializable } from "../utils/iep-transaction";
import { PhotoError, processEvidencePhoto } from "../utils/image-processing";
import { ClassAccessService } from "./class-access-service";
import { cleanFileName } from "./iep-attachment-service";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { assertNarrativePhotosEditable } from "./class-narrative-photo-lock";

// Whose Gallery a photo is in: an activity, or an event of the narrative (Excellence).
export type GalleryOwner = { subject_id: string } | { event_id: string };

// A Gallery of an activity is open while the report is a draft; the photos of the homeroom teacher (the slots, the events) until it is sent, for the Final Check.
const openFor = (owner: GalleryOwner | "slot", report: { status: ClassReportStatus; delivery_state: string | null }) => (owner !== "slot" && "subject_id" in owner ? EDITABLE_STATUSES.includes(report.status) : photosOpen(report));

// The Gallery of an activity for a student of the Mid Semester report: up to a few photos, added by the teacher of the activity while the report can be
// written. A photo is kept as every photo of the school is: turned the right way up, cut to 4:3 and kept as WebP, with nothing of the camera in it.
export class MidSemesterPhotoService {
  private static async normalize(bytes: Uint8Array): Promise<Uint8Array> {
    try {
      return await processEvidencePhoto(bytes);
    } catch (error) {
      if (!(error instanceof PhotoError)) throw error;
      throw new ResponseError(400, error.reason === "TOO_SMALL" ? ClassReportErrorMessage.PHOTO_TOO_SMALL : ClassReportErrorMessage.PHOTO_UNREADABLE);
    }
  }

  private static async student(classId: string, studentId: string) {
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
  }

  static async upload(kind: PeriodKind, classId: string, semesterId: string, studentId: string, subjectId: string, file: File, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    await MidSemesterPhotoService.student(classId, studentId);
    await MidSemesterPhotoService.add(context.reportId, context, studentId, { subject_id: subjectId }, file, principal.user.id);
  }

  // The Gallery of an event: the homeroom teacher adds the photos of the student in it.
  private static async event(classId: string, context: { kind: PeriodKind; semester: { id: string } }, eventId: string) {
    const event = await prismaClient.classNarrativeEvent.findFirst({ where: { id: eventId, narrative: { class_id: classId, kind: context.kind, semester_id: context.semester.id } }, select: { id: true } });
    if (!event) throw new ResponseError(404, ClassNarrativeErrorMessage.EVENT_NOT_FOUND);
  }

  static async uploadEvent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, eventId: string, file: File, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    await MidSemesterPhotoService.assertHomeroom(classId, principal);
    await MidSemesterPhotoService.event(classId, context, eventId);
    await MidSemesterPhotoService.student(classId, studentId);
    await MidSemesterPhotoService.add(context.reportId, context, studentId, { event_id: eventId }, file, principal.user.id);
  }

  static async removeEvent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, eventId: string, photoId: string, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    await MidSemesterPhotoService.assertHomeroom(classId, principal);
    await MidSemesterPhotoService.dropOf(context.reportId, context, studentId, { event_id: eventId }, photoId);
  }

  static async downloadEvent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, eventId: string, photoId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; contentType: string }> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return MidSemesterPhotoService.readOf(context.reportId, studentId, { event_id: eventId }, photoId);
  }

  // The part of an upload after the assigned teacher has been checked.
  static async add(reportId: string, report: { status: ClassReportStatus; delivery_state: string | null }, studentId: string, owner: GalleryOwner, file: File, userId: string): Promise<void> {
    if (!openFor(owner, report)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable(reportId);
    if (file.size === 0) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) throw new ResponseError(413, ClassReportErrorMessage.PHOTO_TOO_BIG);
    const original = new Uint8Array(await file.arrayBuffer());
    if (!sniffAttachmentType(original)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_TYPE);
    const bytes = await MidSemesterPhotoService.normalize(original);
    const key = newMediaKey(studentId);
    await mediaStorage.put(key, bytes);
    try {
      await serializable(async (tx) => {
        const current = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { status: true, delivery_state: true } });
        if (!openFor(owner, current)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
        const existing = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
        const row = existing ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
        // Gallery capacity is shared by all activity and Excellence photos of one student.
        const count = await tx.classReportPhoto.count({ where: { student_report_id: row.id, slot: null, OR: [{ subject_id: { not: null } }, { event_id: { not: null } }] } });
        if (count >= LIMITS.MID_GALLERY_PHOTOS_MAX) throw new ResponseError(409, MidSemesterErrorMessage.GALLERY_FULL);
        await tx.classReportPhoto.create({
          data: { student_report_id: row.id, ...owner, uploaded_by_id: userId, original_name: cleanFileName(file.name), size_bytes: bytes.length, checksum_sha256: createHash("sha256").update(bytes).digest("hex"), storage_key: key, is_main: false },
        });
      });
    } catch (error) {
      await mediaStorage.delete(key);
      throw error;
    }
  }

  private static async photoOf(reportId: string, studentId: string, owner: GalleryOwner, photoId: string) {
    const photo = await prismaClient.classReportPhoto.findFirst({ where: { id: photoId, ...owner, student_report: { report_id: reportId, student_id: studentId } }, select: { id: true, storage_key: true } });
    if (!photo) throw new ResponseError(404, ClassReportErrorMessage.PHOTO_NOT_FOUND);
    return photo;
  }

  static async remove(kind: PeriodKind, classId: string, semesterId: string, studentId: string, subjectId: string, photoId: string, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    await MidSemesterPhotoService.drop(context.reportId, context, studentId, subjectId, photoId);
  }

  static async drop(reportId: string, report: { status: ClassReportStatus; delivery_state: string | null }, studentId: string, subjectId: string, photoId: string): Promise<void> {
    await MidSemesterPhotoService.dropOf(reportId, report, studentId, { subject_id: subjectId }, photoId);
  }

  private static async dropOf(reportId: string, report: { status: ClassReportStatus; delivery_state: string | null }, studentId: string, owner: GalleryOwner, photoId: string): Promise<void> {
    const photo = await MidSemesterPhotoService.photoOf(reportId, studentId, owner, photoId);
    if (!openFor(owner, report)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable(reportId);
    await prismaClient.classReportPhoto.delete({ where: { id: photo.id } });
    await mediaStorage.delete(photo.storage_key);
  }

  // The file, for the staff who may read the report; it goes out inline and is kept by no cache.
  static async download(kind: PeriodKind, classId: string, semesterId: string, studentId: string, subjectId: string, photoId: string, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; contentType: string }> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return MidSemesterPhotoService.read(context.reportId, studentId, subjectId, photoId);
  }

  static async read(reportId: string, studentId: string, subjectId: string, photoId: string): Promise<{ bytes: Uint8Array; contentType: string }> {
    return MidSemesterPhotoService.readOf(reportId, studentId, { subject_id: subjectId }, photoId);
  }

  private static async readOf(reportId: string, studentId: string, owner: GalleryOwner, photoId: string): Promise<{ bytes: Uint8Array; contentType: string }> {
    const photo = await MidSemesterPhotoService.photoOf(reportId, studentId, owner, photoId);
    const bytes = await mediaStorage.get(photo.storage_key);
    if (!bytes) throw new ResponseError(404, ClassReportErrorMessage.PHOTO_NOT_FOUND);
    return { bytes, contentType: MEDIA_TYPE[IepAttachmentType.WEBP] };
  }

  // The two photos of a student that are not in a gallery: the formal one of the cover and the signature one of the Life @ Millennia WS page. Adding one
  // replaces the one of its slot; the homeroom teacher adds it.
  private static async assertHomeroom(classId: string, principal: AuthPrincipal) {
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(await ClassAccessService.isHomeroom(classId, principal))) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
  }

  static async uploadMain(kind: PeriodKind, classId: string, semesterId: string, studentId: string, slot: ReportPhotoSlot, file: File, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    await MidSemesterPhotoService.assertHomeroom(classId, principal);
    await MidSemesterPhotoService.student(classId, studentId);
    if (!openFor("slot", context)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable(context.reportId);
    if (file.size === 0) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) throw new ResponseError(413, ClassReportErrorMessage.PHOTO_TOO_BIG);
    const original = new Uint8Array(await file.arrayBuffer());
    if (!sniffAttachmentType(original)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_TYPE);
    const bytes = await MidSemesterPhotoService.normalize(original);
    const key = newMediaKey(studentId);
    await mediaStorage.put(key, bytes);
    let replaced: string[] = [];
    try {
      replaced = await serializable(async (tx) => {
        const current = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true, delivery_state: true } });
        if (!openFor("slot", current)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
        const existing = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { id: true } });
        const row = existing ?? (await tx.studentReport.create({ data: { report_id: context.reportId, student_id: studentId, version: 0 }, select: { id: true } }));
        const old = await tx.classReportPhoto.findMany({ where: { student_report_id: row.id, slot }, select: { id: true, storage_key: true } });
        await tx.classReportPhoto.deleteMany({ where: { id: { in: old.map((photo) => photo.id) } } });
        await tx.classReportPhoto.create({
          data: { student_report_id: row.id, subject_id: null, uploaded_by_id: principal.user.id, original_name: cleanFileName(file.name), size_bytes: bytes.length, checksum_sha256: createHash("sha256").update(bytes).digest("hex"), storage_key: key, is_main: true, slot },
        });
        return old.map((photo) => photo.storage_key);
      });
    } catch (error) {
      await mediaStorage.delete(key);
      throw error;
    }
    for (const gone of replaced) await mediaStorage.delete(gone);
  }

  private static async mainOf(reportId: string, studentId: string, slot: ReportPhotoSlot) {
    const photo = await prismaClient.classReportPhoto.findFirst({ where: { slot, student_report: { report_id: reportId, student_id: studentId } }, select: { id: true, storage_key: true } });
    if (!photo) throw new ResponseError(404, MidSemesterErrorMessage.PHOTO_MAIN_NOT_FOUND);
    return photo;
  }

  static async removeMain(kind: PeriodKind, classId: string, semesterId: string, studentId: string, slot: ReportPhotoSlot, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    await MidSemesterPhotoService.assertHomeroom(classId, principal);
    const photo = await MidSemesterPhotoService.mainOf(context.reportId, studentId, slot);
    if (!openFor("slot", context)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    await assertNarrativePhotosEditable(context.reportId);
    await prismaClient.classReportPhoto.delete({ where: { id: photo.id } });
    await mediaStorage.delete(photo.storage_key);
  }

  static async downloadMain(kind: PeriodKind, classId: string, semesterId: string, studentId: string, slot: ReportPhotoSlot, principal: AuthPrincipal): Promise<{ bytes: Uint8Array; contentType: string }> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const photo = await MidSemesterPhotoService.mainOf(context.reportId, studentId, slot);
    const bytes = await mediaStorage.get(photo.storage_key);
    if (!bytes) throw new ResponseError(404, ClassReportErrorMessage.PHOTO_NOT_FOUND);
    return { bytes, contentType: MEDIA_TYPE[IepAttachmentType.WEBP] };
  }
}
