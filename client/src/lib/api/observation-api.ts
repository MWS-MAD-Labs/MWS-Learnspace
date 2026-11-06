import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import {
  ApiPath,
  observationAssignmentPath,
  observationCancelPath,
  observationDefinitionPath,
  observationCompletePath,
  observationDraftPath,
  observationAuditPath,
  observationListPath,
  observationPublishPath,
  studentFedcHistoryPath,
  studentSupportTeachersPath,
  type ApiUrl,
  type ObservationAuditQuery,
  type ObservationQuery,
} from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  assignmentDetailResponseSchema,
  assignmentListResponseSchema,
  assignmentResponseSchema,
  auditResponseSchema,
  definitionResponseSchema,
  definitionsResponseSchema,
  fedcResultResponseSchema,
  historyResponseSchema,
  observationSummaryResponseSchema,
  supportTeachersResponseSchema,
  auditSummaryResponseSchema,
  type AnswersBody,
  type AssignBody,
  type DefinitionBody,
  type FedcBody,
  type FedcResult,
  type ObservationAssignment,
  type ObservationAudit,
  type ObservationDefinition,
  type ObservationDetail,
  type ObservationHistoryItem,
  type ObservationList,
  type ObservationSummary,
  type SupportTeacher,
  type AuditSummary,
} from "#lib/validation/observation.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parse =
  <T extends z.ZodType<{ data: unknown }>>(schema: T) =>
  (body: unknown): z.infer<T>["data"] | null => {
    const parsed = schema.safeParse(body);
    return parsed.success ? parsed.data.data : null;
  };

export const fetchObservationDefinitions = (): Promise<ApiResult<ObservationDefinition[]>> => read(ApiPath.OBSERVATION_DEFINITIONS, definitionsResponseSchema);

export const fetchObservations = (params: Partial<Record<ObservationQuery, string>>): Promise<ApiResult<ObservationList>> =>
  read(observationListPath(params), assignmentListResponseSchema);

export const fetchObservationSummary = (): Promise<ApiResult<ObservationSummary>> => read(ApiPath.OBSERVATION_SUMMARY, observationSummaryResponseSchema);
export const fetchAuditSummary = (): Promise<ApiResult<AuditSummary>> => read(ApiPath.AUDIT_SUMMARY, auditSummaryResponseSchema);

export const fetchObservationAudit = (params: Partial<Record<ObservationAuditQuery, string>>): Promise<ApiResult<ObservationAudit>> =>
  read(observationAuditPath(params), auditResponseSchema);

export const fetchObservation = (id: string): Promise<ApiResult<ObservationDetail>> => read(observationAssignmentPath(id), assignmentDetailResponseSchema);

export const fetchSupportTeachers = (studentId: string): Promise<ApiResult<SupportTeacher[]>> => read(studentSupportTeachersPath(studentId), supportTeachersResponseSchema);

export const fetchFedcHistory = (studentId: string): Promise<ApiResult<ObservationHistoryItem[]>> => read(studentFedcHistoryPath(studentId), historyResponseSchema);

export async function createDefinition(body: DefinitionBody): Promise<ChangeResult<ObservationDefinition>> {
  return change(await postJsonWithRefresh(ApiPath.OBSERVATION_DEFINITIONS, body), [HttpStatus.CREATED], parse(definitionResponseSchema));
}

export async function updateDefinition(id: string, body: { title: string; body: FedcBody }): Promise<ChangeResult<ObservationDefinition>> {
  return change(await putJsonWithRefresh(observationDefinitionPath(id), body), [HttpStatus.OK], parse(definitionResponseSchema));
}

export async function publishDefinition(id: string): Promise<ChangeResult<ObservationDefinition>> {
  return change(await postJsonWithRefresh(observationPublishPath(id), {}), [HttpStatus.OK], parse(definitionResponseSchema));
}

export async function assignObservation(body: AssignBody): Promise<ChangeResult<ObservationAssignment>> {
  return change(await postJsonWithRefresh(ApiPath.OBSERVATION_ASSIGNMENTS, body), [HttpStatus.CREATED], parse(assignmentResponseSchema));
}

export async function cancelObservation(id: string, reason: string): Promise<ChangeResult<ObservationAssignment>> {
  return change(await postJsonWithRefresh(observationCancelPath(id), { reason }), [HttpStatus.OK], parse(assignmentResponseSchema));
}

export async function saveFedcDraft(id: string, body: AnswersBody): Promise<ChangeResult<FedcResult>> {
  return change(await putJsonWithRefresh(observationDraftPath(id), body), [HttpStatus.OK], parse(fedcResultResponseSchema));
}

export async function completeFedc(id: string, body: AnswersBody): Promise<ChangeResult<FedcResult>> {
  return change(await postJsonWithRefresh(observationCompletePath(id), body), [HttpStatus.OK], parse(fedcResultResponseSchema));
}
