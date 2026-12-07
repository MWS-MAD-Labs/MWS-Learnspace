import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepAttachmentPath, iepEvidenceWeekPath, iepEvidenceWeeksPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { evidenceResponseSchema, evidenceWeeksResponseSchema, type Evidence, type EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getBlobWithRefresh, getJsonWithRefresh } from "./http.ts";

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
