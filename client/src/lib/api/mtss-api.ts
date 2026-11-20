import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MTSS_FOCUS_AREAS_PATH, MTSS_INTERVENTIONS_PATH, MtssInterventionAction, mtssCheckInPath, mtssCheckInsPath, mtssFocusAreaActivePath, mtssFocusAreaPath, mtssFocusAreasCatalogPath, MTSS_FOCUS_AREA_OPTIONS_PATH, mtssGoalTemplateActivePath, mtssGoalTemplatePath, MTSS_GOAL_TEMPLATES_PATH, MTSS_STRATEGIES_PATH, mtssStrategyActivePath, mtssStrategyPath, mtssInterventionActionPath, mtssInterventionPath, mtssPeoplePath, mtssGoalTemplatesPath, mtssInterventionOptionsPath, mtssInterventionsPath, mtssStrategiesPath, type ApiUrl, MtssQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  mtssCheckInResponseSchema,
  mtssCheckInsResponseSchema,
  mtssFocusAreaCatalogListResponseSchema,
  mtssFocusAreaCatalogResponseSchema,
  mtssFocusAreaOptionsResponseSchema,
  mtssFocusAreasResponseSchema,
  mtssStrategyCatalogListResponseSchema,
  mtssStrategyCatalogResponseSchema,
  mtssGoalTemplateListResponseSchema,
  mtssGoalTemplateResponseSchema,
  mtssInterventionListResponseSchema,
  mtssInterventionOptionsResponseSchema,
  mtssInterventionResponseSchema,
  mtssPeopleResponseSchema,
  mtssStrategyListResponseSchema,
  type CheckInBody,
  type CheckInUpdateBody,
  type EndBody,
  type FocusAreaActiveBody,
  type FocusAreaBody,
  type FocusAreaUpdateBody,
  type GoalTemplateActiveBody,
  type GoalTemplateBody,
  type GoalTemplateUpdateBody,
  type MtssFocusAreaCatalog,
  type MtssFocusAreaOptions,
  type MtssPerson,
  type OwnerBody,
  type MtssStrategyCatalog,
  type PauseBody,
  type StrategyActiveBody,
  type StrategyBody,
  type StrategyUpdateBody,
  type UpdateInterventionBody,
  type ResumeBody,
  type MtssCheckIn,
  type MtssFocusArea,
  type MtssGoalTemplate,
  type MtssIntervention,
  type MtssInterventionList,
  type MtssInterventionOptions,
  type MtssStrategy,
  type StartInterventionBody,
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

export const fetchInterventions = (params: Params): Promise<ApiResult<MtssInterventionList>> => read(mtssInterventionsPath(params), mtssInterventionListResponseSchema);
export const fetchInterventionOptions = (classId: string): Promise<ApiResult<MtssInterventionOptions>> => read(mtssInterventionOptionsPath(classId), mtssInterventionOptionsResponseSchema);
export const fetchFocusAreas = (): Promise<ApiResult<MtssFocusArea[]>> => read(MTSS_FOCUS_AREAS_PATH, mtssFocusAreasResponseSchema);

