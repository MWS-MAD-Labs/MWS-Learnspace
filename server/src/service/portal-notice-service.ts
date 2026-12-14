import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GUARDIAN_PERIOD_CLOSING_SUBJECT, GUARDIAN_PERIOD_OPEN_SUBJECT, STAFF_DEADLINE_SUBJECT } from "../constants/guardian-auth";
import { GuardianAccessMode, IepPublicationStatus, IepReadiness, type GuardianAccessPeriod } from "../generated/prisma/client";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { sendMail, type Mail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { addDays, daysBetween, formatIsoDate, todayIn } from "../utils/date";
import { describePeriod, periodState, PeriodState, shortDate } from "../utils/guardian-portal";
import { GuardianAuthService } from "./guardian-auth-service";
import { IepCoverageService } from "./iep-coverage-service";
import { periodClosingMail, periodOpenMail } from "./guardian-mail";
import { GuardianPortalService } from "./guardian-portal-service";
import { deadlineMail, type OwedStudent } from "./staff-mail";

const MS_PER_DAY = 86_400_000;
const CLOSING_NOTICE_DAYS = 2;
const DEADLINE_SOON_DAYS = 3;

type Family = { email: string; children: { studentId: string; name: string; first: string; unread: boolean }[] };

async function deliver(mails: Mail[], what: string) {
  const results = await Promise.allSettled(mails.map((mail) => sendMail(mail)));
  for (const result of results) if (result.status === "rejected") logger.error(`${what} was not sent`, { error: result.reason });
  return results.filter((result) => result.status === "fulfilled").length;
}

// What the portal tells people on its own: the families when it opens and before it closes, and the teachers before the
// notes for the reports are due. Each mail has a mark on its period, so running again changes nothing.
export class PortalNoticeService {
  static async run(now: Date = new Date()): Promise<{ opened: number; closing: number; deadline: number }> {
    const today = todayIn(SCHOOL_TIME_ZONE, now);
    const sent = { opened: 0, closing: 0, deadline: 0 };
    const setting = await GuardianPortalService.current();
    const periods = await prismaClient.guardianAccessPeriod.findMany({ orderBy: { opens_on: "asc" } });
    for (const period of periods) {
      const opens = formatIsoDate(period.opens_on);
      const closes = formatIsoDate(period.closes_on);
      const deadline = formatIsoDate(period.fill_deadline);
      // A portal that is switched off says nothing; it tells the families when it is switched on again. One that is always open has no
      // opening to tell: each report is told when it is shared.
      if (setting.is_open && setting.access_mode === GuardianAccessMode.PERIODS && periodState({ opens_on: opens, closes_on: closes }, today) === PeriodState.OPEN) {
        if (!period.opened_notice_sent_at) {
          sent.opened += await PortalNoticeService.tellFamilies(period, false, now);
          await prismaClient.guardianAccessPeriod.update({ where: { id: period.id }, data: { opened_notice_sent_at: now } });
        }
        if (!period.closing_notice_sent_at && today > opens && today >= addDays(closes, -CLOSING_NOTICE_DAYS)) {
          sent.closing += await PortalNoticeService.tellFamilies(period, true, now);
          await prismaClient.guardianAccessPeriod.update({ where: { id: period.id }, data: { closing_notice_sent_at: now } });
        }
      }
      if (period.covers_from && period.covers_to) {
        if (!period.deadline_soon_sent_at && today >= addDays(deadline, -DEADLINE_SOON_DAYS) && today < deadline) {
          sent.deadline += await PortalNoticeService.remindTeachers(period);
          await prismaClient.guardianAccessPeriod.update({ where: { id: period.id }, data: { deadline_soon_sent_at: now } });
        }
        if (!period.deadline_day_sent_at && today === deadline) {
          sent.deadline += await PortalNoticeService.remindTeachers(period);
          await prismaClient.guardianAccessPeriod.update({ where: { id: period.id }, data: { deadline_day_sent_at: now } });
        }
      }
    }
    return sent;
  }

  // Families with a published report they can still read. unread: nobody of the family has opened it.
  private static async families(now: Date): Promise<Family[]> {
    const { report_days: days } = await GuardianPortalService.current();
    const since = days === null ? null : new Date(now.getTime() - days * MS_PER_DAY);
    const publications = await prismaClient.iepReportPublication.findMany({
      where: { status: IepPublicationStatus.PUBLISHED, ...(since ? { published_at: { gte: since } } : {}), report: { student: { is_active: true } } },
      select: { report: { select: { student_id: true, student: { select: { full_name: true, nick_name: true } } } }, acknowledgments: { select: { guardian_id: true } } },
    });
    const studentIds = [...new Set(publications.map((publication) => publication.report.student_id))];
    const guardians = await prismaClient.guardian.findMany({ where: { is_active: true, student_id: { in: studentIds } }, select: { id: true, email: true, student_id: true }, orderBy: { id: "asc" } });
    const families = new Map<string, Map<string, { name: string; first: string; unread: boolean }>>();
    for (const guardian of guardians) {
      const own = publications.filter((publication) => publication.report.student_id === guardian.student_id);
      const family = families.get(guardian.email) ?? new Map<string, { name: string; first: string; unread: boolean }>();
      const seen = family.get(guardian.student_id);
      const guardianIds = new Set(guardians.filter((other) => other.email === guardian.email && other.student_id === guardian.student_id).map((other) => other.id));
      const unread = own.some((publication) => !publication.acknowledgments.some((ack) => guardianIds.has(ack.guardian_id)));
      const student = own[0]!.report.student;
      family.set(guardian.student_id, { name: student.full_name, first: student.nick_name || student.full_name.split(" ")[0]!, unread: (seen?.unread ?? false) || unread });
      families.set(guardian.email, family);
    }
    return [...families].map(([email, family]) => ({ email, children: [...family].map(([studentId, child]) => ({ studentId, ...child })) }));
  }

  private static async tellFamilies(period: GuardianAccessPeriod, reminder: boolean, now: Date): Promise<number> {
    const range = { opens_on: formatIsoDate(period.opens_on), closes_on: formatIsoDate(period.closes_on) };
    // The link of each mail lasts through the last day of the period; the portal refuses it after that anyway.
    const daysLeft = daysBetween(todayIn(SCHOOL_TIME_ZONE, now), range.closes_on);
    const families = (await PortalNoticeService.families(now))
      .map((family) => ({ email: family.email, children: family.children.filter((child) => !reminder || child.unread).map((child) => ({ full: child.name, first: child.first })) }))
      .filter((family) => family.children.length > 0);
    const mails: Mail[] = [];
    for (const family of families) {
      const link = await GuardianAuthService.issueLink(family.email, (daysLeft + 1) * (MS_PER_DAY / 1000));
      mails.push(
        reminder
          ? periodClosingMail({ to: family.email, subject: GUARDIAN_PERIOD_CLOSING_SUBJECT, children: family.children, closesOn: range.closes_on, daysLeft, link })
          : periodOpenMail({ to: family.email, subject: GUARDIAN_PERIOD_OPEN_SUBJECT, children: family.children, when: describePeriod(range), closesOn: range.closes_on, link }),
      );
    }
    return deliver(mails, reminder ? "Portal closing reminder" : "Portal opening notice");
  }

  // The teachers of the students whose notes are still empty for the days the reports cover, one mail for each teacher.
  private static async remindTeachers(period: GuardianAccessPeriod): Promise<number> {
    const covers = { start: formatIsoDate(period.covers_from!), end: formatIsoDate(period.covers_to!) };
    const students = await prismaClient.student.findMany({
      where: { is_active: true, iep_plans: { some: { readiness: IepReadiness.READY, period_start: { lte: period.covers_to! }, period_end: { gte: period.covers_from! } } } },
      select: { id: true, full_name: true, supports: { select: { member_email: true } } },
      orderBy: { full_name: "asc" },
    });
    const byTeacher = new Map<string, OwedStudent[]>();
    for (const student of students) {
      const owed = (await IepCoverageService.owedWeekStarts(student.id, covers.start, covers.end)).map((week) => `week of ${shortDate(week)}`);
      if (owed.length === 0) continue;
      for (const email of new Set(student.supports.map((support) => support.member_email))) byTeacher.set(email, [...(byTeacher.get(email) ?? []), { name: student.full_name, weeks: owed }]);
    }
    const deadline = shortDate(formatIsoDate(period.fill_deadline));
    return deliver(
      [...byTeacher].map(([to, owed]) => deadlineMail({ to, subject: STAFF_DEADLINE_SUBJECT, deadline, students: owed, appUrl: env.APP_BASE_URL })),
      "Notes deadline reminder",
    );
  }
}
