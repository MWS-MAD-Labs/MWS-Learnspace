import { ClassNarrativeErrorMessage, NarrativeRevisionStatus } from "../constants/class-narrative";
import { mediaStorage } from "../lib/media-storage";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeDecision } from "../generated/prisma/client";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { formatIsoDate, todayIn } from "../utils/date";
import { unknownTokens } from "../utils/narrative-tokens";
import { serializable } from "../utils/iep-transaction";
import type { SaveNarrativeEventRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService, isPeriod, revisionItems, WRITABLE, type NarrativeTarget, type Tx } from "./class-narrative-service";

// The events of a Mid Semester or Semester narrative (Independence Day): the homeroom teacher adds them, writes one text for every student, and marks
// each as done; the narrative goes to the editor once every subject and every event is.
export class ClassNarrativeEventService {
  private static async context(target: NarrativeTarget, principal: AuthPrincipal) {
    if (!isPeriod(target.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.EVENTS_ONLY_PERIOD);
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !context.homeroom.includes(principal.claims.sub)) throw new ResponseError(403, ClassNarrativeErrorMessage.NOT_EVENT_WRITER);
    return context;
  }

  private static async writable(tx: Tx, context: Awaited<ReturnType<typeof ClassNarrativeService.context>>) {
    const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
    return narrative;
  }

  private static async own(tx: Tx, narrativeId: string, eventId: string) {
    const event = await tx.classNarrativeEvent.findFirst({ where: { id: eventId, narrative_id: narrativeId }, select: { id: true, text: true, version: true, done_at: true } });
    if (!event) throw new ResponseError(404, ClassNarrativeErrorMessage.EVENT_NOT_FOUND);
    return event;
  }

  static async add(target: NarrativeTarget, request: SaveNarrativeEventRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeEventService.context(target, principal);
    await serializable(async (tx) => {
      const narrative =
        (await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true } })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const count = await tx.classNarrativeEvent.count({ where: { narrative_id: narrative.id } });
      if (count >= LIMITS.NARRATIVE_EVENTS_MAX) throw new ResponseError(409, ClassNarrativeErrorMessage.EVENTS_FULL);
      const last = await tx.classNarrativeEvent.findFirst({ where: { narrative_id: narrative.id }, orderBy: { position: "desc" }, select: { position: true } });
      await tx.classNarrativeEvent.create({ data: { narrative_id: narrative.id, title: request.title, text: request.text, position: (last?.position ?? -1) + 1, updated_by_id: principal.user.id } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // A stale version is refused, and a done event is reopened first.
  static async save(target: NarrativeTarget, eventId: string, request: SaveNarrativeEventRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeEventService.context(target, principal);
    await serializable(async (tx) => {
      const narrative = await ClassNarrativeEventService.writable(tx, context);
      const event = await ClassNarrativeEventService.own(tx, narrative.id, eventId);
      if (event.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (event.done_at) throw new ResponseError(409, ClassNarrativeErrorMessage.EVENT_DONE);
      await tx.classNarrativeEvent.update({ where: { id: event.id }, data: { title: request.title, text: request.text, version: { increment: 1 }, updated_by_id: principal.user.id } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // Taking an event away may leave every other part done: the narrative then goes to the editor.
  static async remove(target: NarrativeTarget, eventId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeEventService.context(target, principal);
    // The photos of its Gallery go with it: the rows in the same step, the files once it is done.
    const keys = await serializable(async (tx) => {
      const narrative = await ClassNarrativeEventService.writable(tx, context);
      const event = await ClassNarrativeEventService.own(tx, narrative.id, eventId);
      const photos = await tx.classReportPhoto.findMany({ where: { event_id: event.id }, select: { storage_key: true } });
      await tx.classReportPhoto.deleteMany({ where: { event_id: event.id } });
      await tx.classNarrativeEvent.delete({ where: { id: event.id } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
      return photos.map((photo) => photo.storage_key);
    });
    for (const key of keys) await mediaStorage.delete(key);
    return ClassNarrativeService.get(target, principal);
  }

  static async markDone(target: NarrativeTarget, eventId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeEventService.context(target, principal);
    if (formatIsoDate(context.monthKey) > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_STARTED);
    await serializable(async (tx) => {
      const narrative = await ClassNarrativeEventService.writable(tx, context);
      const event = await ClassNarrativeEventService.own(tx, narrative.id, eventId);
      if (event.text.trim() === "") throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_READY);
      if (unknownTokens(event.text, context.sections.map((row) => row.subject_name)).length > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.UNKNOWN_TOKEN);
      const latest = await tx.classNarrativeReview.findFirst({ where: { narrative_id: narrative.id, decision: ClassNarrativeDecision.REVISION_REQUESTED }, orderBy: { created_at: "desc" }, select: { comment: true } });
      if (latest && revisionItems(latest.comment).some((item) => item.status === NarrativeRevisionStatus.OPEN && item.target.scope === "EVENT" && item.target.event_id === eventId)) throw new ResponseError(409, ClassNarrativeErrorMessage.REVISION_PENDING);
      await tx.classNarrativeEvent.update({ where: { id: event.id }, data: { done_at: new Date() } });
      await ClassNarrativeService.submitWhenDone(tx, narrative, context, principal.user.id, false);
    });
    return ClassNarrativeService.get(target, principal);
  }

  // While it waits for the editor, reopening pulls the narrative back.
  static async reopen(target: NarrativeTarget, eventId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeEventService.context(target, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      await ClassNarrativeEventService.own(tx, narrative.id, eventId);
      await ClassNarrativeService.pullBack(tx, narrative, principal.user.id);
      await tx.classNarrativeEvent.update({ where: { id: eventId }, data: { done_at: null } });
    });
    return ClassNarrativeService.get(target, principal);
  }
}
