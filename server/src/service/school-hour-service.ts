import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { SCHOOL_HOUR_INCLUDE, toSchoolHourResponse, type SchoolHourResponse } from "../model/school-hour-model";
import { SchoolHourErrorMessage } from "../constants/school-hour";
import { parseIsoDate } from "../utils/date";
import { toMinutes, type SchoolHourBody } from "../validation/school-hour-validation";

const SERIALIZATION_FAILURE = "P2034";

type Rules = { db: Prisma.TransactionClient; body: SchoolHourBody; ignoreId?: string };

const shareDay = (left: readonly string[], right: readonly string[]) => left.some((day) => right.includes(day));

// Two dated entries clash when their dates cross; a missing date means "always".
const datesCross = (body: SchoolHourBody, other: { start_date: Date | null; end_date: Date | null }) =>
  body.start_date !== null &&
  other.start_date !== null &&
  other.end_date !== null &&
  parseIsoDate(body.start_date) <= other.end_date &&
  parseIsoDate(body.end_date!) >= other.start_date;

// The same rules for a new entry and for a changed one. A regular schedule can be replaced by a dated one,
// but two regular ones for a unit can not share a day, and two dated ones can not cross on a day.
async function assertAllowed({ db, body, ignoreId }: Rules) {
  const unit = await db.unit.findUnique({ where: { id: body.unit_id }, select: { id: true } });
  if (!unit) throw new ResponseError(404, SchoolHourErrorMessage.UNIT_NOT_FOUND);

  const others = await db.schoolHour.findMany({
    where: { unit_id: body.unit_id, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
    select: { days: true, start_date: true, end_date: true },
  });
  const dated = body.start_date !== null;
  for (const other of others.filter((entry) => shareDay(entry.days, body.days))) {
    const otherDated = other.start_date !== null;
    if (!dated && !otherDated) throw new ResponseError(409, SchoolHourErrorMessage.OVERLAPS_REGULAR);
    if (dated && otherDated && datesCross(body, other)) throw new ResponseError(409, SchoolHourErrorMessage.OVERLAPS_DATED);
  }
}

// Serializable, so two managers never both add the schedule that only one of them may have.
async function write<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prismaClient.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === SERIALIZATION_FAILURE) {
      throw new ResponseError(409, SchoolHourErrorMessage.CHANGED);
    }
    throw error;
  }
}

const dataOf = (body: SchoolHourBody) => ({
  unit_id: body.unit_id,
  name: body.name,
  start_minute: toMinutes(body.start_time),
  end_minute: toMinutes(body.end_time),
  days: body.days,
  start_date: body.start_date ? parseIsoDate(body.start_date) : null,
  end_date: body.end_date ? parseIsoDate(body.end_date) : null,
});

// When each unit starts and ends. Anyone signed in reads them, for the clock; attendance managers change them.
export class SchoolHourService {
  static async list(): Promise<SchoolHourResponse[]> {
    const rows = await prismaClient.schoolHour.findMany({
      include: SCHOOL_HOUR_INCLUDE,
      orderBy: [{ unit: { name: "asc" } }, { start_date: { sort: "asc", nulls: "first" } }, { start_minute: "asc" }, { id: "asc" }],
    });
    return rows.map(toSchoolHourResponse);
  }

  static async create(body: SchoolHourBody, principal: AuthPrincipal): Promise<SchoolHourResponse> {
    const row = await write(async (tx) => {
      await assertAllowed({ db: tx, body });
      return tx.schoolHour.create({ data: { ...dataOf(body), created_by_id: principal.user.id }, include: SCHOOL_HOUR_INCLUDE });
    });
    return toSchoolHourResponse(row);
  }

  static async update(id: string, body: SchoolHourBody): Promise<SchoolHourResponse> {
    const row = await write(async (tx) => {
      if (!(await tx.schoolHour.findUnique({ where: { id }, select: { id: true } }))) throw new ResponseError(404, SchoolHourErrorMessage.NOT_FOUND);
      await assertAllowed({ db: tx, body, ignoreId: id });
      return tx.schoolHour.update({ where: { id }, data: dataOf(body), include: SCHOOL_HOUR_INCLUDE });
    });
    return toSchoolHourResponse(row);
  }

  static async remove(id: string): Promise<{ id: string }> {
    const removed = await prismaClient.schoolHour.deleteMany({ where: { id } });
    if (removed.count === 0) throw new ResponseError(404, SchoolHourErrorMessage.NOT_FOUND);
    return { id };
  }
}
