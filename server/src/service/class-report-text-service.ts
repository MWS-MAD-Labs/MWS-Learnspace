import { ClassReportErrorMessage, ClassReportTextField, TEXT_FIELDS } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { Prisma, type ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { serializable } from "../utils/iep-transaction";
import { ClassSubjectService } from "./class-subject-service";
import type { SaveLevelTextRequest } from "../validation/class-report-validation";

// One kept text: for a part of a report of a kind, at a level (0 when the part has none), for a subject or for every subject (`subject_id` null).
export type ClassReportTextResponse = { kind: ClassReportKind; field: ClassReportTextField; level: number; subject_id: string | null; text: string; version: number };

type Row = { kind: ClassReportKind; field: string; level: number; subject_key: string; text: string; version: number };

const toResponse = (row: Row): ClassReportTextResponse => ({ kind: row.kind, field: row.field as ClassReportTextField, level: row.level, subject_id: row.subject_key === "" ? null : row.subject_key, text: row.text, version: row.version });

// Where a kept text may be: a part the kind of report has, a level only for a part with levels (1 to 3 for them), a subject only for a part that is about a subject.
function assertPlace(kind: ClassReportKind, field: ClassReportTextField, level: number, subjectId: string | null) {
  const part = TEXT_FIELDS[kind].find((item) => item.field === field);
  const levelFits = part ? (part.leveled ? level >= 1 && level <= 3 : level === 0) : false;
  if (!part || !levelFits || (subjectId !== null && !part.perSubject)) throw new ResponseError(400, ClassReportErrorMessage.INVALID_TEXT_PART);
}

// The words each teacher keeps for the parts of the class reports, to put into what is written of a student and then change. Each kind of report has its own set,
// a part may have words for a subject besides the words for every subject, and a teacher sees and changes only their own. What goes into a report is a copy.
export class ClassReportTextService {
  static async list(kind: ClassReportKind, principal: AuthPrincipal): Promise<{ items: ClassReportTextResponse[] }> {
    const rows = await prismaClient.classReportText.findMany({ where: { owner_id: principal.user.id, kind }, orderBy: [{ field: "asc" }, { level: "asc" }, { subject_key: "asc" }], take: LIMITS.REPORT_TEXTS_PER_TEACHER_MAX });
    return { items: rows.map(toResponse) };
  }

  // The subjects the teacher writes in any class of theirs, so words can be kept for one of them: the subjects they teach and the ones they hold as a homeroom teacher.
  static async subjects(principal: AuthPrincipal): Promise<{ items: { id: string; name: string }[] }> {
    const sub = principal.claims.sub;
    const classes = await prismaClient.teachingAssignment.findMany({ where: { member_person_id: sub, class: { is_active: true } }, select: { class_id: true }, distinct: ["class_id"], take: 100 });
    const found = new Map<string, string>();
    for (const row of classes) {
      for (const entry of await ClassSubjectService.compose(row.class_id)) if (entry.writers.some((writer) => writer.person_id === sub)) found.set(entry.subject.id, entry.subject.name);
    }
    return { items: [...found].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)) };
  }

  // Writes the text the first time, and changes it after with the version that was read.
  static async save(kind: ClassReportKind, field: ClassReportTextField, level: number, subjectId: string | null, request: SaveLevelTextRequest, principal: AuthPrincipal): Promise<ClassReportTextResponse> {
    assertPlace(kind, field, level, subjectId);
    const owner_id = principal.user.id;
    const subject_key = subjectId ?? "";
    if (subjectId && !(await prismaClient.subject.findUnique({ where: { id: subjectId }, select: { id: true } }))) throw new ResponseError(404, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    const row = await serializable(async (tx) => {
      const key = { owner_id_kind_field_level_subject_key: { owner_id, kind, field, level, subject_key } };
      const found = await tx.classReportText.findUnique({ where: key, select: { id: true, version: true } });
      if (!found) {
        if (request.expected_version !== undefined) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
        if ((await tx.classReportText.count({ where: { owner_id } })) >= LIMITS.REPORT_TEXTS_PER_TEACHER_MAX) throw new ResponseError(409, ClassReportErrorMessage.TOO_MANY_TEXTS);
        try {
          return await tx.classReportText.create({ data: { owner_id, kind, field, level, subject_key, text: request.text } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
          throw error;
        }
      }
      if (found.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      return tx.classReportText.update({ where: { id: found.id }, data: { text: request.text, version: { increment: 1 } } });
    });
    return toResponse(row);
  }

  static async clear(kind: ClassReportKind, field: ClassReportTextField, level: number, subjectId: string | null, principal: AuthPrincipal): Promise<void> {
    assertPlace(kind, field, level, subjectId);
    const removed = await prismaClient.classReportText.deleteMany({ where: { owner_id: principal.user.id, kind, field, level, subject_key: subjectId ?? "" } });
    if (removed.count === 0) throw new ResponseError(404, ClassReportErrorMessage.TEXT_NOT_FOUND);
  }
}
