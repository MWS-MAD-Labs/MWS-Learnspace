import { LoadStatus } from "#lib/constants/academic.ts";
import { pcMentorActivityPath, pcMentorPhotoPath, pcMentorPhotosPath, pcMentorMonthlyPath, pcMentorMonthlySubjectPath, pcMentorPeriodPath, pcMentorStudentsPath, type ApiUrl } from "#lib/constants/api.ts";
import { PERIOD_KIND_CONFIG, type PeriodKind } from "#lib/constants/class-report.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { pcMonthlyResponseSchema, pcPeriodResponseSchema, pcStudentsResponseSchema, type PcMonthly, type PcPeriod, type PcStudents } from "#lib/validation/pc-mentor.ts";
import type { z } from "zod";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postFormWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const segment = (kind: PeriodKind) => PERIOD_KIND_CONFIG[kind].routeSegment;

export const fetchPcStudents = (): Promise<ApiResult<PcStudents>> => read(pcMentorStudentsPath(), pcStudentsResponseSchema);
export const fetchPcMonthly = (studentId: string, month: string): Promise<ApiResult<PcMonthly>> => read(pcMentorMonthlyPath(studentId, month), pcMonthlyResponseSchema);
export const fetchPcPeriod = (studentId: string, kind: PeriodKind, semesterId: string): Promise<ApiResult<PcPeriod>> => read(pcMentorPeriodPath(studentId, segment(kind), semesterId), pcPeriodResponseSchema);

export type PcMonthlyBody = { expected_version: number; highlight: string; levels: Record<string, number> };
export type PcPeriodBody = { expected_version: number; accomplishments: string; areas_of_growth: string; classroom_support: string; parental_support: string; closing: string };

export async function savePcMonthly(studentId: string, month: string, subjectId: string, body: PcMonthlyBody): Promise<ChangeResult<PcMonthly>> {
  return change(await putJsonWithRefresh(pcMentorMonthlySubjectPath(studentId, month, subjectId), body), [HttpStatus.OK], (json) => pcMonthlyResponseSchema.safeParse(json).data?.data ?? null);
}

export async function savePcPeriod(studentId: string, kind: PeriodKind, semesterId: string, subjectId: string, body: PcPeriodBody): Promise<ChangeResult<PcPeriod>> {
  return change(await putJsonWithRefresh(pcMentorActivityPath(studentId, segment(kind), semesterId, subjectId), body), [HttpStatus.OK], (json) => pcPeriodResponseSchema.safeParse(json).data?.data ?? null);
}

const parsePeriod = (json: unknown) => pcPeriodResponseSchema.safeParse(json).data?.data ?? null;

export async function addPcPhoto(studentId: string, kind: PeriodKind, semesterId: string, subjectId: string, file: File): Promise<ChangeResult<PcPeriod>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(pcMentorPhotosPath(studentId, segment(kind), semesterId, subjectId), form), [HttpStatus.CREATED], parsePeriod);
}

export async function removePcPhoto(studentId: string, kind: PeriodKind, semesterId: string, subjectId: string, photoId: string): Promise<ChangeResult<PcPeriod>> {
  return change(await deleteJsonWithRefresh(pcMentorPhotoPath(studentId, segment(kind), semesterId, subjectId, photoId)), [HttpStatus.OK], parsePeriod);
}
