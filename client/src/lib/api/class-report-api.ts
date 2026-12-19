import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { gradeReportSectionsOrderPath, gradeReportSectionsPath, reportSectionPath } from "#lib/constants/api.ts";
import { ApiPath, midReportStudentPath as healthStudentPath, midReportEventPhotoPath, midReportEventPhotosPath, classReportTrackerPath, type MidPhotoSlot, classReportMainPhotoPath, classReportPhotoPath, classReportPhotosPath, classReportDeliveryPath, classReportPublicationsPath, classReportResendPath, classReportProgressPath, classReportSheetPath, gradeSubjectsPath, unitReviewChainPath, classReviewChainPath, classReviewChainQueryPath, unitReportScalePath, unitScaleLevelsPath, unitSubjectScalesPath, unitReviewCandidatesPath, classReviewCandidatesPath, subjectMergePath, midReportOverviewPath, midReportPath, midReportPhotoPath, midReportPhotosPath, midReportStudentPath, midReportMainPhotoPath, midReportDeliveryPath, midReportResendPath, midReportPublicationsPath, classReportOverviewPath, classReportPath, classReportStudentPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  classReportResponseSchema,
  gradeSetupResponseSchema,
  gradeSectionsResponseSchema,
  type GradeSection,
  type SaveGradeSection,
  reviewCandidatesResponseSchema,
  reviewChainResponseSchema,
  reportTrackerResponseSchema,
  type ReportTracker,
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

export const fetchReportTracker = (month: string): Promise<ApiResult<ReportTracker>> => read(classReportTrackerPath(month), reportTrackerResponseSchema);

export const fetchGradeSetup = (): Promise<ApiResult<GradeSetup>> => read(ApiPath.GRADES, gradeSetupResponseSchema);

export type GradeSubjectsBody = { subjects: { subject_id: string; scale: string }[] };

export async function saveGradeSubjects(gradeId: string, body: GradeSubjectsBody): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(gradeSubjectsPath(gradeId), body), [HttpStatus.OK], () => true as const);
}

// The phases the narratives of a unit go through with the editor, in order, each with the ids of its reviewers.
// One version of the chain of a unit: from the start (null) or from a month; no phases for a later start takes that version away.
export async function saveReviewChain(unitId: string, kind: string, phases: string[][], effectiveFrom: string | null = null): Promise<ChangeResult<true>> {
  const body = { kind, ...(effectiveFrom ? { effective_from: effectiveFrom } : {}), phases: phases.map((reviewer_ids) => ({ reviewer_ids })) };
  return change(await putJsonWithRefresh(unitReviewChainPath(unitId), body), [HttpStatus.OK], () => true as const);
}

// The names of the levels of the narrative of a unit for one kind of report, lowest first.
// The scale of subjects in every grade of a unit that has them.
export async function saveUnitSubjectScales(unitId: string, subjects: { subject_id: string; scale: string }[]): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(unitSubjectScalesPath(unitId), { subjects }), [HttpStatus.OK], () => true as const);
}

export async function saveReportScale(unitId: string, kind: string, levels: string[]): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(unitReportScalePath(unitId), { kind, levels }), [HttpStatus.OK], () => true as const);
}

// The names of the levels of a subject scale of a unit.
export async function saveSubjectScale(unitId: string, scale: string, levels: string[]): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(unitScaleLevelsPath(unitId), { scale, levels }), [HttpStatus.OK], () => true as const);
}

// The people who can be chosen as reviewers of a unit.
export const fetchReviewCandidates = (unitId: string, kind: string) => read(unitReviewCandidatesPath(unitId, kind), reviewCandidatesResponseSchema);
export const fetchClassReviewChain = (classId: string, kind: string) => read(classReviewChainQueryPath(classId, kind), reviewChainResponseSchema);
export const fetchClassReviewCandidates = (classId: string, kind: string) => read(classReviewCandidatesPath(classId, kind), reviewCandidatesResponseSchema);
export async function saveClassReviewChain(classId: string, kind: string, phases: string[][], effectiveFrom: string | null = null): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(classReviewChainPath(classId), { kind, effective_from: effectiveFrom, phases: phases.map((reviewer_ids) => ({ reviewer_ids })) }), [HttpStatus.OK], () => true as const);
}

