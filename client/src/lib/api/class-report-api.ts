import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind, type ReportTextField, type ReportTextKind } from "#lib/constants/class-report.ts";
import { classReportFillPath, midReportFillPath, ApiPath, type MidPhotoSlot, classReportMainPhotoPath, classReportPhotoPath, classReportPhotosPath, classReportDecisionPath, classReportDeliveryPath, classReportPublicationsPath, classReportResendPath, classReportProgressPath, classReportSubmitPath, classReportSheetPath, gradeSubjectsPath, subjectMergePath, classReportQueuePath, classReportTextPath, midReportActivityPath, midReportOverviewPath, midReportPath, midReportPhotoPath, midReportPhotosPath, midReportStudentActivityPath, midReportStudentPath, midReportSubmitPath, midReportDecisionPath, midReportMainPhotoPath, midReportDeliveryPath, midReportResendPath, midReportPublicationsPath, classReportTextsPath, classReportTextSubjectsPath, type ClassReportQueueQuery, classReportOverviewPath, classReportPath, classReportStudentPath, classReportStudentSubjectPath, classReportSubjectPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  classReportResponseSchema,
  reportFillResponseSchema,
  type ReportFillResult,
  gradeSetupResponseSchema,
  classReportQueueResponseSchema,
  classReportTextResponseSchema,
  classReportTextsResponseSchema,
  classReportTextSubjectsResponseSchema,
  type ClassReportLevelText,
  reportProgressResponseSchema,
  reportSheetResponseSchema,
  studentPublicationsResponseSchema,
  type StudentPublications,
  type ReportSheet,
  type ClassProgress,
  type GradeSetup,
  reportOverviewResponseSchema,
  studentReportResponseSchema,
  type ClassReport,
  type ReportOverview,
  type StudentReport,
} from "#lib/validation/class-report.ts";
import { midOverviewResponseSchema, midReportResponseSchema, midStudentResponseSchema, midSheetResponseSchema, type MidSheet, type MidOverview, type MidReport, type MidStudentReport } from "#lib/validation/mid-report.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postFormWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseReport = (body: unknown): ClassReport | null => classReportResponseSchema.safeParse(body).data?.data ?? null;
const parseStudent = (body: unknown): StudentReport | null => studentReportResponseSchema.safeParse(body).data?.data ?? null;

// The month is YYYY-MM. Reading a month the first time makes its report.
export const fetchClassReport = (classId: string, month: string) => read(classReportPath(classId, month), classReportResponseSchema);
export const fetchReportOverview = (classId: string, month: string): Promise<ApiResult<ReportOverview>> => read(classReportOverviewPath(classId, month), reportOverviewResponseSchema);
export const fetchStudentReport = (classId: string, month: string, studentId: string) => read(classReportStudentPath(classId, month, studentId), studentReportResponseSchema);

export type SubjectSaveBody = { expected_version: number; focus: string; objectives: { id?: string; text: string }[] };
export type StudentSubjectSaveBody = { expected_version: number; highlight: string; levels: Record<string, number> };
export type StudentSaveBody = { expected_version: number; areas_of_growth: string; goals_next_month: string; classroom_support: string; parental_support: string; closing: string };

export async function saveReportSubject(classId: string, month: string, subjectId: string, body: SubjectSaveBody): Promise<ChangeResult<ClassReport>> {
  return change(await putJsonWithRefresh(classReportSubjectPath(classId, month, subjectId), body), [HttpStatus.OK], parseReport);
}

export async function saveStudentSubject(classId: string, month: string, studentId: string, subjectId: string, body: StudentSubjectSaveBody): Promise<ChangeResult<StudentReport>> {
  return change(await putJsonWithRefresh(classReportStudentSubjectPath(classId, month, studentId, subjectId), body), [HttpStatus.OK], parseStudent);
}

export async function saveStudentReport(classId: string, month: string, studentId: string, body: StudentSaveBody): Promise<ChangeResult<StudentReport>> {
  return change(await putJsonWithRefresh(classReportStudentPath(classId, month, studentId), body), [HttpStatus.OK], parseStudent);
}

// Where a kept text is: a part of a report of a kind, at a level (0 when the part has none), for one subject or for every subject (null).
export type TextPlace = { kind: ReportTextKind; field: ReportTextField; level: number; subjectId: string | null; gradeId?: string | null };

// The texts of the teacher for a kind of report.
export async function fetchLevelTexts(kind: ReportTextKind): Promise<ApiResult<ClassReportLevelText[]>> {
  const response = await getJsonWithRefresh(classReportTextsPath(kind));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = classReportTextsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data.items } : { status: LoadStatus.UNAVAILABLE };
}

