import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { ResponseError } from "../error/response-error";
import type { serializable } from "../utils/iep-transaction";

type Tx = Parameters<Parameters<typeof serializable>[0]>[0];

// Once the narrative of a class exists for a report, the words in it come from the narrative: a part of a student can only be changed on its own, with a
// reason, through the edit for one student. These checks refuse a form that carries a different text than the one kept; the levels, the objectives and
// what the narrative does not write stay for the report.
export class ClassNarrativeLock {
  // The subject is written by the narrative when the narrative has it (Passion never does).
  static async subjectLocked(tx: Tx, reportId: string, subjectId: string): Promise<boolean> {
    const narrative = await ClassNarrativeLock.narrativeOf(tx, reportId);
    if (!narrative) return false;
    return (await tx.classNarrativeSubject.count({ where: { narrative_id: narrative, subject_id: subjectId } })) > 0;
  }

  // The parts of the homeroom teacher are written by the narrative when a subject the homeroom teacher holds is in it.
  static async homeroomLocked(tx: Tx, reportId: string): Promise<boolean> {
    const narrative = await ClassNarrativeLock.narrativeOf(tx, reportId);
    if (!narrative) return false;
    return (await tx.classNarrativeSubject.count({ where: { narrative_id: narrative, subject: { homeroom_held: true } } })) > 0;
  }

  static assertSame(kept: Record<string, string>, sent: Record<string, string | undefined>, fields: readonly string[]) {
    if (fields.some((field) => (sent[field] ?? "") !== (kept[field] ?? ""))) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
  }

  private static async narrativeOf(tx: Tx, reportId: string): Promise<string | null> {
    const report = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { class_id: true, kind: true, month: true } });
    const found = await tx.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: report.class_id, kind: report.kind, month: report.month } }, select: { id: true } });
    return found?.id ?? null;
  }
}
