import { createHash } from "node:crypto";
import { LIMITS } from "../constants/limits";
import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepAttachmentType, IepEvidenceStatus } from "../generated/prisma/client";
import { mediaStorage, newMediaKey } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepEvidenceResponse } from "../model/iep-evidence-model";
import { parseIsoDate } from "../utils/date";
import { MEDIA_TYPE, sniffAttachmentType } from "../utils/file-type";
import { PhotoError, processEvidencePhoto } from "../utils/image-processing";
import { serializable } from "../utils/iep-transaction";
import type { IepAttachmentUploadRequest } from "../validation/iep-attachment-validation";
import { IepAccessService } from "./iep-access-service";
import { assertWeekApproved } from "./iep-week-plan-service";
import { assertPlanWeek, assertSchoolWeek, assertWeekStarted, evidenceForWrite, log, planForWriteIn, respond } from "./iep-evidence-service";

// Only the name of the file as a person wrote it, without folders and control characters, and never longer than the column.
export function cleanFileName(raw: string): string {
  const name = raw.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const clipped = name.slice(0, LIMITS.IEP_ATTACHMENT_NAME_MAX);
  return clipped === "" ? "file" : clipped;
}

export type IepAttachmentDownload = { bytes: Uint8Array; name: string; contentType: string };

// Private files of the weekly evidence: added by the teacher of the student while the week is a draft, read by the staff who may read
// the student, and taken away while it is a draft. Families have no way to them, and the place of a file is never told to anyone.
export class IepAttachmentService {
  private static async normalize(bytes: Uint8Array): Promise<Uint8Array> {
    try {
      return await processEvidencePhoto(bytes);
    } catch (error) {
      if (!(error instanceof PhotoError)) throw error;
      throw new ResponseError(400, error.reason === "TOO_SMALL" ? IepErrorMessage.ATTACHMENT_IMAGE_TOO_SMALL : IepErrorMessage.ATTACHMENT_IMAGE_UNREADABLE);
    }
  }

  // The bytes of a photo kept as every other: checked from the bytes, and made one size.
  static async prepare(file: File): Promise<Uint8Array> {
    if (file.size === 0) throw new ResponseError(400, IepErrorMessage.ATTACHMENT_NO_FILE);
    if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) throw new ResponseError(413, IepErrorMessage.ATTACHMENT_TOO_BIG);
    const original = new Uint8Array(await file.arrayBuffer());
    if (!sniffAttachmentType(original)) throw new ResponseError(400, IepErrorMessage.ATTACHMENT_TYPE);
    return IepAttachmentService.normalize(original);
  }

  // One copy of a prepared photo on the evidence of a plan's week, kept in its own place so taking one away leaves the others.
  static async store(planId: string, week: string, name: string, bytes: Uint8Array, principal: AuthPrincipal): Promise<string> {
    const found = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { student_id: true } });
    if (!found) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    const type = IepAttachmentType.WEBP;
    const key = newMediaKey(found.student_id);
    await mediaStorage.put(key, bytes);
    let created = "";
    try {
      await serializable(async (tx) => {
        const plan = await planForWriteIn(tx, planId);
        await assertWeekApproved(tx, planId, week);
        const existing = await evidenceForWrite(tx, planId, week);
        if (plan.closed_at !== null && !existing) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
        if (existing?.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
        const evidence = existing ?? (await tx.iepWeeklyEvidence.create({ data: { student_id: plan.student_id, plan_id: planId, week_starting: parseIsoDate(week), author_id: principal.user.id } }));
        if ((await tx.iepAttachment.count({ where: { evidence_id: evidence.id } })) >= LIMITS.IEP_ATTACHMENTS_MAX) throw new ResponseError(409, IepErrorMessage.ATTACHMENT_TOO_MANY);
        const row = await tx.iepAttachment.create({
          select: { id: true },
          data: {
            evidence_id: evidence.id,
            student_id: plan.student_id,
            uploaded_by_id: principal.user.id,
            original_name: name,
            content_type: type,
            size_bytes: bytes.length,
            checksum_sha256: createHash("sha256").update(bytes).digest("hex"),
            storage_key: key,
          },
        });
        // A photo is part of the report of the week: the entries are touched so a report built before it is stale.
        await tx.iepEvidenceEntry.updateMany({ where: { evidence_id: evidence.id }, data: { updated_at: new Date() } });
        await log(tx, plan.id, evidence.id, null, IepAction.ATTACHMENT_ADDED, principal, name);
        created = row.id;
      });
    } catch (error) {
      await mediaStorage.delete(key);
      throw error;
    }
    return created;
  }

  static async upload(planId: string, request: IepAttachmentUploadRequest, file: File, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!found) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    assertPlanWeek(found, request.week_starting);
    assertWeekStarted(request.week_starting);
    await assertSchoolWeek(found, request.week_starting);
    const bytes = await IepAttachmentService.prepare(file);
    await IepAttachmentService.store(planId, request.week_starting, cleanFileName(file.name), bytes, principal);
    return respond(planId, request.week_starting, principal);
  }

  // The file, for staff who may read the student. Always handed over as a download, never shown in the page.
  static async download(attachmentId: string, principal: AuthPrincipal): Promise<IepAttachmentDownload> {
    const row = await prismaClient.iepAttachment.findUnique({ where: { id: attachmentId }, select: { student_id: true, original_name: true, content_type: true, storage_key: true } });
    if (!row) throw new ResponseError(404, IepErrorMessage.ATTACHMENT_NOT_FOUND);
    await IepAccessService.assertCanRead(row.student_id, principal);
    const bytes = await mediaStorage.get(row.storage_key);
    if (!bytes) throw new ResponseError(404, IepErrorMessage.ATTACHMENT_NOT_FOUND);
    return { bytes, name: row.original_name, contentType: MEDIA_TYPE[row.content_type] };
  }

  static async remove(attachmentId: string, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const row = await prismaClient.iepAttachment.findUnique({
      where: { id: attachmentId },
      select: { id: true, student_id: true, original_name: true, storage_key: true, evidence: { select: { id: true, plan_id: true, week_starting: true, status: true } } },
    });
    if (!row) throw new ResponseError(404, IepErrorMessage.ATTACHMENT_NOT_FOUND);
    await IepAccessService.assertCanWrite(row.student_id, principal);
    await serializable(async (tx) => {
      const current = await tx.iepWeeklyEvidence.findUnique({ where: { id: row.evidence.id }, select: { status: true } });
      if (current?.status !== IepEvidenceStatus.DRAFT) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      await tx.iepAttachment.delete({ where: { id: row.id } });
      await tx.iepEvidenceEntry.updateMany({ where: { evidence_id: row.evidence.id }, data: { updated_at: new Date() } });
      await log(tx, row.evidence.plan_id, row.evidence.id, null, IepAction.ATTACHMENT_REMOVED, principal, row.original_name);
    });
    await mediaStorage.delete(row.storage_key);
    const week = row.evidence.week_starting.toISOString().slice(0, 10);
    return respond(row.evidence.plan_id, week, principal);
  }
}

