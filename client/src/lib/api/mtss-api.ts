import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MTSS_CASES_PATH, MTSS_STRATEGIES_PATH, mtssCaseLeadPath, mtssCaseDecisionsPath, mtssCasePath, mtssCaseTeamPath, mtssDecisionActionPath, mtssDecisionsPath, mtssCasesPath, mtssPeoplePath, mtssStrategiesPath, mtssStrategyActivePath, mtssStrategyPath, mtssStudentsPath, type ApiUrl, type MtssQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  mtssCaseDecisionsResponseSchema,
  mtssCaseListResponseSchema,
  mtssCaseResponseSchema,
  mtssDecisionQueueResponseSchema,
  mtssDecisionResponseSchema,
  mtssPeopleResponseSchema,
  mtssStrategyListResponseSchema,
  mtssStrategyResponseSchema,
  mtssStudentListResponseSchema,
  type MtssCase,
  type MtssCaseList,
  type MtssCaseUpdateBody,
  type MtssDecision,
  type MtssDecisionQueue,
  type MtssOpenCaseBody,
  type MtssPerson,
  type MtssProposeBody,
  type MtssStrategy,
  type MtssStrategyBody,
  type MtssStrategyList,
  type MtssStudentList,
} from "#lib/validation/mtss.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

type Params = Partial<Record<MtssQuery, string>>;

const parseStrategy = (body: unknown): MtssStrategy | null => mtssStrategyResponseSchema.safeParse(body).data?.data ?? null;
const parseCase = (body: unknown): MtssCase | null => mtssCaseResponseSchema.safeParse(body).data?.data ?? null;

export const fetchMtssStrategies = (params: Params): Promise<ApiResult<MtssStrategyList>> => read(mtssStrategiesPath(params), mtssStrategyListResponseSchema);

export async function addMtssStrategy(body: MtssStrategyBody): Promise<ChangeResult<MtssStrategy>> {
  return change(await postJsonWithRefresh(MTSS_STRATEGIES_PATH, body), [HttpStatus.CREATED], parseStrategy);
}

export async function updateMtssStrategy(id: string, body: MtssStrategyBody & { expected_version: number }): Promise<ChangeResult<MtssStrategy>> {
  return change(await putJsonWithRefresh(mtssStrategyPath(id), body), [HttpStatus.OK], parseStrategy);
}

export async function setMtssStrategyActive(id: string, body: { is_active: boolean; expected_version: number }): Promise<ChangeResult<MtssStrategy>> {
  return change(await putJsonWithRefresh(mtssStrategyActivePath(id), body), [HttpStatus.OK], parseStrategy);
}

export const fetchMtssStudents = (params: Params): Promise<ApiResult<MtssStudentList>> => read(mtssStudentsPath(params), mtssStudentListResponseSchema);

// People to pick as lead (who may write cases) or as team members (who may see them), by name or email.
export async function fetchMtssPeople(params: Params): Promise<ApiResult<MtssPerson[]>> {
  const result = await read(mtssPeoplePath(params), mtssPeopleResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

export const fetchMtssCases = (params: Params): Promise<ApiResult<MtssCaseList>> => read(mtssCasesPath(params), mtssCaseListResponseSchema);

export const fetchMtssCase = (id: string): Promise<ApiResult<MtssCase>> => read(mtssCasePath(id), mtssCaseResponseSchema);

// A case that the screen refuses: the server's reason comes back for the form to show.
export async function openMtssCase(body: MtssOpenCaseBody & { lead_person_id?: string }): Promise<ChangeResult<MtssCase>> {
  const response = await postJsonWithRefresh(MTSS_CASES_PATH, body);
  if (response.status === 422) return refusal(response.body);
  return change(response, [HttpStatus.CREATED], parseCase);
}

export async function updateMtssCase(id: string, body: MtssCaseUpdateBody): Promise<ChangeResult<MtssCase>> {
  return change(await putJsonWithRefresh(mtssCasePath(id), body), [HttpStatus.OK], parseCase);
}

export async function setMtssCaseLead(id: string, body: { lead_person_id: string; expected_version: number }): Promise<ChangeResult<MtssCase>> {
  return change(await putJsonWithRefresh(mtssCaseLeadPath(id), body), [HttpStatus.OK], parseCase);
}

export async function setMtssCaseTeam(id: string, body: { members: string[]; expected_version: number }): Promise<ChangeResult<MtssCase>> {
  return change(await putJsonWithRefresh(mtssCaseTeamPath(id), body), [HttpStatus.OK], parseCase);
}

const parseDecision = (body: unknown): MtssDecision | null => mtssDecisionResponseSchema.safeParse(body).data?.data ?? null;

export async function fetchMtssCaseDecisions(caseId: string): Promise<ApiResult<MtssDecision[]>> {
  const result = await read(mtssCaseDecisionsPath(caseId), mtssCaseDecisionsResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

export const fetchMtssDecisionQueue = (params: Params): Promise<ApiResult<MtssDecisionQueue>> => read(mtssDecisionsPath(params), mtssDecisionQueueResponseSchema);

export async function proposeMtssDecision(caseId: string, body: MtssProposeBody): Promise<ChangeResult<MtssDecision>> {
  return change(await postJsonWithRefresh(mtssCaseDecisionsPath(caseId), body), [HttpStatus.CREATED], parseDecision);
}

export async function approveMtssDecision(id: string, body: { expected_version: number }): Promise<ChangeResult<MtssDecision>> {
  return change(await putJsonWithRefresh(mtssDecisionActionPath(id, "approve"), body), [HttpStatus.OK], parseDecision);
}

export async function rejectMtssDecision(id: string, body: { note: string; expected_version: number }): Promise<ChangeResult<MtssDecision>> {
  return change(await putJsonWithRefresh(mtssDecisionActionPath(id, "reject"), body), [HttpStatus.OK], parseDecision);
}

export async function withdrawMtssDecision(id: string, body: { expected_version: number }): Promise<ChangeResult<MtssDecision>> {
  return change(await putJsonWithRefresh(mtssDecisionActionPath(id, "withdraw"), body), [HttpStatus.OK], parseDecision);
}

// A 422 is the safety screen stopping the case. Its reason is shown in the form like any other refusal.
function refusal(body: unknown): ChangeResult<never> {
  const message = typeof body === "object" && body !== null && "errors" in body && typeof (body as { errors: unknown }).errors === "string" ? (body as { errors: string }).errors : null;
  return message ? { status: LoadStatus.INVALID, message } : { status: LoadStatus.UNAVAILABLE };
}
