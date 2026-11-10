import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceQuery, iepEvidenceDiscardPath, iepEvidenceReopenPath, iepEvidencePath, iepEvidenceSubmitPath, iepEvidenceWeekPath, iepEvidenceWeeksPath, type ApiUrl } from "#lib/constants/api.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { evidenceResponseSchema, evidenceWeeksResponseSchema, type Evidence, type EvidenceEntryBody, type EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseEvidence = (body: unknown): Evidence | null => evidenceResponseSchema.safeParse(body).data?.data ?? null;

export const fetchEvidence = (studentId: string, week: string): Promise<ApiResult<Evidence>> => read(iepEvidenceWeekPath(studentId, week), evidenceResponseSchema);

export const fetchEvidenceWeeks = (studentId: string): Promise<ApiResult<EvidenceWeeks>> =>
  read(iepEvidenceWeeksPath(studentId, { [IepEvidenceQuery.SIZE]: String(LIMITS.IEP_WEEKS_SIZE_MAX) }), evidenceWeeksResponseSchema);

type WeekBody = { week_starting: string; expected_version: number; entries: EvidenceEntryBody[] };

export async function saveEvidence(studentId: string, body: WeekBody): Promise<ChangeResult<Evidence>> {
  return change(await putJsonWithRefresh(iepEvidencePath(studentId), body), [HttpStatus.OK], parseEvidence);
}

export async function submitEvidence(studentId: string, body: WeekBody): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceSubmitPath(studentId), body), [HttpStatus.OK], parseEvidence);
}

export async function reopenEvidence(studentId: string, body: { week_starting: string; expected_version: number; reason: string; confirmed: true }): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceReopenPath(studentId), body), [HttpStatus.OK], parseEvidence);
}

export async function discardEvidence(studentId: string, week: string, version: number): Promise<ChangeResult<Evidence>> {
  return change(await deleteJsonWithRefresh(iepEvidenceDiscardPath(studentId, week, version)), [HttpStatus.OK], parseEvidence);
}
