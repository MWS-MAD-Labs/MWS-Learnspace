import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { addDays, formatIsoDate, parseIsoDate } from "./date";

const MONDAY = 1;
const WEEK_SPAN_DAYS = 6;

export type ReportPeriod = { start: string; end: string };

// The last day of the month a date starts.
const monthEnd = (start: string) => {
  const first = parseIsoDate(start);
  return formatIsoDate(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)));
};

// A report follows the calendar: a Monday week, a calendar month, or a semester (whole or up to its mid point).
// The start picks the period, the end is never typed.
export async function reportPeriod(type: IepReportType, start: string): Promise<ReportPeriod> {
  switch (type) {
    case IepReportType.WEEKLY:
      if (parseIsoDate(start).getUTCDay() !== MONDAY) throw new ResponseError(400, IepErrorMessage.PERIOD_NOT_WEEK);
      return { start, end: addDays(start, WEEK_SPAN_DAYS) };
    case IepReportType.MONTHLY:
      if (!start.endsWith("-01")) throw new ResponseError(400, IepErrorMessage.PERIOD_NOT_MONTH);
      return { start, end: monthEnd(start) };
    case IepReportType.SEMESTER:
    case IepReportType.MID_SEMESTER: {
      const semester = await prismaClient.semester.findFirst({ where: { start_date: parseIsoDate(start) }, select: { end_date: true, half_end_date: true } });
      if (!semester) throw new ResponseError(400, IepErrorMessage.PERIOD_NOT_SEMESTER);
      if (type === IepReportType.SEMESTER) return { start, end: formatIsoDate(semester.end_date) };
      if (!semester.half_end_date) throw new ResponseError(400, IepErrorMessage.PERIOD_NO_HALF);
      return { start, end: formatIsoDate(semester.half_end_date) };
    }
  }
}
