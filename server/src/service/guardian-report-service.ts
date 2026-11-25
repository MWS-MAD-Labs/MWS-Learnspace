import { GuardianAuthMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepPublicationStatus, type IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { GuardianPortalService } from "./guardian-portal-service";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import { mediaStorage } from "../lib/media-storage";
import { readGuardianCopy, type GuardianCopy, type IepReportSnapshot } from "../model/iep-report-model";
import { MEDIA_TYPE } from "../utils/file-type";

export type GuardianReportItem = {
  id: string;
  student: { id: string; full_name: string };
  report_type: IepReportType;
  period_start: string;
  period_end: string;
  published_at: string;
  acknowledged_at: string | null;
};

export type GuardianReportResponse = GuardianReportItem & { is_current: boolean; report: GuardianCopy };

const MS_PER_DAY = 86_400_000;
const iso = (value: Date) => value.toISOString();
const day = (value: Date) => value.toISOString().slice(0, 10);

// A guardian reads only the publications of their own children. Anything else looks like it does not exist.
export class GuardianReportService {
  static async list(guardian: GuardianPrincipal, query: { student_id?: string }): Promise<{ items: GuardianReportItem[] }> {
    const studentIds = guardian.children.map((child) => child.student_id);
    if (query.student_id && !studentIds.includes(query.student_id)) return { items: [] };
    const readableSince = await GuardianReportService.readableSince();
    const rows = await prismaClient.iepReportPublication.findMany({
      where: { status: IepPublicationStatus.PUBLISHED, ...(readableSince ? { published_at: { gte: readableSince } } : {}), report: { student_id: query.student_id ?? { in: studentIds } } },
      orderBy: [{ published_at: "desc" }, { id: "asc" }],
      take: LIMITS.GUARDIAN_REPORTS_MAX,
      select: {
        id: true,
        published_at: true,
        report: { select: { report_type: true, period_start: true, period_end: true, student: { select: { id: true, full_name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        student: row.report.student,
        report_type: row.report.report_type,
        period_start: day(row.report.period_start),
        period_end: day(row.report.period_end),
        published_at: iso(row.published_at),
        acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      })),
    };
  }

  static async get(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianReportResponse> {
    const row = await GuardianReportService.own(guardian, publicationId);
    return {
      id: row.id,
      student: row.report.student,
      report_type: row.report.report_type,
      period_start: day(row.report.period_start),
      period_end: day(row.report.period_end),
      published_at: iso(row.published_at),
      acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      is_current: row.status === IepPublicationStatus.PUBLISHED,
      report: GuardianReportService.copyOf(row),
    };
  }

  // The copy the guardian reads, to keep as a file. It does not count as read.
  static async copy(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianCopy> {
    return GuardianReportService.copyOf(await GuardianReportService.own(guardian, publicationId));
  }

  // A photo of the report, only one that is in the copy this guardian reads: any other one looks like it does not exist. It is shown in the
  // sheet, so it goes out inline, and is kept by no cache.
  static async photo(guardian: GuardianPrincipal, publicationId: string, attachmentId: string): Promise<{ bytes: Uint8Array; contentType: string }> {
    const copy = await GuardianReportService.copy(guardian, publicationId);
    const listed = (copy.snapshot.week_notes ?? []).some((week) => (week.photos ?? []).some((photo) => photo.attachment_id === attachmentId));
    const row = listed ? await prismaClient.iepAttachment.findUnique({ where: { id: attachmentId }, select: { content_type: true, storage_key: true } }) : null;
    const bytes = row ? await mediaStorage.get(row.storage_key) : null;
    if (!row || !bytes) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return { bytes, contentType: MEDIA_TYPE[row.content_type] };
  }

  private static copyOf(row: { snapshot: unknown; published_at: Date; report_version: { snapshot: unknown } }): GuardianCopy {
    return readGuardianCopy(row.snapshot, row.report_version.snapshot as IepReportSnapshot, row.published_at);
  }

  // Saying "I have read this". Saying it again changes nothing.
  static async acknowledge(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianReportResponse> {
    const row = await GuardianReportService.own(guardian, publicationId);
    if (row.status !== IepPublicationStatus.PUBLISHED) throw new ResponseError(409, GuardianAuthMessage.REPORT_REPLACED);
    const child = guardian.children.find((item) => item.student_id === row.report.student.id)!;
    await prismaClient.iepReportAcknowledgment.upsert({
      where: { publication_id_guardian_id: { publication_id: row.id, guardian_id: child.guardian_id } },
      create: { publication_id: row.id, guardian_id: child.guardian_id },
      update: {},
    });
    return GuardianReportService.get(guardian, publicationId);
  }

  private static async own(guardian: GuardianPrincipal, publicationId: string) {
    const studentIds = guardian.children.map((child) => child.student_id);
    const row = await prismaClient.iepReportPublication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        status: true,
        snapshot: true,
        published_at: true,
        report_version: { select: { snapshot: true } },
        report: { select: { report_type: true, period_start: true, period_end: true, student: { select: { id: true, full_name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    const readableSince = await GuardianReportService.readableSince();
    if (!row || !studentIds.includes(row.report.student.id) || (readableSince && row.published_at < readableSince)) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return row;
  }

  // A report can be read for a set number of days after it was shared; older ones look like they do not exist here.
  private static async readableSince(now: Date = new Date()): Promise<Date | null> {
    const { report_days: days } = await GuardianPortalService.current();
    return days === null ? null : new Date(now.getTime() - days * MS_PER_DAY);
  }
}