// The subject is merged into the one that stays: its reports, grades and assignments move there.
export async function mergeSubject(subjectId: string, intoId: string): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(subjectMergePath(subjectId), { into_id: intoId }), [HttpStatus.OK], () => true as const);
}

// The month is left out for the latest one with a report.
export const fetchReportProgress = (classId: string, month?: string): Promise<ApiResult<ClassProgress>> => read(classReportProgressPath(classId, month), reportProgressResponseSchema);

export const fetchReportSheet = (classId: string, month: string, studentId: string): Promise<ApiResult<ReportSheet>> => read(classReportSheetPath(classId, month, studentId), reportSheetResponseSchema);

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

export async function uploadMidPhoto(classId: string, semesterId: string, studentId: string, subjectId: string, file: File, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(midReportPhotosPath(classId, semesterId, studentId, subjectId, kind), form), [HttpStatus.CREATED], parseMidStudent);
}

export async function deleteMidPhoto(classId: string, semesterId: string, studentId: string, subjectId: string, photoId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ChangeResult<MidStudentReport>> {
  return change(await deleteJsonWithRefresh(midReportPhotoPath(classId, semesterId, studentId, subjectId, photoId, kind)), [HttpStatus.OK], parseMidStudent);
}

export async function uploadMidEventPhoto(classId: string, semesterId: string, studentId: string, eventId: string, file: File, kind: PeriodKind): Promise<ChangeResult<MidStudentReport>> {
  const form = new FormData();
  form.set("file", file);
  return change(await postFormWithRefresh(midReportEventPhotosPath(classId, semesterId, studentId, eventId, kind), form), [HttpStatus.CREATED], parseMidStudent);
}

export async function deleteMidEventPhoto(classId: string, semesterId: string, studentId: string, eventId: string, photoId: string, kind: PeriodKind): Promise<ChangeResult<MidStudentReport>> {
  return change(await deleteJsonWithRefresh(midReportEventPhotoPath(classId, semesterId, studentId, eventId, photoId, kind)), [HttpStatus.OK], parseMidStudent);
}

// The health the report keeps for a student: changed by the homeroom teacher, or taken again from Central.
export type MidHealthBody = { expected_version: number; height_cm: number | null; weight_kg: number | null; vaccines: { vaccine_type: string; received: boolean }[]; health_info: string; dietary_habits: string };

export async function saveMidHealth(classId: string, semesterId: string, studentId: string, body: MidHealthBody, kind: PeriodKind): Promise<ChangeResult<MidStudentReport>> {
  return change(await putJsonWithRefresh(`${healthStudentPath(classId, semesterId, studentId, kind)}/health`, body), [HttpStatus.OK], parseMidStudent);
}

export async function refreshMidHealth(classId: string, semesterId: string, studentId: string, kind: PeriodKind): Promise<ChangeResult<MidStudentReport>> {
  return change(await postJsonWithRefresh(`${healthStudentPath(classId, semesterId, studentId, kind)}/health/refresh`, {}), [HttpStatus.OK], parseMidStudent);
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

const sectionsOf = (body: unknown) => {
  const parsed = gradeSectionsResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};

// The parts of the Monthly report of a grade; each answer is every section of the grade, in order.
export async function createReportSection(gradeId: string, body: SaveGradeSection): Promise<ChangeResult<GradeSection[]>> {
  return change(await postJsonWithRefresh(gradeReportSectionsPath(gradeId), body), [HttpStatus.CREATED], sectionsOf);
}

export async function updateReportSection(sectionId: string, body: SaveGradeSection): Promise<ChangeResult<GradeSection[]>> {
  return change(await putJsonWithRefresh(reportSectionPath(sectionId), body), [HttpStatus.OK], sectionsOf);
}

export async function removeReportSection(sectionId: string): Promise<ChangeResult<GradeSection[]>> {
  return change(await deleteJsonWithRefresh(reportSectionPath(sectionId)), [HttpStatus.OK], sectionsOf);
}

export async function orderReportSections(gradeId: string, ids: string[]): Promise<ChangeResult<GradeSection[]>> {
  return change(await putJsonWithRefresh(gradeReportSectionsOrderPath(gradeId), { ids }), [HttpStatus.OK], sectionsOf);
}
