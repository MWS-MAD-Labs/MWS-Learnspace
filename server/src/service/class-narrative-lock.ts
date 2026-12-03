import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { ClassReportKind, ClassNarrativeStatus, ReportPillar } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import type { serializable } from "../utils/iep-transaction";

type Tx = Parameters<Parameters<typeof serializable>[0]>[0];

// The words of a report come from the narrative of the class, whether it is written yet or not: a form cannot carry other words than the ones kept, and a
// part of one student can only be changed on its own, with a reason, once the narrative is approved. The levels, the objectives, the photos and the
// Passion activities (written by the mentor, with no narrative) stay for the report.
export class ClassNarrativeLock {
  // The subject is written by the narrative unless it is a Passion activity.
  static async subjectLocked(tx: Tx, reportId: string, subjectId: string): Promise<boolean> {
    const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: reportId, subject_id: subjectId } }, select: { subject: { select: { pillar: true } } } });
    return section !== null && section.subject.pillar !== ReportPillar.PASSION;
  }

  // The parts of the homeroom teacher are written by the narrative when the report has a subject the homeroom teacher holds; without one nothing writes them.
  static async homeroomLocked(tx: Tx, reportId: string): Promise<boolean> {
    return (await tx.classReportSubject.count({ where: { report_id: reportId, subject: { homeroom_held: true } } })) > 0;
  }

  // The narrative of the month is approved: before that the levels of the students wait for the objectives it writes.
  static async approved(tx: Tx, reportId: string): Promise<boolean> {
    const report = await tx.classReport.findUnique({ where: { id: reportId }, select: { class_id: true, month: true } });
    if (!report) return false;
    const narrative = await tx.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: report.class_id, kind: ClassReportKind.MONTHLY, month: report.month } }, select: { status: true } });
    return narrative?.status === ClassNarrativeStatus.APPROVED;
  }

  static assertApproved(approved: boolean) {
    if (!approved) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_APPROVED);
  }

  // The objectives of a locked subject are the ones the narrative wrote: the same texts in the same order.
  static assertObjectives(kept: readonly { id: string; text: string }[], sent: readonly { id?: string | undefined; text: string }[]) {
    const same = kept.length === sent.length && kept.every((row, index) => row.text === sent[index]!.text && (sent[index]!.id === undefined || sent[index]!.id === row.id));
    if (!same) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
  }

  static assertSame(kept: Record<string, string>, sent: Record<string, string | undefined>, fields: readonly string[]) {
    if (fields.some((field) => (sent[field] ?? "") !== (kept[field] ?? ""))) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
  }
}
