import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { classSubjectsPath, iepCatalogActivePath, iepCatalogItemPath, iepCatalogPath, iepProgramCommandPath, iepProgramNoteAskPath, iepProgramNoteClosePath, iepProgramNotePath, iepProgramNoteResolvePath, iepProgramNotesPath, iepProgramPath, iepProgramSectionPath, iepStudentProgramsPath, type ApiUrl } from "#lib/constants/api.ts";
import type { IepCatalogKind, IepProgramCommand, IepProgramSection } from "#lib/constants/iep-program.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { catalogItemResponseSchema, catalogResponseSchema, programListResponseSchema, programResponseSchema, type IepCatalogItem, type IepProgram, type IepProgramList } from "#lib/validation/iep-program.ts";
import { classSubjectsResponseSchema, type ClassSubject } from "#lib/validation/roster.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseProgram = (body: unknown): IepProgram | null => programResponseSchema.safeParse(body).data?.data ?? null;
const parseItem = (body: unknown): IepCatalogItem | null => catalogItemResponseSchema.safeParse(body).data?.data ?? null;

export const fetchPrograms = (studentId: string): Promise<ApiResult<IepProgramList>> => read(iepStudentProgramsPath(studentId), programListResponseSchema);
export const fetchProgram = (programId: string): Promise<ApiResult<IepProgram>> => read(iepProgramPath(programId), programResponseSchema);
export const fetchClassSubjects = (classId: string): Promise<ApiResult<ClassSubject[]>> => read(classSubjectsPath(classId), classSubjectsResponseSchema);

export async function createProgram(studentId: string, semesterId: string): Promise<ChangeResult<IepProgram>> {
  return change(await postJsonWithRefresh(iepStudentProgramsPath(studentId), { semester_id: semesterId }), [HttpStatus.CREATED], parseProgram);
}

export async function saveProgramSection(programId: string, section: IepProgramSection, expectedVersion: number, data: unknown): Promise<ChangeResult<IepProgram>> {
  return change(await putJsonWithRefresh(iepProgramSectionPath(programId, section), { expected_version: expectedVersion, data }), [HttpStatus.OK], parseProgram);
}

export async function commandProgram(programId: string, expectedVersion: number, command: IepProgramCommand, reason?: string, section?: IepProgramSection): Promise<ChangeResult<IepProgram>> {
  return change(await postJsonWithRefresh(iepProgramCommandPath(programId), { expected_version: expectedVersion, command, ...(reason ? { reason } : {}), ...(section ? { section } : {}) }), [HttpStatus.OK], parseProgram);
}

export async function addProgramNote(programId: string, section: IepProgramSection, text: string, replyTo?: string): Promise<ChangeResult<IepProgram>> {
  return change(await postJsonWithRefresh(iepProgramNotesPath(programId), { section, text, ...(replyTo ? { reply_to: replyTo } : {}) }), [HttpStatus.CREATED], parseProgram);
}

export async function editProgramNote(noteId: string, text: string): Promise<ChangeResult<IepProgram>> {
  return change(await putJsonWithRefresh(iepProgramNotePath(noteId), { text }), [HttpStatus.OK], parseProgram);
}

export async function askProgramNote(noteId: string, text: string): Promise<ChangeResult<IepProgram>> {
  return change(await putJsonWithRefresh(iepProgramNoteAskPath(noteId), { text }), [HttpStatus.OK], parseProgram);
}

export async function closeProgramNote(noteId: string): Promise<ChangeResult<IepProgram>> {
  return change(await putJsonWithRefresh(iepProgramNoteClosePath(noteId), {}), [HttpStatus.OK], parseProgram);
}

export async function resolveProgramNote(noteId: string): Promise<ChangeResult<IepProgram>> {
  return change(await putJsonWithRefresh(iepProgramNoteResolvePath(noteId), {}), [HttpStatus.OK], parseProgram);
}

export async function withdrawProgramNote(noteId: string): Promise<ChangeResult<IepProgram>> {
  return change(await deleteJsonWithRefresh(iepProgramNotePath(noteId)), [HttpStatus.OK], parseProgram);
}

export const fetchCatalog = (params: { kind?: IepCatalogKind; includeInactive?: boolean } = {}): Promise<ApiResult<IepCatalogItem[]>> =>
  read(iepCatalogPath(params), catalogResponseSchema).then((result) => (result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result));

export async function createCatalogItem(kind: IepCatalogKind, label: string): Promise<ChangeResult<IepCatalogItem>> {
  return change(await postJsonWithRefresh(iepCatalogPath(), { kind, label }), [HttpStatus.CREATED], parseItem);
}

export async function renameCatalogItem(id: string, label: string, expectedVersion: number): Promise<ChangeResult<IepCatalogItem>> {
  return change(await putJsonWithRefresh(iepCatalogItemPath(id), { label, expected_version: expectedVersion }), [HttpStatus.OK], parseItem);
}

export async function setCatalogItemActive(id: string, isActive: boolean, expectedVersion: number): Promise<ChangeResult<IepCatalogItem>> {
  return change(await putJsonWithRefresh(iepCatalogActivePath(id), { is_active: isActive, expected_version: expectedVersion }), [HttpStatus.OK], parseItem);
}