// The subjects the teacher writes, to keep words for one of them.
export type TextSubject = { id: string; name: string; grades: { id: string; name: string }[] };
export const fetchTextSubjects = async (): Promise<ApiResult<TextSubject[]>> => {
  const response = await getJsonWithRefresh(classReportTextSubjectsPath());
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = classReportTextSubjectsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data.items } : { status: LoadStatus.UNAVAILABLE };
};

// The version is given when the text is changed, and left out the first time it is written.
export async function saveLevelText(place: TextPlace, text: string, expectedVersion?: number): Promise<ChangeResult<ClassReportLevelText>> {
  return change(await putJsonWithRefresh(classReportTextPath(place.kind, place.field, place.level, place.subjectId, place.gradeId ?? null), { text, ...(expectedVersion === undefined ? {} : { expected_version: expectedVersion }) }), [HttpStatus.OK], (body) => classReportTextResponseSchema.safeParse(body).data?.data ?? null);
}

export async function clearLevelText(place: TextPlace): Promise<ChangeResult<true>> {
  return change(await deleteJsonWithRefresh(classReportTextPath(place.kind, place.field, place.level, place.subjectId, place.gradeId ?? null)), [HttpStatus.OK], () => true as const);
}

export const fetchClassReportQueue = (params: Partial<Record<ClassReportQueueQuery, string>>) => read(classReportQueuePath(params), classReportQueueResponseSchema);

export const fetchGradeSetup = (): Promise<ApiResult<GradeSetup>> => read(ApiPath.GRADES, gradeSetupResponseSchema);

export type GradeSubjectsBody = { subjects: { subject_id: string; scale: string }[] };

export async function saveGradeSubjects(gradeId: string, body: GradeSubjectsBody): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(gradeSubjectsPath(gradeId), body), [HttpStatus.OK], () => true as const);
}

// The subject is merged into the one that stays: its reports, grades and assignments move there.
export async function mergeSubject(subjectId: string, intoId: string): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(subjectMergePath(subjectId), { into_id: intoId }), [HttpStatus.OK], () => true as const);
}

// The month is left out for the latest one with a report.
export const fetchReportProgress = (classId: string, month?: string): Promise<ApiResult<ClassProgress>> => read(classReportProgressPath(classId, month), reportProgressResponseSchema);

export const fetchReportSheet = (classId: string, month: string, studentId: string): Promise<ApiResult<ReportSheet>> => read(classReportSheetPath(classId, month, studentId), reportSheetResponseSchema);

export async function submitClassReport(classId: string, month: string, version: number): Promise<ChangeResult<ClassReport>> {
  return change(await postJsonWithRefresh(classReportSubmitPath(classId, month), { expected_version: version }), [HttpStatus.OK], parseReport);
}

export type DecideBody = { command: string; comment: string; expected_version: number };

export async function decideClassReport(classId: string, month: string, stage: string, body: DecideBody): Promise<ChangeResult<ClassReport>> {
  return change(await postJsonWithRefresh(classReportDecisionPath(classId, month, stage), body), [HttpStatus.OK], parseReport);
}

// Sending the approved report to the guardians now, instead of on its day.
export async function sendClassReportNow(classId: string, month: string, version: number): Promise<ChangeResult<ClassReport>> {
  return change(await putJsonWithRefresh(classReportDeliveryPath(classId, month), { action: "SEND_NOW", expected_version: version }), [HttpStatus.OK], parseReport);
}

// The notice again to the guardians who did not get it.
export async function resendClassReportNotices(classId: string, month: string): Promise<ChangeResult<ClassReport>> {
  return change(await postJsonWithRefresh(classReportResendPath(classId, month), {}), [HttpStatus.OK], parseReport);
}

export const fetchStudentPublications = (classId: string, month: string, studentId: string): Promise<ApiResult<StudentPublications>> =>
  read(classReportPublicationsPath(classId, month, studentId), studentPublicationsResponseSchema);

// A photo of the highlights of the month of a student: added as a file, taken away, or made the main one. Each answers with the report of the student.
export async function uploadClassReportPhoto(classId: string, month: string, studentId: string, file: File): Promise<ChangeResult<StudentReport>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(classReportPhotosPath(classId, month, studentId), form), [HttpStatus.CREATED], parseStudent);
}

export async function deleteClassReportPhoto(classId: string, month: string, studentId: string, photoId: string): Promise<ChangeResult<StudentReport>> {
  return change(await deleteJsonWithRefresh(classReportPhotoPath(classId, month, studentId, photoId)), [HttpStatus.OK], parseStudent);
}

export async function makeMainClassReportPhoto(classId: string, month: string, studentId: string, photoId: string): Promise<ChangeResult<StudentReport>> {
  return change(await putJsonWithRefresh(classReportMainPhotoPath(classId, month, studentId, photoId), {}), [HttpStatus.OK], parseStudent);
}

// ---- The Mid Semester report of a class

