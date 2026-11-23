import { randomUUID } from "node:crypto";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage } from "../constants/iep";
import { IepProgramCommand, IepProgramErrorMessage, IepProgramSection } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import type { IepProgramAction, IepProgramStatus, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { emptySections, numberGoals, semesterInfo, type IepProgramListResponse, type IepProgramResponse } from "../model/iep-program-model";
import { choicesOf, unknownChoices, type Choice } from "../utils/iep-program-choices";
import { serializable } from "../utils/iep-transaction";
import type { IepProgramCommandRequest, IepProgramSections } from "../validation/iep-program-validation";
import { IepAccessService } from "./iep-access-service";

const programSelect = {
  id: true,
  student_id: true,
  status: true,
  version: true,
  content: true,
  submitted_at: true,
  approved_at: true,
  created_at: true,
  updated_at: true,
  student: { select: { id: true, nis: true, full_name: true } },
  semester: { select: { id: true, name: true, start_date: true, end_date: true } },
  created_by: { select: { email: true } },
  approved_by: { select: { email: true } },
} as const satisfies Prisma.IepProgramSelect;

type Row = Prisma.IepProgramGetPayload<{ select: typeof programSelect }>;

const sectionsOf = (row: { content: Prisma.JsonValue }) => row.content as unknown as IepProgramSections;

// Every goal and short term goal keeps one id from the day it is written: the weekly goals that follow it point to it.
function withIds(goals: IepProgramSections[IepProgramSection.GOALS]): IepProgramSections[IepProgramSection.GOALS] {
  return { ...goals, goals: goals.goals.map((goal) => ({ ...goal, id: goal.id ?? randomUUID(), short_goals: goal.short_goals.map((short) => ({ ...short, id: short.id ?? randomUUID() })) })) };
}

// What the IEP of a semester is: the program the weekly plans follow. The SE teacher writes it, the coordinator approves it, and the
// consent of the parents is recorded by the staff once it is with the coordinator.
export class IepProgramService {
  static async list(studentId: string, principal: AuthPrincipal): Promise<IepProgramListResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const rows = await prismaClient.iepProgram.findMany({
      where: { student_id: studentId },
      orderBy: [{ semester: { start_date: "desc" } }],
      select: { id: true, status: true, version: true, updated_at: true, semester: { select: { id: true, name: true } } },
      take: LIMITS.IEP_PAGE_SIZE_MAX,
    });
    return {
      items: rows.map((row) => ({ id: row.id, semester: row.semester, status: row.status, version: row.version, updated_at: row.updated_at.toISOString() })),
      can_create: await IepAccessService.canWrite(studentId, principal),
    };
  }

  static async create(studentId: string, request: { semester_id: string }, principal: AuthPrincipal): Promise<IepProgramResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    const id = await serializable(async (tx) => {
      const semester = await tx.semester.findUnique({ where: { id: request.semester_id }, select: { id: true } });
      if (!semester) throw new ResponseError(404, IepProgramErrorMessage.SEMESTER_NOT_FOUND);
      if ((await tx.iepProgram.count({ where: { student_id: studentId, semester_id: semester.id } })) > 0) throw new ResponseError(409, IepProgramErrorMessage.ALREADY_EXISTS);
      const created = await tx.iepProgram.create({
        data: { student_id: studentId, semester_id: semester.id, content: emptySections() as unknown as Prisma.InputJsonValue, created_by_id: principal.user.id },
        select: { id: true },
      });
      await tx.iepProgramChange.create({ data: { program_id: created.id, action: "CREATED", changed_by_id: principal.user.id } });
      return created.id;
    });
    return IepProgramService.get(id, principal);
  }

  static async get(id: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await prismaClient.iepProgram.findUnique({ where: { id }, select: programSelect });
    if (!row) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    await IepAccessService.assertCanRead(row.student_id, principal);
    return IepProgramService.toResponse(row, principal);
  }

  // Saves one section. The draft is written by the SE teacher; the consent is recorded by the SE teacher or the coordinator once the IEP
  // has left the draft. A choice from a list must be in the list of the school or already in the document.
  static async saveSection(id: string, section: IepProgramSection, data: IepProgramSections[IepProgramSection], expectedVersion: number, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await IepProgramService.find(id);
    await IepAccessService.assertCanRead(row.student_id, principal);
    const writer = await IepAccessService.canWrite(row.student_id, principal);
    const guide = await IepAccessService.canGuide(row.student_id, principal);
    if (section === IepProgramSection.CONSENT) {
      if (!writer && !guide) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (row.status === "DRAFT") throw new ResponseError(409, IepProgramErrorMessage.CONSENT_NOT_YET);
    } else {
      if (!writer) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (row.status !== "DRAFT") throw new ResponseError(409, IepProgramErrorMessage.NOT_DRAFT);
    }
    const next = section === IepProgramSection.GOALS ? withIds(data as IepProgramSections[IepProgramSection.GOALS]) : data;
    await IepProgramService.assertChoices(section, next, sectionsOf(row));
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id }, select: { version: true, status: true, content: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.version !== expectedVersion) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (current.status !== row.status) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const content = { ...sectionsOf(current), [section]: next };
      await tx.iepProgram.update({ where: { id }, data: { content: content as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
      await tx.iepProgramChange.create({ data: { program_id: id, action: "SECTION_SAVED", section, changed_by_id: principal.user.id } });
    });
    return IepProgramService.get(id, principal);
  }

  // Sending, approving, sending back and reopening. Going back or reopening needs a reason.
  static async command(id: string, request: IepProgramCommandRequest, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await IepProgramService.find(id);
    await IepAccessService.assertCanRead(row.student_id, principal);
    const reason = request.reason?.trim() ?? "";
    const send = request.command === IepProgramCommand.SUBMIT;
    if (send) await IepAccessService.assertCanWrite(row.student_id, principal);
    else await IepAccessService.assertCanGuide(row.student_id, principal);
    const plan: Record<IepProgramCommand, { from: IepProgramStatus; to: IepProgramStatus; action: IepProgramAction; wrong: IepProgramErrorMessage }> = {
      [IepProgramCommand.SUBMIT]: { from: "DRAFT", to: "IN_REVIEW", action: "SUBMITTED", wrong: IepProgramErrorMessage.NOT_DRAFT },
      [IepProgramCommand.APPROVE]: { from: "IN_REVIEW", to: "APPROVED", action: "APPROVED", wrong: IepProgramErrorMessage.NOT_IN_REVIEW },
      [IepProgramCommand.RETURN]: { from: "IN_REVIEW", to: "DRAFT", action: "RETURNED", wrong: IepProgramErrorMessage.NOT_IN_REVIEW },
      [IepProgramCommand.REOPEN]: { from: "APPROVED", to: "DRAFT", action: "REOPENED", wrong: IepProgramErrorMessage.NOT_APPROVED },
    };
    const step = plan[request.command];
    if (row.status !== step.from) throw new ResponseError(409, step.wrong);
    if ((request.command === IepProgramCommand.RETURN || request.command === IepProgramCommand.REOPEN) && reason === "") throw new ResponseError(400, IepProgramErrorMessage.REASON_REQUIRED);
    if (send && !IepProgramService.complete(sectionsOf(row))) throw new ResponseError(400, IepProgramErrorMessage.INCOMPLETE);
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id }, select: { version: true, status: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.version !== request.expected_version || current.status !== step.from) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const now = new Date();
      await tx.iepProgram.update({
        where: { id },
        data: {
          status: step.to,
          version: { increment: 1 },
          ...(send ? { submitted_at: now } : {}),
          ...(request.command === IepProgramCommand.APPROVE ? { approved_at: now, approved_by_id: principal.user.id } : {}),
          ...(request.command === IepProgramCommand.REOPEN || request.command === IepProgramCommand.RETURN ? { approved_at: null, approved_by_id: null } : {}),
        },
      });
      await tx.iepProgramChange.create({ data: { program_id: id, action: step.action, reason: reason === "" ? null : reason, changed_by_id: principal.user.id } });
    });
    return IepProgramService.get(id, principal);
  }

  // The reason for the IEP and one long term goal with a short term goal: what a coordinator needs to read it.
  static complete(content: IepProgramSections): boolean {
    return content[IepProgramSection.IDENTITY].need_basis !== null && content[IepProgramSection.GOALS].goals.some((goal) => goal.short_goals.length > 0);
  }

  private static async find(id: string): Promise<Row> {
    const row = await prismaClient.iepProgram.findUnique({ where: { id }, select: programSelect });
    if (!row) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    return row;
  }

  private static async assertChoices(section: IepProgramSection, next: IepProgramSections[IepProgramSection], stored: IepProgramSections) {
    const chosen = choicesOf(section, next as never);
    if (chosen.length === 0) return;
    const kinds = [...new Set(chosen.map((choice) => choice.kind))];
    const active = await prismaClient.iepCatalogItem.findMany({ where: { kind: { in: kinds }, is_active: true }, select: { kind: true, label: true } });
    const unknown = unknownChoices(chosen, choicesOf(section, stored[section] as never), active as Choice[]);
    if (unknown.length > 0) throw new ResponseError(400, IepProgramErrorMessage.NOT_IN_LIST);
  }

  private static async toResponse(row: Row, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const writer = await IepAccessService.canWrite(row.student_id, principal);
    const guide = await IepAccessService.canGuide(row.student_id, principal);
    const content = sectionsOf(row);
    return {
      id: row.id,
      student: row.student,
      semester: semesterInfo(row.semester),
      status: row.status,
      version: row.version,
      can_write: writer && row.status === "DRAFT",
      can_manage: guide,
      can_record_consent: (writer || guide) && row.status !== "DRAFT",
      content: { ...content, [IepProgramSection.GOALS]: numberGoals(content[IepProgramSection.GOALS]) },
      submitted_at: row.submitted_at?.toISOString() ?? null,
      approved_at: row.approved_at?.toISOString() ?? null,
      approved_by: row.approved_by?.email ?? null,
      created_by: row.created_by.email,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }
}