export async function fetchGoalTemplates(params: Params): Promise<ApiResult<MtssGoalTemplate[]>> {
  const result = await read(mtssGoalTemplatesPath(params), mtssGoalTemplateListResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

export async function fetchStrategies(params: Params): Promise<ApiResult<MtssStrategy[]>> {
  const result = await read(mtssStrategiesPath(params), mtssStrategyListResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

const parseIntervention = (body: unknown): MtssIntervention | null => mtssInterventionResponseSchema.safeParse(body).data?.data ?? null;

export async function startIntervention(body: StartInterventionBody): Promise<ChangeResult<MtssIntervention>> {
  return change(await postJsonWithRefresh(MTSS_INTERVENTIONS_PATH, body), [HttpStatus.CREATED], parseIntervention);
}

export const fetchIntervention = (id: string): Promise<ApiResult<MtssIntervention>> => read(mtssInterventionPath(id), mtssInterventionResponseSchema);
export const fetchCheckIns = (interventionId: string): Promise<ApiResult<MtssCheckIn[]>> => read(mtssCheckInsPath(interventionId), mtssCheckInsResponseSchema);

const parseCheckIn = (body: unknown): MtssCheckIn | null => mtssCheckInResponseSchema.safeParse(body).data?.data ?? null;

export async function addCheckIn(interventionId: string, body: CheckInBody): Promise<ChangeResult<MtssCheckIn>> {
  return change(await postJsonWithRefresh(mtssCheckInsPath(interventionId), body), [HttpStatus.CREATED], parseCheckIn);
}

export async function updateCheckIn(id: string, body: CheckInUpdateBody): Promise<ChangeResult<MtssCheckIn>> {
  return change(await putJsonWithRefresh(mtssCheckInPath(id), body), [HttpStatus.OK], parseCheckIn);
}

export async function fetchPeople(params: Params): Promise<ApiResult<{ items: MtssPerson[]; total: number }>> {
  const result = await read(mtssPeoplePath(params), mtssPeopleResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: { items: result.data.items, total: result.data.paging.total } } : result;
}

const interventionAction = async (id: string, action: MtssInterventionAction, method: "PUT" | "POST", body: unknown): Promise<ChangeResult<MtssIntervention>> => {
  const path = mtssInterventionActionPath(id, action);
  const response = method === "PUT" ? await putJsonWithRefresh(path, body) : await postJsonWithRefresh(path, body);
  return change(response, [HttpStatus.OK], parseIntervention);
};

export const pauseIntervention = (id: string, body: PauseBody) => interventionAction(id, MtssInterventionAction.PAUSE, "PUT", body);
export const resumeIntervention = (id: string, body: ResumeBody) => interventionAction(id, MtssInterventionAction.RESUME, "PUT", body);
export const endIntervention = (id: string, body: EndBody) => interventionAction(id, MtssInterventionAction.END, "POST", body);
export const changeInterventionOwner = (id: string, body: OwnerBody) => interventionAction(id, MtssInterventionAction.OWNER, "PUT", body);

export const fetchGoalTemplate = (id: string): Promise<ApiResult<MtssGoalTemplate>> => read(mtssGoalTemplatePath(id), mtssGoalTemplateResponseSchema);

export async function updateIntervention(id: string, body: UpdateInterventionBody): Promise<ChangeResult<MtssIntervention>> {
  return change(await putJsonWithRefresh(mtssInterventionPath(id), body), [HttpStatus.OK], parseIntervention);
}

export const fetchFocusAreaCatalog = (isActive: string): Promise<ApiResult<MtssFocusAreaCatalog[]>> => read(mtssFocusAreasCatalogPath({ [MtssQuery.IS_ACTIVE]: isActive }), mtssFocusAreaCatalogListResponseSchema);
export const fetchFocusAreaOptions = (): Promise<ApiResult<MtssFocusAreaOptions>> => read(MTSS_FOCUS_AREA_OPTIONS_PATH, mtssFocusAreaOptionsResponseSchema);

const parseFocusArea = (body: unknown): MtssFocusAreaCatalog | null => mtssFocusAreaCatalogResponseSchema.safeParse(body).data?.data ?? null;

export async function createFocusArea(body: FocusAreaBody): Promise<ChangeResult<MtssFocusAreaCatalog>> {
  return change(await postJsonWithRefresh(MTSS_FOCUS_AREAS_PATH, body), [HttpStatus.CREATED], parseFocusArea);
}

export async function updateFocusArea(id: string, body: FocusAreaUpdateBody): Promise<ChangeResult<MtssFocusAreaCatalog>> {
  return change(await putJsonWithRefresh(mtssFocusAreaPath(id), body), [HttpStatus.OK], parseFocusArea);
}

export async function setFocusAreaActive(id: string, body: FocusAreaActiveBody): Promise<ChangeResult<MtssFocusAreaCatalog>> {
  return change(await putJsonWithRefresh(mtssFocusAreaActivePath(id), body), [HttpStatus.OK], parseFocusArea);
}

export async function fetchGoalCatalog(params: Params): Promise<ApiResult<z.infer<typeof mtssGoalTemplateListResponseSchema>["data"]>> {
  return read(mtssGoalTemplatesPath(params), mtssGoalTemplateListResponseSchema);
}

const parseGoal = (body: unknown): MtssGoalTemplate | null => mtssGoalTemplateResponseSchema.safeParse(body).data?.data ?? null;

export async function createGoalTemplate(body: GoalTemplateBody): Promise<ChangeResult<MtssGoalTemplate>> {
  return change(await postJsonWithRefresh(MTSS_GOAL_TEMPLATES_PATH, body), [HttpStatus.CREATED], parseGoal);
}

export async function updateGoalTemplate(id: string, body: GoalTemplateUpdateBody): Promise<ChangeResult<MtssGoalTemplate>> {
  return change(await putJsonWithRefresh(mtssGoalTemplatePath(id), body), [HttpStatus.OK], parseGoal);
}

export async function setGoalTemplateActive(id: string, body: GoalTemplateActiveBody): Promise<ChangeResult<MtssGoalTemplate>> {
  return change(await putJsonWithRefresh(mtssGoalTemplateActivePath(id), body), [HttpStatus.OK], parseGoal);
}

export const fetchStrategyCatalog = (params: Params): Promise<ApiResult<z.infer<typeof mtssStrategyCatalogListResponseSchema>["data"]>> => read(mtssStrategiesPath(params), mtssStrategyCatalogListResponseSchema);

const parseStrategy = (body: unknown): MtssStrategyCatalog | null => mtssStrategyCatalogResponseSchema.safeParse(body).data?.data ?? null;

export async function createStrategy(body: StrategyBody): Promise<ChangeResult<MtssStrategyCatalog>> {
  return change(await postJsonWithRefresh(MTSS_STRATEGIES_PATH, body), [HttpStatus.CREATED], parseStrategy);
}

export async function updateStrategy(id: string, body: StrategyUpdateBody): Promise<ChangeResult<MtssStrategyCatalog>> {
  return change(await putJsonWithRefresh(mtssStrategyPath(id), body), [HttpStatus.OK], parseStrategy);
}

export async function setStrategyActive(id: string, body: StrategyActiveBody): Promise<ChangeResult<MtssStrategyCatalog>> {
  return change(await putJsonWithRefresh(mtssStrategyActivePath(id), body), [HttpStatus.OK], parseStrategy);
}
