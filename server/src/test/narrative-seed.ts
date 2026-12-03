import { prismaClient } from "../lib/prisma";

// The words of a report come from the narrative, so a test that needs them written puts them straight into the report, as approving the narrative would.
export const seedHighlight = async (studentId: string, subjectId: string, text: string) => {
  const rows = await prismaClient.studentReportSubject.findMany({ where: { subject_id: subjectId, student_report: { student_id: studentId } }, select: { id: true } });
  await prismaClient.studentReportSubject.updateMany({ where: { id: { in: rows.map((row) => row.id) } }, data: { highlight: text } });
};

// The focus of a subject in the report of a class, for one month (the first day of it) or for every report of the class.
export const seedFocus = async (classId: string, subjectId: string, focus: string, month?: string) => {
  await prismaClient.classReportSubject.updateMany({ where: { subject_id: subjectId, report: { class_id: classId, ...(month ? { month: new Date(`${month}-01T00:00:00Z`) } : {}) } }, data: { focus } });
};

// The five texts of one student in an activity of a Mid Semester or Semester report.
export const seedPeriodTexts = async (studentId: string, subjectId: string, texts: Record<string, string>) => {
  const rows = await prismaClient.studentReportSubject.findMany({ where: { subject_id: subjectId, student_report: { student_id: studentId } }, select: { id: true, texts: true } });
  for (const row of rows) await prismaClient.studentReportSubject.update({ where: { id: row.id }, data: { texts: { ...((row.texts ?? {}) as object), ...texts } } });
};

// The objectives of a subject in the monthly report of a class, as approving the narrative writes them; the ids come back in order.
export const seedObjectives = async (classId: string, subjectId: string, texts: string[], month: string): Promise<string[]> => {
  const objectives = texts.map((text) => ({ id: crypto.randomUUID(), text }));
  await prismaClient.classReportSubject.updateMany({ where: { subject_id: subjectId, report: { class_id: classId, kind: "MONTHLY", month: new Date(`${month}-01T00:00:00Z`) } }, data: { objectives } });
  return objectives.map((objective) => objective.id);
};

// The narrative of the month is approved, so the levels of the students can be marked.
export const approveNarrative = async (classId: string, month: string) => {
  const key = { class_id: classId, kind: "MONTHLY" as const, month: new Date(`${month}-01T00:00:00Z`) };
  const user = await prismaClient.user.findFirstOrThrow({ select: { id: true } });
  await prismaClient.classNarrative.upsert({ where: { class_id_kind_month: key }, create: { ...key, status: "APPROVED", created_by_id: user.id }, update: { status: "APPROVED" } });
};