const parseMid = (body: unknown): MidReport | null => midReportResponseSchema.safeParse(body).data?.data ?? null;
const parseMidStudent = (body: unknown): MidStudentReport | null => midStudentResponseSchema.safeParse(body).data?.data ?? null;

export const fetchMidReport = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<MidReport>> => read(midReportPath(classId, semesterId, kind), midReportResponseSchema);
export const fetchMidOverview = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<MidOverview>> => read(midReportOverviewPath(classId, semesterId, kind), midOverviewResponseSchema);
export const fetchMidStudent = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<MidStudentReport>> => read(midReportStudentPath(classId, semesterId, studentId, kind), midStudentResponseSchema);

export const fetchMidSheet = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<MidSheet>> => read(`${midReportStudentPath(classId, semesterId, studentId, kind)}/sheet`, midSheetResponseSchema);

export type MidFocusBody = { expected_version: number; learning_focus: string };
export type MidStudentBody = { expected_version: number; accomplishments: string; areas_of_growth: string; classroom_support: string; parental_support: string; closing: string };

export async function saveMidFocus(classId: string, semesterId: string, subjectId: string, body: MidFocusBody, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidReport>> {
  return change(await putJsonWithRefresh(midReportActivityPath(classId, semesterId, subjectId, kind), body), [HttpStatus.OK], parseMid);
}

export async function saveMidStudent(classId: string, semesterId: string, studentId: string, subjectId: string, body: MidStudentBody, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  return change(await putJsonWithRefresh(midReportStudentActivityPath(classId, semesterId, studentId, subjectId, kind), body), [HttpStatus.OK], parseMidStudent);
}

export async function uploadMidPhoto(classId: string, semesterId: string, studentId: string, subjectId: string, file: File, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(midReportPhotosPath(classId, semesterId, studentId, subjectId, kind), form), [HttpStatus.CREATED], parseMidStudent);
}

export async function deleteMidPhoto(classId: string, semesterId: string, studentId: string, subjectId: string, photoId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  return change(await deleteJsonWithRefresh(midReportPhotoPath(classId, semesterId, studentId, subjectId, photoId, kind)), [HttpStatus.OK], parseMidStudent);
}

export async function submitMidReport(classId: string, semesterId: string, version: number, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidReport>> {
  return change(await postJsonWithRefresh(midReportSubmitPath(classId, semesterId, kind), { expected_version: version }), [HttpStatus.OK], parseMid);
}

export async function decideMidReport(classId: string, semesterId: string, stage: string, body: DecideBody, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidReport>> {
  return change(await postJsonWithRefresh(midReportDecisionPath(classId, semesterId, stage, kind), body), [HttpStatus.OK], parseMid);
}


// The main photo of the student: adding one replaces the one there is.
// Sending the approved Mid Semester report to the guardians now, instead of on its day, and the notice again to those who did not get it.
export async function sendMidReportNow(classId: string, semesterId: string, version: number, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidReport>> {
  return change(await putJsonWithRefresh(midReportDeliveryPath(classId, semesterId, kind), { action: "SEND_NOW", expected_version: version }), [HttpStatus.OK], parseMid);
}

export async function resendMidReportNotices(classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidReport>> {
  return change(await postJsonWithRefresh(midReportResendPath(classId, semesterId, kind), {}), [HttpStatus.OK], parseMid);
}

export const fetchMidPublications = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<StudentPublications>> =>
  read(midReportPublicationsPath(classId, semesterId, studentId, kind), studentPublicationsResponseSchema);

export async function uploadMidMainPhoto(classId: string, semesterId: string, studentId: string, slot: MidPhotoSlot, file: File, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(midReportMainPhotoPath(classId, semesterId, studentId, slot, kind), form), [HttpStatus.CREATED], parseMidStudent);
}

export async function deleteMidMainPhoto(classId: string, semesterId: string, studentId: string, slot: MidPhotoSlot, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  return change(await deleteJsonWithRefresh(midReportMainPhotoPath(classId, semesterId, studentId, slot, kind)), [HttpStatus.OK], parseMidStudent);
}

// Texts put into many students at once: the server fills only the parts that are still empty and tells what it left.
export async function fillClassReport(classId: string, month: string, entries: readonly object[]): Promise<ChangeResult<ReportFillResult>> {
  return change(await postJsonWithRefresh(classReportFillPath(classId, month), { entries }), [HttpStatus.OK], (body) => reportFillResponseSchema.safeParse(body).data?.data ?? null);
}

export async function fillMidReport(classId: string, semesterId: string, entries: readonly object[], kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<ReportFillResult>> {
  return change(await postJsonWithRefresh(midReportFillPath(classId, semesterId, kind), { entries }), [HttpStatus.OK], (body) => reportFillResponseSchema.safeParse(body).data?.data ?? null);
}
