import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { addDays, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { closingOf, daysInWeek, weeksOfSemester, type CalendarSemester, type CalendarWeek, type IepClosing } from "../utils/iep-calendar";
import { serializable } from "../utils/iep-transaction";
import type { IepWeekListQuery, IepWeekUpdateRequest } from "../validation/iep-week-validation";

type Db = Pick<typeof prismaClient, "iepWeek" | "semester" | "iepWeeklyEvidence" | "iepReport">;

export type IepWeekItem = {
  id: string;
  semester_id: string;
  month: string;
  week_number: number;
  start_date: string;
  end_date: string;
  days: number;
  closing: IepClosing[];
  edited: boolean;
  locked: boolean;
  // The week began today or before: its dates stay.
  started: boolean;
};

type Row = { id: string; semester_id: string; month: string; week_number: number; start_date: Date; end_date: Date; edited_at: Date | null };

const semesterOf = (row: { start_date: Date; end_date: Date; half_end_date: Date | null }): CalendarSemester => ({
  start: formatIsoDate(row.start_date),
  end: formatIsoDate(row.end_date),
  half_end: row.half_end_date ? formatIsoDate(row.half_end_date) : null,
});

const weekOf = (row: Row): CalendarWeek => ({ month: row.month, week_number: row.week_number, start: formatIsoDate(row.start_date), end: formatIsoDate(row.end_date) });

// The weeks the IEP plans follow. They are made from the semesters of Central and kept; a week a person moved is never made again.
export class IepWeekService {
  // The semesters the weeks are made for: those of the active school year and any that has not ended.
  static async semesters(db: Db, today: string) {
    return db.semester.findMany({
      where: { OR: [{ academic_year: { is_active: true } }, { end_date: { gte: parseIsoDate(today) } }] },
      select: { id: true, start_date: true, end_date: true, half_end_date: true },
      orderBy: { start_date: "asc" },
    });
  }

  // Makes the weeks that are missing. Returns how many it made. Safe to run again.
  static async ensure(db: Db, today: string): Promise<number> {
    const semesters = await IepWeekService.semesters(db, today);
    let made = 0;
    for (const semester of semesters) {
      const data = weeksOfSemester({ start: formatIsoDate(semester.start_date), end: formatIsoDate(semester.end_date) }).map((week) => ({
        semester_id: semester.id,
        month: week.month,
        week_number: week.week_number,
        start_date: parseIsoDate(week.start),
        end_date: parseIsoDate(week.end),
      }));
      made += (await db.iepWeek.createMany({ data, skipDuplicates: true })).count;
    }
    return made;
  }

  // Every week of the semesters known, first to last, with the semesters to tell what a week closes. A week not made yet shows as
  // it will be made.
  static async calendar(db: Db): Promise<{ weeks: CalendarWeek[]; semesters: CalendarSemester[] }> {
    const [rows, semesters] = await Promise.all([
      db.iepWeek.findMany({ orderBy: { start_date: "asc" }, select: { id: true, semester_id: true, month: true, week_number: true, start_date: true, end_date: true, edited_at: true } }),
      db.semester.findMany({ select: { start_date: true, end_date: true, half_end_date: true } }),
    ]);
    const weeks = rows.map(weekOf);
    const calendar = semesters.map(semesterOf);
    for (const semester of calendar) {
      for (const week of weeksOfSemester(semester)) {
        if (!weeks.some((other) => other.start <= week.end && week.start <= other.end)) weeks.push(week);
      }
    }
    return { weeks: weeks.sort((a, b) => a.start.localeCompare(b.start)), semesters: calendar };
  }

  // The week of a day and the weeks before it, closest last. For the seeds of the sample data.
  static async around(db: Db, today: string, back: number): Promise<{ past: CalendarWeek[]; current: CalendarWeek }> {
    await IepWeekService.ensure(db, today);
    const { weeks } = await IepWeekService.calendar(db);
    const index = weeks.findIndex((week) => week.start <= today && today <= week.end);
    if (index < 0) throw new ResponseError(404, IepErrorMessage.WEEK_NOT_FOUND);
    return { past: weeks.slice(Math.max(0, index - back), index), current: weeks[index]! };
  }

  static async list(query: IepWeekListQuery): Promise<{ items: IepWeekItem[] }> {
    const [rows, semesters] = await Promise.all([
      prismaClient.iepWeek.findMany({
        where: query.semester_id ? { semester_id: query.semester_id } : {},
        orderBy: { start_date: "asc" },
        select: { id: true, semester_id: true, month: true, week_number: true, start_date: true, end_date: true, edited_at: true },
      }),
      prismaClient.semester.findMany({ select: { start_date: true, end_date: true, half_end_date: true } }),
    ]);
    const all = rows.map(weekOf);
    const calendar = semesters.map(semesterOf);
    const locked = await Promise.all(rows.map((row) => IepWeekService.isLocked(prismaClient, row)));
    const today = todayIn(SCHOOL_TIME_ZONE);
    return {
      items: rows.map((row, index) => ({
        id: row.id,
        semester_id: row.semester_id,
        month: row.month,
        week_number: row.week_number,
        start_date: all[index]!.start,
        end_date: all[index]!.end,
        days: daysInWeek(all[index]!),
        closing: closingOf(all[index]!, all, calendar),
        edited: row.edited_at !== null,
        locked: locked[index]!,
        started: all[index]!.start <= today,
      })),
    };
  }

  // A week whose plans carry submitted evidence or a report keeps its dates.
  private static async isLocked(db: Db, row: { start_date: Date; end_date: Date }): Promise<boolean> {
    if ((await db.iepWeeklyEvidence.count({ where: { status: IepEvidenceStatus.SUBMITTED, week_starting: { gte: row.start_date, lte: row.end_date } } })) > 0) return true;
    return (await db.iepReport.count({ where: { report_type: IepReportType.WEEKLY, period_start: { gte: row.start_date, lte: row.end_date } } })) > 0;
  }

  // Moves the first and the last day of a week that has not started. The boundary moves with the week beside it: a new last day is the
  // day before the next week begins, a new first day is the day after the week before ends, so the semester never has a gap or a
  // day in two weeks. The plans of the weeks that moved follow, with their drafts of evidence.
  static async update(weekId: string, request: IepWeekUpdateRequest, principal: AuthPrincipal): Promise<IepWeekItem> {
    const found = await prismaClient.iepWeek.findUnique({ where: { id: weekId }, include: { semester: { select: { start_date: true, end_date: true } } } });
    if (!found) throw new ResponseError(404, IepErrorMessage.WEEK_NOT_FOUND);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const oldStart = formatIsoDate(found.start_date);
    const oldEnd = formatIsoDate(found.end_date);
    if (oldStart <= today) throw new ResponseError(409, IepErrorMessage.WEEK_STARTED);
    if (request.start_date > request.end_date) throw new ResponseError(400, IepErrorMessage.WEEK_DATES_ORDER);
    const semester = { start: formatIsoDate(found.semester.start_date), end: formatIsoDate(found.semester.end_date) };
    if (request.start_date < semester.start || request.end_date > semester.end) throw new ResponseError(400, IepErrorMessage.WEEK_OUTSIDE_SEMESTER);
    if (await IepWeekService.isLocked(prismaClient, found)) throw new ResponseError(409, IepErrorMessage.WEEK_LOCKED);
    const startMoved = request.start_date !== oldStart;
    const endMoved = request.end_date !== oldEnd;
    if (startMoved && request.start_date <= today) throw new ResponseError(400, IepErrorMessage.WEEK_IN_PAST);

    const all = await prismaClient.iepWeek.findMany({ where: { semester_id: found.semester_id }, orderBy: { start_date: "asc" }, select: { id: true, start_date: true, end_date: true } });
    const index = all.findIndex((row) => row.id === weekId);
    const before = all[index - 1] ?? null;
    const after = all[index + 1] ?? null;
    if ((startMoved && !before) || (endMoved && !after)) throw new ResponseError(409, IepErrorMessage.WEEK_SEMESTER_EDGE);

    // The weeks beside it that move with it, each with its new dates; they must be free and keep at least a day.
    const moves: { id: string; from: { start: string; end: string }; to: { start: string; end: string } }[] = [
      { id: weekId, from: { start: oldStart, end: oldEnd }, to: { start: request.start_date, end: request.end_date } },
    ];
    if (startMoved && before) {
      const from = { start: formatIsoDate(before.start_date), end: formatIsoDate(before.end_date) };
      moves.push({ id: before.id, from, to: { start: from.start, end: addDays(request.start_date, -1) } });
    }
    if (endMoved && after) {
      const from = { start: formatIsoDate(after.start_date), end: formatIsoDate(after.end_date) };
      moves.push({ id: after.id, from, to: { start: addDays(request.end_date, 1), end: from.end } });
    }
    for (const move of moves.slice(1)) {
      if (move.from.start <= today || (await IepWeekService.isLocked(prismaClient, { start_date: parseIsoDate(move.from.start), end_date: parseIsoDate(move.from.end) }))) {
        throw new ResponseError(409, IepErrorMessage.WEEK_NEIGHBOR_LOCKED);
      }
      if (move.to.start > move.to.end) throw new ResponseError(409, IepErrorMessage.WEEK_NEIGHBOR_EMPTY);
    }

    await serializable(async (tx) => {
      const now = new Date();
      for (const move of moves) {
        // The plan of a month starts with its first week and ends with its last: it follows the week at either edge. The drafts of
        // evidence of the week follow too.
        const [fromStart, fromEnd] = [parseIsoDate(move.from.start), parseIsoDate(move.from.end)];
        if (move.to.start !== move.from.start) {
          await tx.iepWeeklyEvidence.updateMany({ where: { week_starting: fromStart }, data: { week_starting: parseIsoDate(move.to.start) } });
          await tx.iepPlan.updateMany({ where: { period_start: fromStart }, data: { period_start: parseIsoDate(move.to.start), version: { increment: 1 } } });
        }
        if (move.to.end !== move.from.end) await tx.iepPlan.updateMany({ where: { period_end: fromEnd }, data: { period_end: parseIsoDate(move.to.end), version: { increment: 1 } } });
        await tx.iepWeek.update({ where: { id: move.id }, data: { start_date: parseIsoDate(move.to.start), end_date: parseIsoDate(move.to.end), edited_by_id: principal.user.id, edited_at: now } });
      }
    });
    return (await IepWeekService.list({ semester_id: found.semester_id })).items.find((entry) => entry.id === weekId)!;
  }
}
