import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { ReportPillar } from "../generated/prisma/client";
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

  static assertSame(kept: Record<string, string>, sent: Record<string, string | undefined>, fields: readonly string[]) {
    if (fields.some((field) => (sent[field] ?? "") !== (kept[field] ?? ""))) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
  }
}
