import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { GUARDIAN_NOTICE_SUBJECT } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { IepNoticeState } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { sendMail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { GuardianAuthService } from "./guardian-auth-service";
import { noticeMail, progressNotice, type MailChild, type ReportNotice } from "./guardian-mail";
import { GuardianPortalService } from "./guardian-portal-service";

export class GuardianNoticeService {
  // The student and the addresses of their active guardians, once each: who a notice goes to. Shared by every report that is shared with guardians.
  static async targets(studentId: string): Promise<{ child: MailChild; emails: string[] } | null> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { full_name: true, nick_name: true } });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true }, select: { email: true } });
    const emails = [...new Set(guardians.map((guardian) => guardian.email))];
    return student && emails.length > 0 ? { child: { full: student.full_name, first: student.nick_name || student.full_name.split(" ")[0]! }, emails } : null;
  }

  // The notice mailed to each address, each with a link that signs in that address alone; what became of each, in the order of the addresses.
  static async mail(notice: ReportNotice, emails: string[]): Promise<{ email: string; state: IepNoticeState; error: string | null }[]> {
    const results = await Promise.allSettled(emails.map(async (to) => sendMail(noticeMail({ to, subject: GUARDIAN_NOTICE_SUBJECT, notice, link: await GuardianAuthService.issueLink(to) }))));
    return results.map((result, index) => {
      if (result.status === "rejected") logger.error("Guardian report notice was not sent", { error: result.reason });
      return { email: emails[index]!, state: result.status === "fulfilled" ? IepNoticeState.SENT : IepNoticeState.FAILED, error: result.status === "rejected" ? String(result.reason).slice(0, LIMITS.IEP_REASON_MAX) : null };
    });
  }

  // Tells each guardian of the student, once per address, that a progress report is waiting, and keeps what became of each mail with the
  // publication so the staff can see it. It says nothing of what the report holds.
  // While the portal is closed no mail goes and each address is marked skipped: the mail for the day it opens covers the report.
  static async reportPublished(studentId: string, publicationId: string) {
    const target = await GuardianNoticeService.targets(studentId);
    if (!target) return;
    if (!(await GuardianPortalService.status()).open) {
      await prismaClient.iepReportNotice.createMany({ data: target.emails.map((email) => ({ publication_id: publicationId, email, state: IepNoticeState.SKIPPED })), skipDuplicates: true });
      return;
    }
    const rows = await GuardianNoticeService.mail(progressNotice(target.child), target.emails);
    await prismaClient.iepReportNotice.createMany({ data: rows.map((row) => ({ publication_id: publicationId, ...row })), skipDuplicates: true });
  }

  // The mail again to the addresses that did not get it: the ones that failed, or were left while the portal was closed. An address that got
  // it is not mailed twice. The result of each replaces what was kept, so the staff see where it stands now.
  static async resend(studentId: string, publicationId: string): Promise<void> {
    const target = await GuardianNoticeService.targets(studentId);
    const notices = await prismaClient.iepReportNotice.findMany({ where: { publication_id: publicationId }, select: { email: true, state: true } });
    const done = new Set(notices.filter((notice) => notice.state === IepNoticeState.SENT).map((notice) => notice.email));
    const emails = (target?.emails ?? []).filter((email) => !done.has(email));
    if (!target || emails.length === 0) throw new ResponseError(409, IepErrorMessage.NOTICE_NOTHING_TO_RESEND);
    if (!(await GuardianPortalService.status()).open) throw new ResponseError(409, IepErrorMessage.NOTICE_PORTAL_CLOSED);

    for (const row of await GuardianNoticeService.mail(progressNotice(target.child), emails)) {
      if (row.state === IepNoticeState.FAILED) logger.error("Guardian report notice was not sent again", { error: row.error });
      await prismaClient.iepReportNotice.upsert({
        where: { publication_id_email: { publication_id: publicationId, email: row.email } },
        create: { publication_id: publicationId, ...row },
        update: { state: row.state, error: row.error, created_at: new Date() },
      });
    }
  }
}
