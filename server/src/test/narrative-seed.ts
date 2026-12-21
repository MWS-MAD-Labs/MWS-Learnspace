import sharp from "sharp";
import { mediaStorage, newMediaKey } from "../lib/media-storage";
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

// The objectives and levels of a subject in the approved narrative of the month, where the sheet reads them: { objectiveId: { studentId: level } }.
export const seedNarrativeSubject = async (classId: string, month: string, subjectId: string, objectives: { id: string; text: string }[], levels: Record<string, Record<string, number>>) => {
  const narrative = await prismaClient.classNarrative.findUniqueOrThrow({ where: { class_id_kind_month: { class_id: classId, kind: "MONTHLY", month: new Date(`${month}-01T00:00:00Z`) } }, select: { id: true } });
  const data = { objectives, objective_levels: levels };
  await prismaClient.classNarrativeSubject.upsert({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, create: { narrative_id: narrative.id, subject_id: subjectId, ...data }, update: data });
};

const monthKey = (month: string) => new Date(`${month}-01T00:00:00Z`);
const reportRow = async (classId: string, month: string, studentId: string) => {
  const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY", month: monthKey(month) }, select: { id: true } });
  const found = await prismaClient.studentReport.findUnique({ where: { report_id_student_id: { report_id: report.id, student_id: studentId } }, select: { id: true } });
  return found ?? (await prismaClient.studentReport.create({ data: { report_id: report.id, student_id: studentId, version: 0 }, select: { id: true } }));
};

// The level of a student at each objective of a subject, as approving the narrative writes them: { objectiveId: 1 to 3 }.
export const seedLevels = async (classId: string, month: string, studentId: string, subjectId: string, levels: Record<string, number>) => {
  const row = await reportRow(classId, month, studentId);
  const current = await prismaClient.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true } });
  if (current) await prismaClient.studentReportSubject.update({ where: { id: current.id }, data: { levels, version: { increment: 1 } } });
  else await prismaClient.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: "", levels, version: 1 } });
};

// The highlights and the parts of the homeroom teacher of a student for a month, as the homeroom summary of the narrative writes them.
export const seedHomeroom = async (classId: string, month: string, studentId: string, texts: Record<string, string>) => {
  const row = await reportRow(classId, month, studentId);
  await prismaClient.studentReport.update({ where: { id: row.id }, data: { ...texts, version: { increment: 1 } } });
};

// A highlight photo of a student for a month, as the homeroom teacher adds it, so the report may be sent.
export const seedPhoto = async (classId: string, month: string, studentId: string) => {
  const row = await reportRow(classId, month, studentId);
  const user = await prismaClient.user.findFirstOrThrow({ select: { id: true } });
  const bytes = new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).webp().toBuffer());
  const key = newMediaKey(studentId);
  await mediaStorage.put(key, bytes);
  await prismaClient.classReportPhoto.create({ data: { student_report_id: row.id, uploaded_by_id: user.id, original_name: "photo.webp", size_bytes: bytes.length, checksum_sha256: "0".repeat(64), storage_key: key, is_main: true } });
};


// Every photo a report needs before its narrative is approved, as rows only: a highlight of each active student for a monthly one; the formal, the signature
// and one in every event of Excellence for a Mid Semester or Semester one.
export const seedReportPhotos = async (classId: string, kind: "MONTHLY" | "MID_SEMESTER" | "SEMESTER") => {
  const uploader = await prismaClient.user.findFirstOrThrow({ select: { id: true } });
  const reports = await prismaClient.classReport.findMany({ where: { class_id: classId, kind }, select: { id: true, semester_id: true } });
  const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true } });
  for (const report of reports) {
    const events = report.semester_id ? await prismaClient.classNarrativeEvent.findMany({ where: { narrative: { class_id: classId, kind, semester_id: report.semester_id } }, select: { id: true } }) : [];
    for (const student of students) {
      const key = { report_id: report.id, student_id: student.id };
      const row = (await prismaClient.studentReport.findUnique({ where: { report_id_student_id: key }, select: { id: true } })) ?? (await prismaClient.studentReport.create({ data: { ...key, version: 0 }, select: { id: true } }));
      const shots: { slot?: "FORMAL" | "SIGNATURE"; event_id?: string }[] = kind === "MONTHLY" ? [{}] : [{ slot: "FORMAL" }, { slot: "SIGNATURE" }, ...events.map((event) => ({ event_id: event.id }))];
      for (const [index, shot] of shots.entries()) {
        await prismaClient.classReportPhoto.create({ data: { student_report_id: row.id, uploaded_by_id: uploader.id, original_name: "p.webp", size_bytes: 1, checksum_sha256: "0".repeat(64), storage_key: `test/${row.id}/${index}`, ...shot } });
      }
    }
  }
};

// The report approved as the last approval of its narrative leaves it: the trail names who approved it, and it is scheduled for the guardians.
export const approveReport = async (reportId: string, approver: { sub: string }, schedule: object) => {
  const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { version: true } });
  const actor = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: approver.sub }, select: { id: true } });
  await prismaClient.classReportReview.create({ data: { report_id: reportId, decision: "DIRECTOR_APPROVED", comment: "", report_version: report.version + 1, actor_id: actor.id } });
  await prismaClient.classReport.update({ where: { id: reportId }, data: { status: "APPROVED", version: { increment: 1 }, ...schedule } });
};
