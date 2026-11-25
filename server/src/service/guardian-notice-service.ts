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
}
