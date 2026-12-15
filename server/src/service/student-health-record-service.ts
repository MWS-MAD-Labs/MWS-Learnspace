import { CacheKey, cacheKey } from "../constants/cache";
import { ClassReportErrorMessage, EDITABLE_STATUSES, MidSemesterErrorMessage, VACCINES, type PeriodKind, type VaccineKey } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { MidHealthHistoryRow } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import type { SaveMidHealthRequest } from "../validation/mid-semester-report-validation";
import { ClassAccessService } from "./class-access-service";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { StudentHealthService, type StudentMeasures } from "./student-health-service";

const KINDS: PeriodKind[] = ["MID_SEMESTER", "SEMESTER"];

type Vaccines = { vaccine_type: VaccineKey; received: boolean }[];
const vaccinesOf = (value: unknown): Vaccines => {
  const rows = Array.isArray(value) ? (value as Vaccines) : [];
  return VACCINES.map((vaccine_type) => ({ vaccine_type, received: rows.some((row) => row.vaccine_type === vaccine_type && row.received) }));
};
const fromCentral = (measures: StudentMeasures) => ({ height_cm: measures.height_cm, weight_kg: measures.weight_kg, vaccines: vaccinesOf(measures.vaccines), health_info: measures.health_info, dietary_habits: measures.dietary_habits });

export type HealthRecord = { height_cm: number | null; weight_kg: number | null; vaccines: Vaccines; health_info: string; dietary_habits: string; version: number; taken_at: Date };

// The health of a student as each Mid Semester and Semester report keeps it. The report takes it from Central the first time it is read; the homeroom teacher
// changes it, or takes it again from Central, while the report can be written. What the report keeps is what it says, and what the next one is compared with.
export class StudentHealthRecordService {
  // The record of the report; taken from Central when there is none yet, and none while Central cannot answer.
  static async of(student: { id: string; central_id: string }, semesterId: string, kind: PeriodKind): Promise<HealthRecord | null> {
    const where = { student_id_semester_id_kind: { student_id: student.id, semester_id: semesterId, kind } };
    const found = await prismaClient.studentHealthRecord.findUnique({ where });
    if (found) return { ...found, vaccines: vaccinesOf(found.vaccines) };
    const measures = await StudentHealthService.measures(student.central_id);
    if (!measures) return null;
    const made = await prismaClient.studentHealthRecord.upsert({ where, create: { student_id: student.id, semester_id: semesterId, kind, ...fromCentral(measures) }, update: {} });
    return { ...made, vaccines: vaccinesOf(made.vaccines) };
  }

  // Every Mid Semester and Semester report of the school year of the semester, in order, with what each kept.
  static async history(studentId: string, semesterId: string, kind: PeriodKind): Promise<MidHealthHistoryRow[]> {
    const current = await prismaClient.semester.findUniqueOrThrow({ where: { id: semesterId }, select: { academic_year_id: true } });
    const semesters = await prismaClient.semester.findMany({ where: { academic_year_id: current.academic_year_id }, orderBy: { position: "asc" }, select: { id: true, name: true, position: true } });
    const records = await prismaClient.studentHealthRecord.findMany({ where: { student_id: studentId, semester_id: { in: semesters.map((row) => row.id) } }, select: { semester_id: true, kind: true, height_cm: true, weight_kg: true } });
    return semesters.flatMap((semester) =>
      KINDS.map((each) => {
        const record = records.find((row) => row.semester_id === semester.id && row.kind === each);
        const height = record?.height_cm ?? null;
        const weight = record?.weight_kg ?? null;
        return { semester_id: semester.id, semester_name: semester.name, position: semester.position, kind: each, height_cm: height, weight_kg: weight, bmi: StudentHealthService.bmi(height, weight), current: semester.id === semesterId && each === kind };
      }),
    );
  }

  // The homeroom teacher, while the report can be written.
  private static async writable(kind: PeriodKind, classId: string, semesterId: string, studentId: string, principal: AuthPrincipal) {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(await ClassAccessService.isHomeroom(classId, principal))) throw new ResponseError(403, MidSemesterErrorMessage.NOT_HEALTH_WRITER);
    if (!EDITABLE_STATUSES.includes(context.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true, central_id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return { context, student };
  }

  static async save(kind: PeriodKind, classId: string, semesterId: string, studentId: string, request: SaveMidHealthRequest, principal: AuthPrincipal): Promise<void> {
    const { context, student } = await StudentHealthRecordService.writable(kind, classId, semesterId, studentId, principal);
    const where = { student_id_semester_id_kind: { student_id: student.id, semester_id: context.semester.id, kind } };
    const found = await prismaClient.studentHealthRecord.findUnique({ where, select: { version: true } });
    if ((found?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
    const data = { height_cm: request.height_cm, weight_kg: request.weight_kg, vaccines: vaccinesOf(request.vaccines), health_info: request.health_info, dietary_habits: request.dietary_habits, updated_by_id: principal.user.id };
    // The version is counted where it is written, so two saves of the same version cannot both pass.
    if (found) {
      const changed = await prismaClient.studentHealthRecord.updateMany({ where: { student_id: student.id, semester_id: context.semester.id, kind, version: request.expected_version }, data: { ...data, version: { increment: 1 } } });
      if (changed.count === 0) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
    } else await prismaClient.studentHealthRecord.create({ data: { student_id: student.id, semester_id: context.semester.id, kind, ...data } });
  }

  // Taken again from Central, as it is now, in place of what the report kept.
  static async refresh(kind: PeriodKind, classId: string, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<void> {
    const { context, student } = await StudentHealthRecordService.writable(kind, classId, semesterId, studentId, principal);
    await Cache.del(cacheKey(CacheKey.STUDENT_HEALTH, student.central_id));
    const measures = await StudentHealthService.measures(student.central_id);
    if (!measures) throw new ResponseError(503, MidSemesterErrorMessage.HEALTH_UNAVAILABLE);
    const where = { student_id_semester_id_kind: { student_id: student.id, semester_id: context.semester.id, kind } };
    const data = { ...fromCentral(measures), taken_at: new Date(), updated_by_id: principal.user.id };
    await prismaClient.studentHealthRecord.upsert({ where, create: { student_id: student.id, semester_id: context.semester.id, kind, ...data }, update: { ...data, version: { increment: 1 } } });
  }
}
