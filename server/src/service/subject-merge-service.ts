import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import type { Prisma } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { MergeSubjectRequest } from "../validation/class-report-validation";
import { SUBJECTS_LIST_KEY } from "./subject-service";

type Tx = Prisma.TransactionClient;
type Side = "source" | "target";

const isObjectEmpty = (value: unknown) => value === null || typeof value !== "object" || Object.keys(value).length === 0;
const isListEmpty = (value: unknown) => !Array.isArray(value) || value.length === 0;

// A subject is merged into another one: what is written for it, in reports, grades and assignments, goes to the one that stays.
// Reads and writes one at a time, as it runs in a transaction.
export async function mergeSubjectsInTx(tx: Tx, fromId: string, intoId: string): Promise<void> {
  const from = await tx.subject.findUniqueOrThrow({ where: { id: fromId } });
  const into = await tx.subject.findUniqueOrThrow({ where: { id: intoId } });

  await tx.teachingAssignment.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId } });

  // A grade that has both keeps the one of the subject that stays.
  const gradesOfTarget = await tx.gradeSubject.findMany({ where: { subject_id: intoId }, select: { grade_id: true } });
  await tx.gradeSubject.deleteMany({ where: { subject_id: fromId, grade_id: { in: gradesOfTarget.map((row) => row.grade_id) } } });
  await tx.gradeSubject.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId } });

  // A report section that covers both keeps one.
  const coveringTarget = await tx.reportSectionSubject.findMany({ where: { subject_id: intoId }, select: { section_id: true } });
  await tx.reportSectionSubject.deleteMany({ where: { subject_id: fromId, section_id: { in: coveringTarget.map((row) => row.section_id) } } });
  await tx.reportSectionSubject.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId } });

  // A report that has both writes one: the one with something written, the one that stays when both or neither have.
  const sections = await tx.classReportSubject.findMany({ where: { subject_id: { in: [fromId, intoId] } }, select: { id: true, report_id: true, subject_id: true, focus: true, objectives: true } });
  const byReport = new Map<string, { source?: (typeof sections)[number]; target?: (typeof sections)[number] }>();
  for (const section of sections) {
    const pair = byReport.get(section.report_id) ?? {};
    pair[section.subject_id === fromId ? "source" : "target"] = section;
    byReport.set(section.report_id, pair);
  }
  const winners = new Map<string, Side>();
  for (const [reportId, { source, target }] of byReport) {
    if (!source || !target) continue;
    const targetEmpty = target.focus.trim() === "" && isListEmpty(target.objectives);
    const sourceEmpty = source.focus.trim() === "" && isListEmpty(source.objectives);
    const winner: Side = targetEmpty && !sourceEmpty ? "source" : "target";
    winners.set(reportId, winner);
    await tx.classReportSubject.delete({ where: { id: (winner === "source" ? target : source).id } });
  }
  await tx.classReportSubject.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId, subject_name: into.name } });

  // Students follow the side their report took, so the levels still point at the objectives that stay.
  const students = await tx.studentReportSubject.findMany({
    where: { subject_id: { in: [fromId, intoId] } },
    select: { id: true, subject_id: true, student_report_id: true, highlight: true, levels: true, student_report: { select: { report_id: true } } },
  });
  const byStudent = new Map<string, { source?: (typeof students)[number]; target?: (typeof students)[number] }>();
  for (const row of students) {
    const pair = byStudent.get(row.student_report_id) ?? {};
    pair[row.subject_id === fromId ? "source" : "target"] = row;
    byStudent.set(row.student_report_id, pair);
  }
  for (const { source, target } of byStudent.values()) {
    if (!source || !target) continue;
    const decided = winners.get(source.student_report.report_id);
    const targetEmpty = target.highlight.trim() === "" && isObjectEmpty(target.levels);
    const sourceEmpty = source.highlight.trim() === "" && isObjectEmpty(source.levels);
    const winner: Side = decided ?? (targetEmpty && !sourceEmpty ? "source" : "target");
    await tx.studentReportSubject.delete({ where: { id: (winner === "source" ? target : source).id } });
  }
  await tx.studentReportSubject.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId } });

  await tx.mtssFocusAreaRule.updateMany({ where: { subject_key: from.name_key }, data: { subject_key: into.name_key } });

  // What the merged subject was called leads to the one that stays, for the syncs after this.
  await tx.subjectAlias.updateMany({ where: { subject_id: fromId }, data: { subject_id: intoId } });
  await tx.subject.delete({ where: { id: fromId } });
  await tx.subjectAlias.upsert({ where: { name_key: from.name_key }, create: { subject_id: intoId, name_key: from.name_key }, update: { subject_id: intoId } });
  if (from.central_id) await tx.subjectAlias.upsert({ where: { central_id: from.central_id }, create: { subject_id: intoId, central_id: from.central_id }, update: { subject_id: intoId } });
}

export class SubjectMergeService {
  static async merge(subjectId: string, request: MergeSubjectRequest): Promise<{ id: string; name: string }> {
    if (subjectId === request.into_id) throw new ResponseError(400, ClassReportErrorMessage.MERGE_SAME_SUBJECT);
    const found = await prismaClient.subject.findMany({ where: { id: { in: [subjectId, request.into_id] }, own: false }, select: { id: true, name: true } });
    const into = found.find((row) => row.id === request.into_id);
    if (!into || found.length !== 2) throw new ResponseError(404, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    await prismaClient.$transaction((tx) => mergeSubjectsInTx(tx, subjectId, request.into_id), { timeout: 30_000 });
    await Cache.del(SUBJECTS_LIST_KEY);
    return into;
  }
}
