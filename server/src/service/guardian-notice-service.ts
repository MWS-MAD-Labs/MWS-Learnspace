import { GUARDIAN_NOTICE_SUBJECT, GUARDIAN_SIGN_IN_PATH } from "../constants/guardian-auth";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { sendMail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";

export class GuardianNoticeService {
  // Tells each guardian of the student, once per address, that a report is waiting. It says nothing of what the report
  // holds: they sign in with the same address to read it.
  static async reportPublished(studentId: string) {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { full_name: true } });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true }, select: { email: true } });
    const emails = [...new Set(guardians.map((guardian) => guardian.email))];
    if (!student || emails.length === 0) return;

    const text = `A new progress report about ${student.full_name} is ready. Sign in with this email address to read it: ${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`;
    const results = await Promise.allSettled(emails.map((to) => sendMail({ to, subject: GUARDIAN_NOTICE_SUBJECT, text })));
    for (const result of results) {
      if (result.status === "rejected") logger.error("Guardian report notice was not sent", { error: result.reason });
    }
  }
}
