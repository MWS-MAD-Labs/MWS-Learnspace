import type { PeriodKind } from "../constants/class-report";
import { GuardianAuthMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepPublicationStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import type { MidSemesterSheetResponse } from "../model/mid-semester-report-model";
import { mediaStorage } from "../lib/media-storage";
import { GuardianReportService } from "./guardian-report-service";

export type ReportKind = "MONTHLY" | PeriodKind;

export type GuardianClassReportItem = {
  id: string;
  student: { id: string; full_name: string };
  month: string;
  // The name of the semester, for a Mid Semester report.
  semester_name: string | null;
  class_name: string;
  published_at: string;
  acknowledged_at: string | null;
};

export type GuardianClassReportResponse = GuardianClassReportItem & { is_current: boolean; report: ClassReportSheetResponse };
export type GuardianMidReportResponse = GuardianClassReportItem & { is_current: boolean; report: MidSemesterSheetResponse };

const iso = (value: Date) => value.toISOString();
const monthOf = (value: Date) => value.toISOString().slice(0, 7);

// A guardian reads only the reports (monthly, or Mid Semester) of the classes of their own children, in the copy kept when it was shared. Anything else looks like it
// does not exist, as with the reports of the IEP.
export class GuardianClassReportService {
  static async list(guardian: GuardianPrincipal, query: { student_id?: string }, kind: ReportKind = "MONTHLY"): Promise<{ items: GuardianClassReportItem[] }> {
    const studentIds = guardian.children.map((child) => child.student_id);
    if (query.student_id && !studentIds.includes(query.student_id)) return { items: [] };
    const readableSince = await GuardianReportService.readableSince();
    const rows = await prismaClient.classReportPublication.findMany({
      where: { status: IepPublicationStatus.PUBLISHED, report: { kind }, ...(readableSince ? { published_at: { gte: readableSince } } : {}), student_id: query.student_id ?? { in: studentIds } },
      orderBy: [{ published_at: "desc" }, { id: "asc" }],
      take: LIMITS.GUARDIAN_REPORTS_MAX,
      select: {
        id: true,
        published_at: true,
        student: { select: { id: true, full_name: true } },
        report: { select: { month: true, class: { select: { name: true } }, semester: { select: { name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        student: row.student,
        month: monthOf(row.report.month),
        semester_name: row.report.semester?.name ?? null,
        class_name: row.report.class.name,
        published_at: iso(row.published_at),
        acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      })),
    };
  }

  static async get(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianClassReportResponse> {
    return (await GuardianClassReportService.read(guardian, publicationId, "MONTHLY")) as GuardianClassReportResponse;
  }

  static async getMid(guardian: GuardianPrincipal, publicationId: string, kind: PeriodKind = "MID_SEMESTER"): Promise<GuardianMidReportResponse> {
    return (await GuardianClassReportService.read(guardian, publicationId, kind)) as GuardianMidReportResponse;
  }

  private static async read(guardian: GuardianPrincipal, publicationId: string, kind: ReportKind) {
    const row = await GuardianClassReportService.own(guardian, publicationId, kind);
    return {
      id: row.id,
      student: row.student,
      month: monthOf(row.report.month),
      semester_name: row.report.semester?.name ?? null,
      class_name: row.report.class.name,
      published_at: iso(row.published_at),
      acknowledged_at: row.acknowledgments[0] ? iso(row.acknowledgments[0].acknowledged_at) : null,
      is_current: row.status === IepPublicationStatus.PUBLISHED,
      report: row.snapshot as unknown,
    };
  }

  // The copy to keep as a file. It does not count as read.
  static async copy(guardian: GuardianPrincipal, publicationId: string): Promise<ClassReportSheetResponse> {
    return (await GuardianClassReportService.own(guardian, publicationId, "MONTHLY")).snapshot as unknown as ClassReportSheetResponse;
  }

  static async copyMid(guardian: GuardianPrincipal, publicationId: string, kind: PeriodKind = "MID_SEMESTER"): Promise<MidSemesterSheetResponse> {
    return (await GuardianClassReportService.own(guardian, publicationId, kind)).snapshot as unknown as MidSemesterSheetResponse;
  }

  // A photo of the report, only one that is in the copy this guardian reads: any other one looks like it does not exist. It is shown in the sheet, so it
  // goes out inline, and is kept by no cache.
  static async photo(guardian: GuardianPrincipal, publicationId: string, photoId: string): Promise<{ bytes: Uint8Array }> {
    const copy = await GuardianClassReportService.copy(guardian, publicationId);
    return GuardianClassReportService.bytesOf((copy.photos ?? []).some((photo) => photo.id === photoId), photoId);
  }

  // The same for a photo of a Mid Semester report: the formal and the signature one, or one of a gallery.
  static async photoMid(guardian: GuardianPrincipal, publicationId: string, photoId: string, kind: PeriodKind = "MID_SEMESTER"): Promise<{ bytes: Uint8Array }> {
    const copy = await GuardianClassReportService.copyMid(guardian, publicationId, kind);
    const ids = [copy.formal_photo?.id, copy.main_photo?.id, ...copy.pillars.flatMap((group) => group.activities.flatMap((activity) => activity.photos.map((photo) => photo.id))), ...(copy.events ?? []).flatMap((event) => event.photos.map((photo) => photo.id))];
    return GuardianClassReportService.bytesOf(ids.includes(photoId), photoId);
  }

  private static async bytesOf(listed: boolean, photoId: string): Promise<{ bytes: Uint8Array }> {
    const row = listed ? await prismaClient.classReportPhoto.findUnique({ where: { id: photoId }, select: { storage_key: true } }) : null;
    const bytes = row ? await mediaStorage.get(row.storage_key) : null;
    if (!bytes) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return { bytes };
  }

  // Saying "I have read this". Saying it again changes nothing; a report that was replaced cannot be said to be read.
  static async acknowledge(guardian: GuardianPrincipal, publicationId: string): Promise<GuardianClassReportResponse> {
    await GuardianClassReportService.mark(guardian, publicationId, "MONTHLY");
    return GuardianClassReportService.get(guardian, publicationId);
  }

  static async acknowledgeMid(guardian: GuardianPrincipal, publicationId: string, kind: PeriodKind = "MID_SEMESTER"): Promise<GuardianMidReportResponse> {
    await GuardianClassReportService.mark(guardian, publicationId, kind);
    return GuardianClassReportService.getMid(guardian, publicationId, kind);
  }

  private static async mark(guardian: GuardianPrincipal, publicationId: string, kind: ReportKind): Promise<void> {
    const row = await GuardianClassReportService.own(guardian, publicationId, kind);
    if (row.status !== IepPublicationStatus.PUBLISHED) throw new ResponseError(409, GuardianAuthMessage.REPORT_REPLACED);
    const child = guardian.children.find((item) => item.student_id === row.student.id)!;
    await prismaClient.classReportAcknowledgment.upsert({
      where: { publication_id_guardian_id: { publication_id: row.id, guardian_id: child.guardian_id } },
      create: { publication_id: row.id, guardian_id: child.guardian_id },
      update: {},
    });
  }

  private static async own(guardian: GuardianPrincipal, publicationId: string, kind: ReportKind) {
    const studentIds = guardian.children.map((child) => child.student_id);
    const row = await prismaClient.classReportPublication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        status: true,
        snapshot: true,
        published_at: true,
        student: { select: { id: true, full_name: true } },
        report: { select: { kind: true, month: true, class: { select: { name: true } }, semester: { select: { name: true } } } },
        acknowledgments: { where: { guardian_id: { in: guardian.children.map((child) => child.guardian_id) } }, select: { acknowledged_at: true }, take: 1 },
      },
    });
    const readableSince = await GuardianReportService.readableSince();
    if (!row || row.report.kind !== kind || !studentIds.includes(row.student.id) || (readableSince && row.published_at < readableSince)) throw new ResponseError(404, GuardianAuthMessage.REPORT_NOT_FOUND);
    return row;
  }
}
