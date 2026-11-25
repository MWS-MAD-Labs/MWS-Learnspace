import { LoadStatus } from "#lib/constants/academic.ts";
import { iepNarrativeTemplatePath, iepNarrativeTemplatesPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { narrativeTemplateResponseSchema, narrativeTemplatesResponseSchema, type NarrativeTemplate } from "#lib/validation/iep-narrative.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parseItem = (body: unknown): NarrativeTemplate | null => narrativeTemplateResponseSchema.safeParse(body).data?.data ?? null;

// The texts of the teacher, one for each score they have written.
export async function fetchNarrativeTemplates(): Promise<ApiResult<NarrativeTemplate[]>> {
  const response = await getJsonWithRefresh(iepNarrativeTemplatesPath());
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeTemplatesResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data.items } : { status: LoadStatus.UNAVAILABLE };
}

// The version is given when the text is changed, and left out the first time it is written.
export async function saveNarrativeTemplate(score: number, text: string, expectedVersion?: number): Promise<ChangeResult<NarrativeTemplate>> {
  return change(await putJsonWithRefresh(iepNarrativeTemplatePath(score), { text, ...(expectedVersion === undefined ? {} : { expected_version: expectedVersion }) }), [HttpStatus.OK], parseItem);
}

export async function clearNarrativeTemplate(score: number): Promise<ChangeResult<true>> {
  return change(await deleteJsonWithRefresh(iepNarrativeTemplatePath(score)), [HttpStatus.OK], () => true as const);
}
