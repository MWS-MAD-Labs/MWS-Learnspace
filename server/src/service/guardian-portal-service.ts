import { GUARDIAN_PORTAL_ID, GuardianAuthMessage } from "../constants/guardian-auth";
import { ResponseError } from "../error/response-error";
import { PortalDay, type GuardianPortalSetting, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { describeSchedule, formatMinute, portalIsOpen } from "../utils/guardian-portal";
import type { GuardianPortalBody } from "../validation/guardian-portal-validation";
import { toMinutes } from "../validation/school-hour-validation";

export type GuardianPortalResponse = {
  is_open: boolean;
  open_time: string;
  close_time: string;
  days: PortalDay[];
  report_days: number | null;
  session_hours: number;
  updated_at: string;
  updated_by: string | null;
};

export type GuardianPortalStatus = { open: boolean; message: string | null };

const WEEK_ORDER = Object.values(PortalDay);

const toResponse = (row: GuardianPortalSetting, updatedBy: string | null): GuardianPortalResponse => ({
  is_open: row.is_open,
  open_time: formatMinute(row.open_minute),
  close_time: formatMinute(row.close_minute),
  days: WEEK_ORDER.filter((day) => row.days.includes(day)),
  report_days: row.report_days,
  session_hours: row.session_hours,
  updated_at: row.updated_at.toISOString(),
  updated_by: updatedBy,
});

const snapshot = (row: GuardianPortalSetting): Prisma.InputJsonValue => ({
  is_open: row.is_open,
  open_minute: row.open_minute,
  close_minute: row.close_minute,
  days: row.days,
  report_days: row.report_days,
  session_hours: row.session_hours,
});

// When families can open the portal, and how long they can read. One setting for the school.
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
      data: {
        is_open: body.is_open,
        open_minute: toMinutes(body.open_time),
        close_minute: toMinutes(body.close_time),
        days: body.days,
        report_days: body.report_days,
        session_hours: body.session_hours,
        updated_by_id: principal.user.id,
      },
    });
    await prismaClient.guardianPortalChange.create({ data: { actor_id: principal.user.id, before: snapshot(before), after: snapshot(after) } });
    return toResponse(after, principal.user.email);
  }

  // Whether families can use the portal now, and when not, what the hours are.
  static async status(now: Date = new Date()): Promise<GuardianPortalStatus> {
    const row = await GuardianPortalService.current();
    if (portalIsOpen(row, now)) return { open: true, message: null };
    return { open: false, message: GuardianPortalService.closedMessage(row) };
  }

  static async assertOpen(now: Date = new Date()): Promise<GuardianPortalSetting> {
    const row = await GuardianPortalService.current();
    if (!portalIsOpen(row, now)) throw new ResponseError(403, GuardianPortalService.closedMessage(row));
    return row;
  }

  private static closedMessage(row: GuardianPortalSetting) {
    return row.is_open ? `${GuardianAuthMessage.PORTAL_CLOSED}. It opens ${describeSchedule(row)}.` : `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.`;
  }
}
