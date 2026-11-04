import { AttendanceErrorMessage } from "../constants/attendance";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import { parseIsoDate } from "../utils/date";

// The active academic year holding every given date, or 400.
export async function activeYearCovering(...isoDates: string[]) {
  const year = await yearCovering(...isoDates);
  if (!year.is_active) throw new ResponseError(400, AttendanceErrorMessage.OUTSIDE_YEAR);
  return year;
}

export async function yearCovering(...isoDates: string[]) {
  const dates = isoDates.map(parseIsoDate);
  const earliest = new Date(Math.min(...dates.map((date) => date.getTime())));
  const latest = new Date(Math.max(...dates.map((date) => date.getTime())));
  const year = await prismaClient.academicYear.findFirst({
    where: { start_date: { lte: earliest }, OR: [{ end_date: null }, { end_date: { gte: latest } }] },
    select: { id: true, start_date: true, end_date: true, is_active: true },
  });
  if (!year) throw new ResponseError(400, AttendanceErrorMessage.OUTSIDE_YEAR);
  return year;
}
