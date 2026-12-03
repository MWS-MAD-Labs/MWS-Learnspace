import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { ReportPillar } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import type { serializable } from "../utils/iep-transaction";

type Tx = Parameters<Parameters<typeof serializable>[0]>[0];

// The words, the objectives and the levels of a report come from the narrative of the class, whether it is written yet or not: a form cannot carry other
// values than the ones kept, and a part of one student can only be changed on its own, with a reason, once the narrative is approved. The photos and the
// Passion activities (written by the mentor, with no narrative) stay for the report.
export class ClassNarrativeLock {
  // The subject is written by the narrative unless it is a Passion activity.
  static async subjectLocked(tx: Tx, reportId: string, subjectId: string): Promise<boolean> {
    const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: reportId, subject_id: subjectId } }, select: { subject: { select: { pillar: true } } } });
    return section !== null && section.subject.pillar !== ReportPillar.PASSION;
  }

  // The levels of a locked subject are the ones the narrative wrote.
  static assertLevels(kept: Record<string, number>, sent: Record<string, number>) {
    if (JSON.stringify(Object.entries(kept).sort()) !== JSON.stringify(Object.entries(sent).sort())) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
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
