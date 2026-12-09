import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepAttachmentPath, iepEvidencePath, iepEvidenceSubmitPath, iepEvidenceWeekPath, iepEvidenceWeeksPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { evidenceResponseSchema, evidenceWeeksResponseSchema, type Evidence, type EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getBlobWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export const fetchEvidence = (planId: string, week: string): Promise<ApiResult<Evidence>> => read(iepEvidenceWeekPath(planId, week), evidenceResponseSchema);

export const fetchEvidenceWeeks = (planId: string): Promise<ApiResult<EvidenceWeeks>> => read(iepEvidenceWeeksPath(planId), evidenceWeeksResponseSchema);

// The bytes of a file, to show a small preview of a photo. Read with the same authorization as the download.
export async function fetchAttachmentBlob(attachmentId: string): Promise<ApiResult<Blob>> {
  const response = await getBlobWithRefresh(iepAttachmentPath(attachmentId));
  if (response.status === HttpStatus.OK && response.blob) return { status: LoadStatus.OK, data: response.blob };
  return otherStatus({ status: response.status, body: null });
}

const parseEvidence = (body: unknown): Evidence | null => evidenceResponseSchema.safeParse(body).data?.data ?? null;

// The draft of a week: the goals written so far and the notes. Kept as a new version of the week.
export async function saveEvidence(planId: string, body: Record<string, unknown>): Promise<ChangeResult<Evidence>> {
  return change(await putJsonWithRefresh(iepEvidencePath(planId), body), [HttpStatus.OK], parseEvidence);
}

// Sends the week to the coordinator; it locks until they decide.
export async function submitEvidence(planId: string, body: Record<string, unknown>): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceSubmitPath(planId), body), [HttpStatus.OK], parseEvidence);
}
