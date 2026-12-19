import { ClassReportKind, ClassNarrativeStatus } from "../generated/prisma/client";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";

const WRITABLE_NARRATIVE_STATUSES: ClassNarrativeStatus[] = [ClassNarrativeStatus.DRAFT, ClassNarrativeStatus.REVISION_REQUESTED];

// Photos are part of the narrative snapshot. They may change only before the writer confirms Photos, or after a revision request.
export async function assertNarrativePhotosEditable(reportId: string): Promise<void> {
  const report = await prismaClient.classReport.findUnique({ where: { id: reportId }, select: { class_id: true, kind: true, month: true } });
  if (!report) return;
  const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: report.class_id, kind: report.kind as ClassReportKind, month: report.month } }, select: { status: true, photos_done_at: true } });
  // A report may receive its first photo before its narrative has been opened.
  if (!narrative) return;
  if (!WRITABLE_NARRATIVE_STATUSES.includes(narrative.status)) throw new ResponseError(409, ClassReportErrorMessage.PHOTOS_REVIEW_LOCKED);
  if (narrative.photos_done_at !== null) throw new ResponseError(409, ClassReportErrorMessage.PHOTOS_DONE_LOCKED);
}
