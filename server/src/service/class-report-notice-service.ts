import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { IepNoticeState } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate } from "../utils/date";
import { midSemesterNotice, monthlyNotice, type MailChild, type ReportNotice } from "./guardian-mail";
import { GuardianNoticeService } from "./guardian-notice-service";
import { GuardianPortalService } from "./guardian-portal-service";

// The mail that tells the guardians of a student that the monthly report of the class is waiting, and what became of each, kept with the
// publication. It says nothing of what the report holds. While the portal is closed no mail goes and each address is marked skipped.
export class ClassReportNoticeService {
  static async published(studentId: string, publicationId: string): Promise<void> {
    const target = await GuardianNoticeService.targets(studentId);
    if (!target) return;
    if (!(await GuardianPortalService.status()).open) {
      await prismaClient.classReportNotice.createMany({ data: target.emails.map((email) => ({ publication_id: publicationId, email, state: IepNoticeState.SKIPPED })), skipDuplicates: true });
      return;
    }
    const rows = await GuardianNoticeService.mail(await ClassReportNoticeService.notice(publicationId, target.child), target.emails);
    await prismaClient.classReportNotice.createMany({ data: rows.map((row) => ({ publication_id: publicationId, ...row })), skipDuplicates: true });
  }

  // What the mail says of the report: its kind, the class and, for a monthly one, the month.
  private static async notice(publicationId: string, child: MailChild): Promise<ReportNotice> {
    const { report } = await prismaClient.classReportPublication.findUniqueOrThrow({ where: { id: publicationId }, select: { report: { select: { kind: true, month: true, class: { select: { name: true } } } } } });
    return report.kind === "MONTHLY" ? monthlyNotice(child, report.class.name, formatIsoDate(report.month).slice(0, 7)) : midSemesterNotice(child, report.class.name);
  }

  // The addresses of the student that did not get the notice: failed, or left while the portal was closed.
  static async waiting(studentId: string, publicationId: string): Promise<string[]> {
    const target = await GuardianNoticeService.targets(studentId);
    if (!target) return [];
    const notices = await prismaClient.classReportNotice.findMany({ where: { publication_id: publicationId }, select: { email: true, state: true } });
    const done = new Set(notices.filter((notice) => notice.state === IepNoticeState.SENT).map((notice) => notice.email));
    return target.emails.filter((email) => !done.has(email));
  }

  // The mail again to those, once the portal is open. The result of each replaces what was kept.
  static async resend(studentId: string, publicationId: string): Promise<void> {
    const target = await GuardianNoticeService.targets(studentId);
    const emails = await ClassReportNoticeService.waiting(studentId, publicationId);
    if (!target || emails.length === 0) throw new ResponseError(409, ClassReportErrorMessage.NOTHING_TO_RESEND);
    if (!(await GuardianPortalService.status()).open) throw new ResponseError(409, ClassReportErrorMessage.PORTAL_CLOSED);
    for (const row of await GuardianNoticeService.mail(await ClassReportNoticeService.notice(publicationId, target.child), emails)) {
      await prismaClient.classReportNotice.upsert({
        where: { publication_id_email: { publication_id: publicationId, email: row.email } },
        create: { publication_id: publicationId, ...row },
        update: { state: row.state, error: row.error, created_at: new Date() },
      });
    }
  }
}
