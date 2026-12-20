import { z } from "zod";
import { CacheKey, cacheKey } from "../constants/cache";
import { studentHealthPath } from "../constants/central";
import { VACCINES, type VaccineKey } from "../constants/class-report";
import { AttendanceStatus } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { CentralHttpClient, CentralUnavailableError } from "../lib/central-http";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import { LIMITS } from "../constants/limits";

const HEALTH_TTL_SECONDS = 600;

// What Central says of the health of a student: the last height and weight, and every vaccine with whether it was had.
const healthSchema = z.object({
  data: z.object({
    updated_at: z.iso.datetime().nullable().default(null),
    height_cm: z.number().nullable().default(null),
    weight_kg: z.number().nullable().default(null),
    bmi: z.number().nullable().default(null),
    measurements: z.array(z.object({ id: z.string(), measured_at: z.iso.date(), height_cm: z.number().nullable(), weight_kg: z.number().nullable(), bmi: z.number().nullable(), corrects_measurement_id: z.string().nullable().default(null) })).max(LIMITS.HEALTH_MEASUREMENTS_MAX).default([]),
    vaccines: z.array(z.object({ vaccine_type: z.enum(VACCINES), received: z.boolean() })).default([]),
    notes: z.array(z.object({ category: z.string(), description: z.string(), status: z.string() })).default([]),
  }),
});

// `health_info` and `dietary_habits` are the active notes of Central of each kind, one to a line.
export type StudentMeasures = { central_updated_at: string | null; height_cm: number | null; weight_kg: number | null; bmi: number | null; measurements: { id: string; measured_at: string; height_cm: number | null; weight_kg: number | null; bmi: number | null; corrects_measurement_id: string | null }[]; vaccines: { vaccine_type: VaccineKey; received: boolean }[]; health_info: string; dietary_habits: string };

const activeNotes = (notes: { category: string; description: string; status: string }[], category: string) =>
  notes
    .filter((note) => note.category === category && note.status === "ACTIVE")
    .map((note) => note.description.trim())
    .filter((text) => text !== "")
    .join("\n");
export type MidAttendance = { with_permission: number; without_permission: number; sick: number };

// The health of a student for the Mid Semester report: read from Central, which keeps it, and held for a little while so the page of a student does not ask
// for it at every look. Central says who looked (every read is kept there), and a Central that cannot answer leaves the health empty rather than the page broken.
export class StudentHealthService {
  static async measures(studentCentralId: string): Promise<StudentMeasures | null> {
    const key = cacheKey(CacheKey.STUDENT_HEALTH, studentCentralId);
    const held = await Cache.get<StudentMeasures>(key);
    if (held) return held;
    try {
      const parsed = healthSchema.safeParse(await CentralHttpClient.get(studentHealthPath(studentCentralId)));
      if (!parsed.success) return null;
      const measures: StudentMeasures = { central_updated_at: parsed.data.data.updated_at, height_cm: parsed.data.data.height_cm, weight_kg: parsed.data.data.weight_kg, bmi: parsed.data.data.bmi ?? StudentHealthService.bmi(parsed.data.data.height_cm, parsed.data.data.weight_kg), measurements: parsed.data.data.measurements, vaccines: VACCINES.map((vaccine_type) => ({ vaccine_type, received: parsed.data.data.vaccines.some((row) => row.vaccine_type === vaccine_type && row.received) })), health_info: activeNotes(parsed.data.data.notes, "HEALTH_INFO"), dietary_habits: activeNotes(parsed.data.data.notes, "DIETARY_HABITS") };
      await Cache.set(key, measures, HEALTH_TTL_SECONDS);
      return measures;
    } catch (error) {
      if (!(error instanceof CentralUnavailableError)) throw error;
      logger.warn("The health of a student could not be read from Central", { error: String(error) });
      return null;
    }
  }

  // Weight over the square of the height in metres, one decimal; none until both are known.
  static bmi(height: number | null, weight: number | null): number | null {
    if (!height || !weight) return null;
    return Math.round((weight / (height / 100) ** 2) * 10) / 10;
  }

  // The days a student was away between two days, as the report tells them: with permission, without it, and sick.
  static async attendance(studentId: string, from: Date, to: Date): Promise<MidAttendance> {
    const rows = await prismaClient.attendanceRecord.groupBy({ by: ["status"], where: { student_id: studentId, date: { gte: from, lte: to }, status: { in: [AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE, AttendanceStatus.UNEXCUSED_ABSENCE] } }, _count: { _all: true } });
    const count = (status: AttendanceStatus) => rows.find((row) => row.status === status)?._count._all ?? 0;
    return { with_permission: count(AttendanceStatus.EXCUSED_ABSENCE), without_permission: count(AttendanceStatus.UNEXCUSED_ABSENCE), sick: count(AttendanceStatus.SICK) };
  }
}
