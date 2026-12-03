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
