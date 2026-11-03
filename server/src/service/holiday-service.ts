import { AttendanceErrorMessage } from "../constants/attendance";
import { HolidayErrorMessage } from "../constants/holiday";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { toHolidayResponse, type HolidayRange, type HolidayResponse } from "../model/holiday-model";
import { formatIsoDate, parseIsoDate, schoolDaysBetween } from "../utils/date";
import type { HolidayBody } from "../validation/holiday-validation";
import { activeYearCovering } from "./attendance-year";

const SERIALIZATION_FAILURE = "P2034";

// A transaction client or the plain one, so a check can run inside a save.
type Db = Pick<typeof prismaClient, "schoolHoliday">;

type Rules = { db: Pick<Prisma.TransactionClient, "schoolHoliday" | "attendanceRecord">; body: HolidayBody; ignoreId?: string };

// The same rules for a new holiday and for a changed one.
async function assertAllowed({ db, body, ignoreId }: Rules) {
  await activeYearCovering(body.start_date, body.end_date);
  if (schoolDaysBetween(body.start_date, body.end_date).length === 0) throw new ResponseError(400, HolidayErrorMessage.NO_SCHOOL_DAY);

  const start = parseIsoDate(body.start_date);
  const end = parseIsoDate(body.end_date);
  const overlap = await db.schoolHoliday.count({ where: { id: ignoreId ? { not: ignoreId } : undefined, start_date: { lte: end }, end_date: { gte: start } } });
  if (overlap > 0) throw new ResponseError(409, HolidayErrorMessage.OVERLAPS);

  // Days that already have attendance can not become holidays, or the records would silently disappear from the recap.
  const recorded = await db.attendanceRecord.findFirst({ where: { date: { gte: start, lte: end } }, orderBy: { date: "asc" }, select: { date: true } });
  if (recorded) throw new ResponseError(409, `${HolidayErrorMessage.HAS_ATTENDANCE}: ${formatIsoDate(recorded.date)}`);
}

// Serializable, so a holiday and a save of the same day never both win.
async function write<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prismaClient.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === SERIALIZATION_FAILURE) {
      throw new ResponseError(409, HolidayErrorMessage.CHANGED);
    }
    throw error;
  }
}

// Holidays of the active academic year. Anyone signed in may read them; only attendance managers change them.
export class HolidayService {
  static async list(): Promise<HolidayResponse[]> {
    const year = await prismaClient.academicYear.findFirst({ where: { is_active: true }, select: { start_date: true, end_date: true } });
    if (!year) return [];
    const holidays = await prismaClient.schoolHoliday.findMany({
      where: { end_date: { gte: year.start_date }, ...(year.end_date ? { start_date: { lte: year.end_date } } : {}) },
      orderBy: [{ start_date: "asc" }, { id: "asc" }],
    });
    return holidays.map(toHolidayResponse);
  }

  // The holidays that touch a range, as plain dates for counting school days.
  static async rangesBetween(from: string, to: string): Promise<HolidayRange[]> {
    const holidays = await prismaClient.schoolHoliday.findMany({
      where: { start_date: { lte: parseIsoDate(to) }, end_date: { gte: parseIsoDate(from) } },
      select: { start_date: true, end_date: true },
    });
    return holidays.map((holiday) => ({ start_date: formatIsoDate(holiday.start_date), end_date: formatIsoDate(holiday.end_date) }));
  }

  // 400 when the day is a holiday. Pass a transaction client to make the check part of a save.
  static async assertSchoolDay(isoDate: string, db: Db = prismaClient) {
    const date = parseIsoDate(isoDate);
    const holiday = await db.schoolHoliday.findFirst({ where: { start_date: { lte: date }, end_date: { gte: date } }, select: { id: true } });
    if (holiday) throw new ResponseError(400, AttendanceErrorMessage.HOLIDAY);
  }

  static async create(body: HolidayBody, principal: AuthPrincipal): Promise<HolidayResponse> {
    const holiday = await write(async (tx) => {
      await assertAllowed({ db: tx, body });
      return tx.schoolHoliday.create({
        data: { name: body.name, start_date: parseIsoDate(body.start_date), end_date: parseIsoDate(body.end_date), created_by_id: principal.user.id },
      });
    });
    return toHolidayResponse(holiday);
  }

  static async update(id: string, body: HolidayBody): Promise<HolidayResponse> {
    const holiday = await write(async (tx) => {
      if (!(await tx.schoolHoliday.findUnique({ where: { id }, select: { id: true } }))) throw new ResponseError(404, HolidayErrorMessage.NOT_FOUND);
      await assertAllowed({ db: tx, body, ignoreId: id });
      return tx.schoolHoliday.update({
        where: { id },
        data: { name: body.name, start_date: parseIsoDate(body.start_date), end_date: parseIsoDate(body.end_date) },
      });
    });
    return toHolidayResponse(holiday);
  }

  // Removing a holiday only makes its days school days again, so nothing needs checking.
  static async remove(id: string): Promise<{ id: string }> {
    const removed = await prismaClient.schoolHoliday.deleteMany({ where: { id } });
    if (removed.count === 0) throw new ResponseError(404, HolidayErrorMessage.NOT_FOUND);
    return { id };
  }
}
