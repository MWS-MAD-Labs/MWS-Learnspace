import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { GUARDIAN_NOTICE_SUBJECT, GUARDIAN_SIGN_IN_PATH } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { IepNoticeState } from "../generated/prisma/client";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { sendMail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { noticeMail } from "./guardian-mail";
import { GuardianPortalService } from "./guardian-portal-service";

export class GuardianNoticeService {
  // The student and the addresses of their active guardians, once each: who a notice goes to. Shared by every report that is shared with guardians.
  static async targets(studentId: string): Promise<{ studentName: string; emails: string[] } | null> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { full_name: true } });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true }, select: { email: true } });
    const emails = [...new Set(guardians.map((guardian) => guardian.email))];
    return student && emails.length > 0 ? { studentName: student.full_name, emails } : null;
  }

  // The notice mailed to each address; what became of each, in the order of the addresses.
  static async mail(studentName: string, emails: string[]): Promise<{ email: string; state: IepNoticeState; error: string | null }[]> {
    const signInUrl = `${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`;
    const results = await Promise.allSettled(emails.map((to) => sendMail(noticeMail({ to, subject: GUARDIAN_NOTICE_SUBJECT, studentName, signInUrl }))));
    return results.map((result, index) => {
      if (result.status === "rejected") logger.error("Guardian report notice was not sent", { error: result.reason });
      return { email: emails[index]!, state: result.status === "fulfilled" ? IepNoticeState.SENT : IepNoticeState.FAILED, error: result.status === "rejected" ? String(result.reason).slice(0, LIMITS.IEP_REASON_MAX) : null };
    });
  }

  // Tells each guardian of the student, once per address, that a report is waiting, and keeps what became of each mail with the publication
  // so the staff can see it. It says nothing of what the report holds: they sign in with the same address to read it.
  // While the portal is closed no mail goes and each address is marked skipped: the mail for the day it opens covers the report.
  static async reportPublished(studentId: string, publicationId: string) {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { full_name: true } });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true }, select: { email: true } });
    const emails = [...new Set(guardians.map((guardian) => guardian.email))];
    if (!student || emails.length === 0) return;

    if (!(await GuardianPortalService.status()).open) {
      await prismaClient.iepReportNotice.createMany({ data: emails.map((email) => ({ publication_id: publicationId, email, state: IepNoticeState.SKIPPED })), skipDuplicates: true });
      return;
    }
    const signInUrl = `${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`;
    const results = await Promise.allSettled(emails.map((to) => sendMail(noticeMail({ to, subject: GUARDIAN_NOTICE_SUBJECT, studentName: student.full_name, signInUrl }))));
    const rows = results.map((result, index) => {
      if (result.status === "rejected") logger.error("Guardian report notice was not sent", { error: result.reason });
      return { publication_id: publicationId, email: emails[index]!, state: result.status === "fulfilled" ? IepNoticeState.SENT : IepNoticeState.FAILED, error: result.status === "rejected" ? String(result.reason).slice(0, LIMITS.IEP_REASON_MAX) : null };
    });
    await prismaClient.iepReportNotice.createMany({ data: rows, skipDuplicates: true });
  }

  // The mail again to the addresses that did not get it: the ones that failed, or were left while the portal was closed. An address that got
  // it is not mailed twice. The result of each replaces what was kept, so the staff see where it stands now.
  static async resend(studentId: string, publicationId: string): Promise<void> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { full_name: true } });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true }, select: { email: true } });
    const notices = await prismaClient.iepReportNotice.findMany({ where: { publication_id: publicationId }, select: { email: true, state: true } });
    const done = new Set(notices.filter((notice) => notice.state === IepNoticeState.SENT).map((notice) => notice.email));
    const emails = [...new Set(guardians.map((guardian) => guardian.email))].filter((email) => !done.has(email));
    if (!student || emails.length === 0) throw new ResponseError(409, IepErrorMessage.NOTICE_NOTHING_TO_RESEND);
    if (!(await GuardianPortalService.status()).open) throw new ResponseError(409, IepErrorMessage.NOTICE_PORTAL_CLOSED);

    const signInUrl = `${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`;
    const results = await Promise.allSettled(emails.map((to) => sendMail(noticeMail({ to, subject: GUARDIAN_NOTICE_SUBJECT, studentName: student.full_name, signInUrl }))));
    for (const [index, result] of results.entries()) {
      if (result.status === "rejected") logger.error("Guardian report notice was not sent again", { error: result.reason });
      const state = result.status === "fulfilled" ? IepNoticeState.SENT : IepNoticeState.FAILED;
      const error = result.status === "rejected" ? String(result.reason).slice(0, LIMITS.IEP_REASON_MAX) : null;
      const email = emails[index]!;
      await prismaClient.iepReportNotice.upsert({
        where: { publication_id_email: { publication_id: publicationId, email } },
        create: { publication_id: publicationId, email, state, error },
        update: { state, error, created_at: new Date() },
      });
    }
  }
}
