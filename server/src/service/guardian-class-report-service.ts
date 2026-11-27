import { GuardianAuthMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepPublicationStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { mediaStorage } from "../lib/media-storage";
import { GuardianReportService } from "./guardian-report-service";

export type GuardianClassReportItem = {
  id: string;
  student: { id: string; full_name: string };
  month: string;
  class_name: string;
  published_at: string;
  acknowledged_at: string | null;
};

export type GuardianClassReportResponse = GuardianClassReportItem & { is_current: boolean; report: ClassReportSheetResponse };

const iso = (value: Date) => value.toISOString();
const monthOf = (value: Date) => value.toISOString().slice(0, 7);

// A guardian reads only the monthly reports of the classes of their own children, in the copy kept when it was shared. Anything else looks like it
// does not exist, as with the reports of the IEP.
export class GuardianClassReportService {
  static async list(guardian: GuardianPrincipal, query: { student_id?: string }): Promise<{ items: GuardianClassReportItem[] }> {
    const studentIds = guardian.children.map((child) => child.student_id);
    if (query.student_id && !studentIds.includes(query.student_id)) return { items: [] };
    const readableSince = await GuardianReportService.readableSince();
    const rows = await prismaClient.classReportPublication.findMany({
      where: { status: IepPublicationStatus.PUBLISHED, ...(readableSince ? { published_at: { gte: readableSince } } : {}), student_id: query.student_id ?? { in: studentIds } },
      orderBy: [{ published_at: "desc" }, { id: "asc" }],
      take: LIMITS.GUARDIAN_REPORTS_MAX,
      select: {
        id: true,
        published_at: true,
        student: { select: { id: true, full_name: true } },
        report: { select: { month: true, class: { select: { name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        student: row.student,
        month: monthOf(row.report.month),
        class_name: row.report.class.name,
        published_at: iso(row.published_at),
        acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      })),
    };
  }

  static async get(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianClassReportResponse> {
    const row = await GuardianClassReportService.own(guardian, publicationId);
    return {
      id: row.id,
      student: row.student,
      month: monthOf(row.report.month),
      class_name: row.report.class.name,
      published_at: iso(row.published_at),
      acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      is_current: row.status === IepPublicationStatus.PUBLISHED,
      report: row.snapshot as unknown as ClassReportSheetResponse,
    };
  }

  // The copy to keep as a file. It does not count as read.
  static async copy(guardian: GuardianPrincipal, publicationId: string): Promise<ClassReportSheetResponse> {
    return (await GuardianClassReportService.own(guardian, publicationId)).snapshot as unknown as ClassReportSheetResponse;
  }

  // A photo of the report, only one that is in the copy this guardian reads: any other one looks like it does not exist. It is shown in the sheet, so it
  // goes out inline, and is kept by no cache.
  static async photo(guardian: GuardianPrincipal, publicationId: string, photoId: string): Promise<{ bytes: Uint8Array }> {
    const copy = await GuardianClassReportService.copy(guardian, publicationId);
    const listed = (copy.photos ?? []).some((photo) => photo.id === photoId);
    const row = listed ? await prismaClient.classReportPhoto.findUnique({ where: { id: photoId }, select: { storage_key: true } }) : null;
    const bytes = row ? await mediaStorage.get(row.storage_key) : null;
    if (!bytes) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return { bytes };
  }

  // Saying "I have read this". Saying it again changes nothing; a report that was replaced cannot be said to be read.
  static async acknowledge(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianClassReportResponse> {
    const row = await GuardianClassReportService.own(guardian, publicationId);
    if (row.status !== IepPublicationStatus.PUBLISHED) throw new ResponseError(409, GuardianAuthMessage.REPORT_REPLACED);
    const child = guardian.children.find((item) => item.student_id === row.student.id)!;
    await prismaClient.classReportAcknowledgment.upsert({
      where: { publication_id_guardian_id: { publication_id: row.id, guardian_id: child.guardian_id } },
      create: { publication_id: row.id, guardian_id: child.guardian_id },
      update: {},
    });
    return GuardianClassReportService.get(guardian, publicationId);
  }

  private static async own(guardian: GuardianPrincipal, publicationId: string) {
    const studentIds = guardian.children.map((child) => child.student_id);
    const row = await prismaClient.classReportPublication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        status: true,
        snapshot: true,
        published_at: true,
        student: { select: { id: true, full_name: true } },
        report: { select: { month: true, class: { select: { name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    const readableSince = await GuardianReportService.readableSince();
    if (!row || !studentIds.includes(row.student.id) || (readableSince && row.published_at < readableSince)) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return row;
  }
}
