import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepEvidenceRestorePath, iepEvidenceVersionsPath, iepAttachmentPath, iepAttachmentsPath, iepEvidenceDiscardPath, iepEvidenceReopenPath, iepEvidencePath, iepEvidenceSubmitPath, iepEvidenceWeekPath, iepEvidenceWeeksPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { evidenceResponseSchema, evidenceVersionsResponseSchema, evidenceWeeksResponseSchema, type Evidence, type EvidenceVersion, type EvidenceEntryBody, type EvidenceWeekNotesBody, type EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getBlobWithRefresh, getJsonWithRefresh, postFormWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseEvidence = (body: unknown): Evidence | null => evidenceResponseSchema.safeParse(body).data?.data ?? null;

export const fetchEvidence = (planId: string, week: string): Promise<ApiResult<Evidence>> => read(iepEvidenceWeekPath(planId, week), evidenceResponseSchema);

export const fetchEvidenceVersions = async (planId: string, week: string): Promise<ApiResult<EvidenceVersion[]>> => {
  const result = await read(iepEvidenceVersionsPath(planId, week), evidenceVersionsResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
};

// Writes an older version of a draft week again as the newest one; the answer is the week.
export async function restoreEvidenceVersion(planId: string, number: number, body: { week_starting: string; expected_version: number }): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceRestorePath(planId, number), body), [HttpStatus.OK], parseEvidence);
}

export const fetchEvidenceWeeks = (planId: string): Promise<ApiResult<EvidenceWeeks>> =>
  read(iepEvidenceWeeksPath(planId), evidenceWeeksResponseSchema);

type WeekBody = EvidenceWeekNotesBody & { week_starting: string; expected_version: number; entries: EvidenceEntryBody[] };

export async function saveEvidence(planId: string, body: WeekBody): Promise<ChangeResult<Evidence>> {
  return change(await putJsonWithRefresh(iepEvidencePath(planId), body), [HttpStatus.OK], parseEvidence);
}

export async function submitEvidence(planId: string, body: WeekBody): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceSubmitPath(planId), body), [HttpStatus.OK], parseEvidence);
}

export async function reopenEvidence(planId: string, body: { week_starting: string; expected_version: number; reason: string; confirmed: true }): Promise<ChangeResult<Evidence>> {
  return change(await postJsonWithRefresh(iepEvidenceReopenPath(planId), body), [HttpStatus.OK], parseEvidence);
}

// Adds a private file to the evidence of a week; the answer is the week, with its files.
export async function uploadAttachment(planId: string, week: string, file: File): Promise<ChangeResult<Evidence>> {
  const form = new FormData();
  form.set("week_starting", week);
  form.set("file", file);
  return change(await postFormWithRefresh(iepAttachmentsPath(planId), form), [HttpStatus.CREATED], parseEvidence);
}

// The bytes of a file, to show a small preview of a photo. Read with the same authorization as the download.
export async function fetchAttachmentBlob(attachmentId: string): Promise<ApiResult<Blob>> {
  const response = await getBlobWithRefresh(iepAttachmentPath(attachmentId));
  if (response.status === HttpStatus.OK && response.blob) return { status: LoadStatus.OK, data: response.blob };
  return otherStatus({ status: response.status, body: null });
}

export async function deleteAttachment(attachmentId: string): Promise<ChangeResult<Evidence>> {
  return change(await deleteJsonWithRefresh(iepAttachmentPath(attachmentId)), [HttpStatus.OK], parseEvidence);
}

export async function discardEvidence(planId: string, week: string, version: number): Promise<ChangeResult<Evidence>> {
  return change(await deleteJsonWithRefresh(iepEvidenceDiscardPath(planId, week, version)), [HttpStatus.OK], parseEvidence);
}
