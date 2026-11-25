import { LoadStatus } from "#lib/constants/academic.ts";
import { iepNarrativeTemplateActivePath, iepNarrativeTemplatePath, iepNarrativeTemplatesPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { narrativeTemplateResponseSchema, narrativeTemplatesResponseSchema, type NarrativeTemplate } from "#lib/validation/iep-narrative.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parseItem = (body: unknown): NarrativeTemplate | null => narrativeTemplateResponseSchema.safeParse(body).data?.data ?? null;

// The words kept for each score; the coordinator also asks for the ones put away.
export async function fetchNarrativeTemplates(params: { score?: number; includeInactive?: boolean } = {}): Promise<ApiResult<NarrativeTemplate[]>> {
  const response = await getJsonWithRefresh(iepNarrativeTemplatesPath(params));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeTemplatesResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data.items } : { status: LoadStatus.UNAVAILABLE };
}

export async function createNarrativeTemplate(score: number, title: string, text: string): Promise<ChangeResult<NarrativeTemplate>> {
  return change(await postJsonWithRefresh(iepNarrativeTemplatesPath(), { score, title, text }), [HttpStatus.CREATED], parseItem);
}

export async function updateNarrativeTemplate(id: string, title: string, text: string, expectedVersion: number): Promise<ChangeResult<NarrativeTemplate>> {
  return change(await putJsonWithRefresh(iepNarrativeTemplatePath(id), { title, text, expected_version: expectedVersion }), [HttpStatus.OK], parseItem);
}

export async function setNarrativeTemplateActive(id: string, isActive: boolean, expectedVersion: number): Promise<ChangeResult<NarrativeTemplate>> {
  return change(await putJsonWithRefresh(iepNarrativeTemplateActivePath(id), { is_active: isActive, expected_version: expectedVersion }), [HttpStatus.OK], parseItem);
}
