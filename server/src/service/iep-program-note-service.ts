import { IepErrorMessage } from "../constants/iep";
import { IepProgramErrorMessage } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepProgramAction, IepProgramNoteStatus, IepProgramStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgramResponse } from "../model/iep-program-model";
import { serializable } from "../utils/iep-transaction";
import type { IepProgramNoteRequest } from "../validation/iep-program-validation";
import { IepAccessService } from "./iep-access-service";
import { IepProgramReviewService } from "./iep-program-review-service";
import { IepProgramService } from "./iep-program-service";

const noteSelect = { id: true, program_id: true, section: true, text: true, status: true, sent_at: true, reply_to_id: true, author_id: true, program: { select: { id: true, status: true, student_id: true, review_phase: true } } } as const satisfies Prisma.IepProgramNoteSelect;

// The points a reviewer (the coordinator, where the unit has no phases set) asks to revise in a section of a Plan IEP, sent together when the revision is requested. A point does not raise
// the version of the IEP: it changes no section, and the SE teacher who is writing one keeps what they typed.
export class IepProgramNoteService {
  // A point, or the reply to one the SE teacher found unclear, which is about the same section.
  static async add(programId: string, request: IepProgramNoteRequest, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const program = await prismaClient.iepProgram.findUnique({ where: { id: programId }, select: { id: true, status: true, student_id: true, review_phase: true } });
    if (!program) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    await IepProgramReviewService.assertReviewer(program, principal);
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id: programId }, select: { status: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.status !== IepProgramStatus.IN_REVIEW) throw new ResponseError(409, IepProgramErrorMessage.NOT_IN_REVIEW);
      if (request.reply_to) {
        const asked = await IepProgramNoteService.read(tx, request.reply_to);
        if (asked.program_id !== programId || asked.section !== request.section) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
        if (asked.status !== IepProgramNoteStatus.UNCLEAR) throw new ResponseError(409, IepProgramErrorMessage.NOTE_NOT_UNCLEAR);
        await tx.iepProgramNote.update({ where: { id: asked.id }, data: { status: IepProgramNoteStatus.REPLIED } });
      }
      await tx.iepProgramNote.create({ data: { program_id: programId, section: request.section, text: request.text, reply_to_id: request.reply_to ?? null, author_id: principal.user.id } });
      await IepProgramNoteService.record(tx, { program_id: programId, section: request.section, text: request.text }, IepProgramAction.NOTE_ADDED, principal);
    });
    return IepProgramService.get(programId, principal);
  }

  // The coordinator who wrote a point changes its words until it is sent.
  static async edit(noteId: string, text: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.mine(noteId, principal);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.unsent(tx, noteId);
      await tx.iepProgramNote.update({ where: { id: noteId }, data: { text } });
      await IepProgramNoteService.record(tx, { ...note, text }, IepProgramAction.NOTE_EDITED, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  // Any reviewer of the phase takes out a point that is not sent yet, so none is left holding back the approval. The point it replied to is unclear again.
  static async withdraw(noteId: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.find(noteId);
    await IepProgramReviewService.assertReviewer(found.program, principal);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.unsent(tx, noteId);
      if (note.reply_to_id) await tx.iepProgramNote.update({ where: { id: note.reply_to_id }, data: { status: IepProgramNoteStatus.UNCLEAR } });
      await tx.iepProgramNote.delete({ where: { id: noteId } });
      await IepProgramNoteService.record(tx, note, IepProgramAction.NOTE_WITHDRAWN, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  // The SE teacher says a point was dealt with, also after asking about it.
  static async resolve(noteId: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    return IepProgramNoteService.answer(noteId, [IepProgramNoteStatus.OPEN, IepProgramNoteStatus.UNCLEAR], { status: IepProgramNoteStatus.RESOLVED, resolved_at: new Date(), resolved_by_id: principal.user.id }, IepProgramAction.NOTE_RESOLVED, principal);
  }

  // The SE teacher asks what a point means; the coordinator reads the question once the IEP is sent again.
  static async ask(noteId: string, question: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    return IepProgramNoteService.answer(noteId, [IepProgramNoteStatus.OPEN], { status: IepProgramNoteStatus.UNCLEAR, question }, IepProgramAction.NOTE_ASKED, principal);
  }

  // The coordinator keeps the section as it is and closes an unclear point.
  static async close(noteId: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.find(noteId);
    await IepProgramReviewService.assertReviewer(found.program, principal);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.read(tx, noteId);
      if (note.program.status !== IepProgramStatus.IN_REVIEW) throw new ResponseError(409, IepProgramErrorMessage.NOT_IN_REVIEW);
      if (note.status !== IepProgramNoteStatus.UNCLEAR) throw new ResponseError(409, IepProgramErrorMessage.NOTE_NOT_UNCLEAR);
      await tx.iepProgramNote.update({ where: { id: noteId }, data: { status: IepProgramNoteStatus.CLOSED, resolved_at: new Date(), resolved_by_id: principal.user.id } });
      await IepProgramNoteService.record(tx, note, IepProgramAction.NOTE_CLOSED, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  private static async answer(noteId: string, from: IepProgramNoteStatus[], data: Prisma.IepProgramNoteUncheckedUpdateInput, action: IepProgramAction, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.find(noteId);
    await IepAccessService.assertCanWrite(found.program.student_id, principal);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.read(tx, noteId);
      // One that is not sent yet is not known to the SE teacher.
      if (note.sent_at === null) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
      if (note.program.status !== IepProgramStatus.DRAFT) throw new ResponseError(409, IepProgramErrorMessage.NOT_DRAFT);
      if (!from.includes(note.status)) throw new ResponseError(409, IepProgramErrorMessage.NOTE_ANSWERED);
      await tx.iepProgramNote.update({ where: { id: noteId }, data });
      await IepProgramNoteService.record(tx, note, action, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  private static async mine(noteId: string, principal: AuthPrincipal) {
    const note = await IepProgramNoteService.find(noteId);
    await IepProgramReviewService.assertReviewer(note.program, principal);
    if (note.author_id !== principal.user.id) throw new ResponseError(403, IepErrorMessage.NOTE_NOT_YOURS);
    return note;
  }

  private static async find(noteId: string) {
    const note = await prismaClient.iepProgramNote.findUnique({ where: { id: noteId }, select: noteSelect });
    if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
    return note;
  }

  private static async read(tx: Prisma.TransactionClient, noteId: string) {
    const note = await tx.iepProgramNote.findUnique({ where: { id: noteId }, select: noteSelect });
    if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
    return note;
  }

  private static async unsent(tx: Prisma.TransactionClient, noteId: string) {
    const note = await IepProgramNoteService.read(tx, noteId);
    if (note.sent_at !== null) throw new ResponseError(409, IepProgramErrorMessage.NOTE_SENT);
    return note;
  }

  private static async record(tx: Prisma.TransactionClient, note: { program_id: string; section: string; text: string }, action: IepProgramAction, principal: AuthPrincipal) {
    await tx.iepProgramChange.create({ data: { program_id: note.program_id, action, section: note.section, reason: note.text.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
  }
}
