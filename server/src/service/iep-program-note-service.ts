import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage } from "../constants/iep";
import { IepProgramErrorMessage } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepProgramAction, IepProgramStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgramResponse } from "../model/iep-program-model";
import { serializable } from "../utils/iep-transaction";
import type { IepProgramNoteRequest } from "../validation/iep-program-validation";
import { IepAccessService } from "./iep-access-service";
import { IepProgramService } from "./iep-program-service";

const noteSelect = { id: true, program_id: true, section: true, text: true, author_id: true, resolved_at: true, program: { select: { status: true, student_id: true } } } as const satisfies Prisma.IepProgramNoteSelect;

// What the coordinator asks to change in a section of a Plan IEP. A note does not raise the version of the IEP: it changes no section, and
// the SE teacher who is writing one keeps what they typed.
export class IepProgramNoteService {
  static async add(programId: string, request: IepProgramNoteRequest, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const program = await prismaClient.iepProgram.findUnique({ where: { id: programId }, select: { student_id: true } });
    if (!program) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    await IepAccessService.assertCanGuide(program.student_id, principal);
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id: programId }, select: { status: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.status !== IepProgramStatus.IN_REVIEW) throw new ResponseError(409, IepProgramErrorMessage.NOT_IN_REVIEW);
      await tx.iepProgramNote.create({ data: { program_id: programId, section: request.section, text: request.text, author_id: principal.user.id } });
      await IepProgramNoteService.record(tx, { program_id: programId, section: request.section, text: request.text }, IepProgramAction.NOTE_ADDED, principal);
    });
    return IepProgramService.get(programId, principal);
  }

  // The SE teacher says a note was dealt with while the IEP is a draft, the coordinator while it is with them.
  static async resolve(noteId: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.find(noteId);
    const studentId = found.program.student_id;
    await IepAccessService.assertCanRead(studentId, principal);
    const writer = await IepAccessService.canWrite(studentId, principal);
    const guide = await IepAccessService.canGuide(studentId, principal);
    if (!writer && !guide) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.openNote(tx, noteId);
      const { status } = note.program;
      const mine = (writer && status === IepProgramStatus.DRAFT) || (guide && status === IepProgramStatus.IN_REVIEW);
      if (!mine) throw new ResponseError(409, writer ? IepProgramErrorMessage.NOT_DRAFT : IepProgramErrorMessage.NOT_IN_REVIEW);
      await tx.iepProgramNote.update({ where: { id: noteId }, data: { resolved_at: new Date(), resolved_by_id: principal.user.id } });
      await IepProgramNoteService.record(tx, note, IepProgramAction.NOTE_RESOLVED, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  // The coordinator who wrote a note takes it back while it is still open.
  static async withdraw(noteId: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const found = await IepProgramNoteService.find(noteId);
    await IepAccessService.assertCanGuide(found.program.student_id, principal);
    if (found.author_id !== principal.user.id) throw new ResponseError(403, IepErrorMessage.NOTE_NOT_YOURS);
    await serializable(async (tx) => {
      const note = await IepProgramNoteService.openNote(tx, noteId);
      await tx.iepProgramNote.delete({ where: { id: noteId } });
      await IepProgramNoteService.record(tx, note, IepProgramAction.NOTE_WITHDRAWN, principal);
    });
    return IepProgramService.get(found.program_id, principal);
  }

  private static async find(noteId: string) {
    const note = await prismaClient.iepProgramNote.findUnique({ where: { id: noteId }, select: noteSelect });
    if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
    return note;
  }

  private static async openNote(tx: Prisma.TransactionClient, noteId: string) {
    const note = await tx.iepProgramNote.findUnique({ where: { id: noteId }, select: noteSelect });
    if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
    if (note.resolved_at !== null) throw new ResponseError(409, IepErrorMessage.NOTE_RESOLVED);
    return note;
  }

  private static async record(tx: Prisma.TransactionClient, note: { program_id: string; section: string; text: string }, action: IepProgramAction, principal: AuthPrincipal) {
    await tx.iepProgramChange.create({ data: { program_id: note.program_id, action, section: note.section, reason: note.text.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
  }
}
