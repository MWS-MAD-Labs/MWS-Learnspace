import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { mediaStorage } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { parseIsoDate } from "../utils/date";
import type { IepWeekPhotoRemoveQuery, IepWeekPhotoStudentsRequest, IepWeekPhotoUploadRequest } from "../validation/iep-week-photo-validation";
import { IepAttachmentService, cleanFileName } from "./iep-attachment-service";
import { assertWeekStarted } from "./iep-evidence-service";
import { targetsOf, type Target } from "./iep-week-narrative-service";

export type IepWeekPhotoResponse = {
  key: string;
  name: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
  uploaded_by: string;
  students: { student_id: string; attachment_id: string }[];
};

type Copy = { id: string; student_id: string; original_name: string; content_type: string; size_bytes: number; checksum_sha256: string; created_at: Date; storage_key: string; uploaded_by: { email: string } };

function assertWriter(principal: AuthPrincipal) {
  if (!principal.user.permissions.includes(Permission.IEP_WRITE)) throw new ResponseError(403, IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
}

async function copiesOf(targets: Target[], week: string): Promise<Copy[]> {
  return prismaClient.iepAttachment.findMany({
    where: { evidence: { plan_id: { in: targets.map((t) => t.plan_id) }, week_starting: parseIsoDate(week) } },
    select: { id: true, student_id: true, original_name: true, content_type: true, size_bytes: true, checksum_sha256: true, created_at: true, storage_key: true, uploaded_by: { select: { email: true } } },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
  });
}

// One photo is the copies that share its bytes: each student keeps a copy of their own, so a report never depends on another student's.
function grouped(copies: Copy[]): IepWeekPhotoResponse[] {
  const photos = new Map<string, IepWeekPhotoResponse>();
  for (const copy of copies) {
    const found = photos.get(copy.checksum_sha256);
    if (found) found.students.push({ student_id: copy.student_id, attachment_id: copy.id });
    else
      photos.set(copy.checksum_sha256, {
        key: copy.checksum_sha256,
        name: copy.original_name,
        content_type: copy.content_type,
        size_bytes: copy.size_bytes,
        created_at: copy.created_at.toISOString(),
        uploaded_by: copy.uploaded_by.email,
        students: [{ student_id: copy.student_id, attachment_id: copy.id }],
      });
  }
  return [...photos.values()];
}

function pick(targets: Target[], ids: string[]): Target[] {
  const byId = new Map(targets.map((t) => [t.student_id, t]));
  return ids.map((id) => byId.get(id) ?? (() => { throw new ResponseError(400, IepErrorMessage.PHOTO_STUDENT_UNKNOWN); })());
}

// The photos of the week written once for the students of the teacher, then kept on each student's evidence.
export class IepWeekPhotoService {
  static async list(week: string, principal: AuthPrincipal): Promise<{ week_starting: string; photos: IepWeekPhotoResponse[] }> {
    const targets = await targetsOf(week, principal);
    return { week_starting: week, photos: grouped(await copiesOf(targets, week)) };
  }

  static async upload(request: IepWeekPhotoUploadRequest, file: File, principal: AuthPrincipal) {
    assertWriter(principal);
    assertWeekStarted(request.week_starting);
    const targets = pick(await targetsOf(request.week_starting, principal), request.student_ids);
    if (targets.some((t) => t.locked)) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
    const bytes = await IepAttachmentService.prepare(file);
    await IepWeekPhotoService.copyTo(targets, request.week_starting, cleanFileName(file.name), bytes, principal);
    return IepWeekPhotoService.list(request.week_starting, principal);
  }

  // All or none: when one student cannot take the photo, the copies already made are taken away.
  private static async copyTo(targets: Target[], week: string, name: string, bytes: Uint8Array, principal: AuthPrincipal) {
    const made: string[] = [];
    try {
      for (const target of targets) made.push(await IepAttachmentService.store(target.plan_id, week, name, bytes, principal));
    } catch (error) {
      for (const id of made) await IepAttachmentService.remove(id, principal).catch(() => undefined);
      throw error;
    }
  }

  static async retag(request: IepWeekPhotoStudentsRequest, principal: AuthPrincipal) {
    assertWriter(principal);
    const targets = await targetsOf(request.week_starting, principal);
    const wanted = pick(targets, request.student_ids);
    const copies = (await copiesOf(targets, request.week_starting)).filter((c) => c.checksum_sha256 === request.key);
    if (copies.length === 0) throw new ResponseError(404, IepErrorMessage.PHOTO_NOT_FOUND);
    const have = new Set(copies.map((c) => c.student_id));
    const adding = wanted.filter((t) => !have.has(t.student_id));
    const dropping = copies.filter((c) => !request.student_ids.includes(c.student_id));
    if (adding.some((t) => t.locked) || dropping.some((c) => targets.find((t) => t.student_id === c.student_id)?.locked)) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
    if (adding.length > 0) {
      const source = copies[0]!;
      const bytes = await mediaStorage.get(source.storage_key);
      if (!bytes) throw new ResponseError(404, IepErrorMessage.PHOTO_NOT_FOUND);
      await IepWeekPhotoService.copyTo(adding, request.week_starting, source.original_name, bytes, principal);
    }
    for (const copy of dropping) await IepAttachmentService.remove(copy.id, principal);
    return IepWeekPhotoService.list(request.week_starting, principal);
  }

  static async remove(query: IepWeekPhotoRemoveQuery, principal: AuthPrincipal) {
    assertWriter(principal);
    const targets = await targetsOf(query.week_starting, principal);
    const copies = (await copiesOf(targets, query.week_starting)).filter((c) => c.checksum_sha256 === query.key);
    if (copies.length === 0) throw new ResponseError(404, IepErrorMessage.PHOTO_NOT_FOUND);
    if (targets.some((t) => t.locked && copies.some((c) => c.student_id === t.student_id))) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
    for (const copy of copies) await IepAttachmentService.remove(copy.id, principal);
    return IepWeekPhotoService.list(query.week_starting, principal);
  }
}
