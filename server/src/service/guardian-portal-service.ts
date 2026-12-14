import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GUARDIAN_PORTAL_ID, GuardianAuthMessage, GuardianPortalMessage } from "../constants/guardian-auth";
import { ResponseError } from "../error/response-error";
import { GuardianAccessMode, type GuardianAccessPeriod, type GuardianPortalSetting, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { describePeriod, nextPeriodAfter, openPeriodOn, periodsOverlap, periodState, type PeriodState } from "../utils/guardian-portal";
import type { GuardianPeriodBody, GuardianPortalBody } from "../validation/guardian-portal-validation";

export type GuardianPeriodResponse = {
  id: string;
  name: string;
  opens_on: string;
  closes_on: string;
  fill_deadline: string;
  covers_from: string | null;
  covers_to: string | null;
  state: PeriodState;
};

export type GuardianPortalResponse = {
  is_open: boolean;
  access_mode: GuardianAccessMode;
  report_days: number | null;
  session_hours: number;
  updated_at: string;
  updated_by: string | null;
};

export type GuardianPortalStatus = { open: boolean; message: string | null };

const day = (value: Date) => formatIsoDate(value);
const dayOrNull = (value: Date | null) => (value ? formatIsoDate(value) : null);

export const toPeriodResponse = (row: GuardianAccessPeriod, today: string): GuardianPeriodResponse => {
  const period = { opens_on: day(row.opens_on), closes_on: day(row.closes_on) };
  return { id: row.id, name: row.name, ...period, fill_deadline: day(row.fill_deadline), covers_from: dayOrNull(row.covers_from), covers_to: dayOrNull(row.covers_to), state: periodState(period, today) };
};

const toResponse = (row: GuardianPortalSetting, updatedBy: string | null): GuardianPortalResponse => ({
  is_open: row.is_open,
  access_mode: row.access_mode,
  report_days: row.report_days,
  session_hours: row.session_hours,
  updated_at: row.updated_at.toISOString(),
  updated_by: updatedBy,
});

const snapshot = (row: GuardianPortalSetting): Prisma.InputJsonValue => ({ is_open: row.is_open, access_mode: row.access_mode, report_days: row.report_days, session_hours: row.session_hours });
const periodSnapshot = (row: GuardianAccessPeriod): Prisma.InputJsonValue => ({
  name: row.name,
  opens_on: day(row.opens_on),
  closes_on: day(row.closes_on),
  fill_deadline: day(row.fill_deadline),
  covers_from: dayOrNull(row.covers_from),
  covers_to: dayOrNull(row.covers_to),
});

const dataOf = (body: GuardianPeriodBody) => ({
  name: body.name,
  opens_on: parseIsoDate(body.opens_on),
  closes_on: parseIsoDate(body.closes_on),
  fill_deadline: parseIsoDate(body.fill_deadline),
  covers_from: body.covers_from ? parseIsoDate(body.covers_from) : null,
  covers_to: body.covers_to ? parseIsoDate(body.covers_to) : null,
});

// When families can open the portal, and how long they can read. One setting for the school, and the periods in which it opens.
export class GuardianPortalService {
  static async current(): Promise<GuardianPortalSetting> {
    return prismaClient.guardianPortalSetting.findUniqueOrThrow({ where: { id: GUARDIAN_PORTAL_ID } });
  }

  static async get(): Promise<GuardianPortalResponse> {
    const row = await GuardianPortalService.current();
    const actor = row.updated_by_id ? await prismaClient.user.findUnique({ where: { id: row.updated_by_id }, select: { email: true } }) : null;
    return toResponse(row, actor?.email ?? null);
  }

  static async update(body: GuardianPortalBody, principal: AuthPrincipal): Promise<GuardianPortalResponse> {
    const before = await GuardianPortalService.current();
    const after = await prismaClient.guardianPortalSetting.update({
      where: { id: GUARDIAN_PORTAL_ID },
      data: { is_open: body.is_open, access_mode: body.access_mode, report_days: body.report_days, session_hours: body.session_hours, updated_by_id: principal.user.id },
    });
    await prismaClient.guardianPortalChange.create({ data: { actor_id: principal.user.id, before: snapshot(before), after: snapshot(after) } });
    return toResponse(after, principal.user.email);
  }

  // ---- The periods

  static async periods(today: string = todayIn(SCHOOL_TIME_ZONE)): Promise<GuardianPeriodResponse[]> {
    const rows = await prismaClient.guardianAccessPeriod.findMany({ orderBy: [{ opens_on: "desc" }, { id: "asc" }] });
    return rows.map((row) => toPeriodResponse(row, today));
  }

  static async addPeriod(body: GuardianPeriodBody, principal: AuthPrincipal): Promise<GuardianPeriodResponse> {
    await GuardianPortalService.assertNoOverlap(body, null);
    const row = await prismaClient.guardianAccessPeriod.create({ data: { ...dataOf(body), created_by_id: principal.user.id } });
    await GuardianPortalService.record(principal, {}, { added: periodSnapshot(row) });
    return toPeriodResponse(row, todayIn(SCHOOL_TIME_ZONE));
  }

  static async changePeriod(id: string, body: GuardianPeriodBody, principal: AuthPrincipal): Promise<GuardianPeriodResponse> {
    const before = await GuardianPortalService.periodRow(id);
    await GuardianPortalService.assertNoOverlap(body, id);
    // A period moved or lengthened is told about again when it opens, so the marks of its mails are cleared when its days change.
    const moved = day(before.opens_on) !== body.opens_on || day(before.closes_on) !== body.closes_on;
    const row = await prismaClient.guardianAccessPeriod.update({ where: { id }, data: { ...dataOf(body), ...(moved ? { opened_notice_sent_at: null, closing_notice_sent_at: null } : {}) } });
    await GuardianPortalService.record(principal, { changed: periodSnapshot(before) }, { changed: periodSnapshot(row) });
    return toPeriodResponse(row, todayIn(SCHOOL_TIME_ZONE));
  }

  static async removePeriod(id: string, principal: AuthPrincipal): Promise<{ id: string }> {
    const before = await GuardianPortalService.periodRow(id);
    await prismaClient.guardianAccessPeriod.delete({ where: { id } });
    await GuardianPortalService.record(principal, { removed: periodSnapshot(before) }, {});
    return { id };
  }

  private static async periodRow(id: string) {
    const row = await prismaClient.guardianAccessPeriod.findUnique({ where: { id } });
    if (!row) throw new ResponseError(404, GuardianPortalMessage.NOT_FOUND);
    return row;
  }

  private static async assertNoOverlap(body: GuardianPeriodBody, ignoreId: string | null) {
    const others = await prismaClient.guardianAccessPeriod.findMany({ where: ignoreId ? { id: { not: ignoreId } } : {}, select: { opens_on: true, closes_on: true } });
    const mine = { opens_on: body.opens_on, closes_on: body.closes_on };
    if (others.some((other) => periodsOverlap(mine, { opens_on: day(other.opens_on), closes_on: day(other.closes_on) }))) throw new ResponseError(409, GuardianPortalMessage.OVERLAP);
  }

  private static async record(principal: AuthPrincipal, before: Prisma.InputJsonObject, after: Prisma.InputJsonObject) {
    await prismaClient.guardianPortalChange.create({ data: { actor_id: principal.user.id, before, after } });
  }

  // ---- Whether the portal can be used now

  // Whether families can use the portal now, and when not, when it opens next.
  static async status(now: Date = new Date()): Promise<GuardianPortalStatus> {
    const closed = await GuardianPortalService.closedMessageAt(now);
    return closed === null ? { open: true, message: null } : { open: false, message: closed };
  }

  static async assertOpen(now: Date = new Date()): Promise<GuardianPortalSetting> {
    const row = await GuardianPortalService.current();
    const closed = await GuardianPortalService.closedMessageAt(now, row);
    if (closed !== null) throw new ResponseError(403, closed);
    return row;
  }

  // null while the portal is open, otherwise what to tell a family.
  private static async closedMessageAt(now: Date, setting?: GuardianPortalSetting): Promise<string | null> {
    const row = setting ?? (await GuardianPortalService.current());
    if (!row.is_open) return `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.`;
    // Open whenever it is switched on, unless the school chose periods.
    if (row.access_mode === GuardianAccessMode.ALWAYS) return null;
    const today = todayIn(SCHOOL_TIME_ZONE, now);
    const periods = (await prismaClient.guardianAccessPeriod.findMany({ select: { opens_on: true, closes_on: true } })).map((period) => ({ opens_on: day(period.opens_on), closes_on: day(period.closes_on) }));
    if (openPeriodOn(periods, today)) return null;
    const next = nextPeriodAfter(periods, today);
    return next ? `${GuardianAuthMessage.PORTAL_CLOSED}. It opens ${describePeriod(next)}.` : `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.`;
  }
}
