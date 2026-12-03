import { ClassReportCommand, ClassReportStage, ReportScale } from "../src/constants/class-report";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import { prismaClient } from "../src/lib/prisma";
import sharp from "sharp";
import { ClassReportPhotoService } from "../src/service/class-report-photo-service";
import { ClassReportPublicationService } from "../src/service/class-report-publication-service";
import { ClassReportReviewService } from "../src/service/class-report-review-service";
import { ClassReportService } from "../src/service/class-report-service";
import { ClassSubjectService } from "../src/service/class-subject-service";
import { StudentReportService } from "../src/service/student-report-service";

// Fills the monthly report of Grade 1 Alpha in the UAT for September, October and November: the subjects of Grade 1 with their scale, what each
// subject teacher says of the month, September and October sent and approved by the coordinator and the principal (October shared with the guardians), and the levels, highlights and homeroom parts of each student. November is left unfinished in places, and two
// students stand at the first level in several subjects, so the overview has something to show. It refuses any database that is not for UAT.
//   bun run uat:class-report            writes the three months of a class that has no report yet
//   bun run uat:class-report --reset    takes the reports of the class away and writes them again
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const MONTHS = ["2026-09", "2026-10", "2026-11"] as const;
// Who writes each subject, and the scale it is marked on. Mindfulness, Universal Support and PBL are held by the homeroom teacher, so the homeroom teacher writes it.
const SUBJECTS = [
  { name: "Mathematics", writer: "guru-math", scale: ReportScale.EXPLORING, objectives: ["Identify the parts of a circle", "Calculate the area and circumference of a circle", "Find the volume of cubes and cuboids"] },
  { name: "English", writer: "guru-english", scale: ReportScale.BEGINNER, objectives: ["Develop dialogue that shows character and emotion", "Use tone and pacing to convey meaning"] },
  { name: "Science", writer: "guru-mapel", scale: ReportScale.BEGINNER, objectives: ["Describe the parts of a plant", "Explain what plants need to grow", "Record observations of a plant over a week"] },
  { name: "Mindfulness", writer: "wali-kelas", scale: ReportScale.BEGINNER, objectives: ["Name feelings and where they are felt in the body", "Use a breathing routine to calm down before reacting"] },
  { name: "Universal Support", writer: "wali-kelas", scale: ReportScale.BEGINNER, objectives: ["Ask for help in words when a task is hard", "Offer help kindly to a classmate"] },
  { name: "PBL", writer: "wali-kelas", scale: ReportScale.BEGINNER, objectives: ["Plan the steps of a small project with the group", "Present what the group made and what was learned"] },
] as const;
// The student of the full UAT (see uat:full-student) has the photos of the highlights in every month too.
const FULL_STUDENT = "Kirana Kusuma";
// Students at the first level in the subjects of November, counting from the top of the list.
const STRUGGLING = [3, 9];

// A level from 1 to 3 for a student, a month, a subject and an objective, rising over the months, the same every time.
function levelOf(student: number, month: number, subject: number, objective: number) {
  const h = (student * 31 + month * 17 + subject * 7 + objective * 13) % 10;
  const base = h < 2 ? 1 : h < 6 ? 2 : 3;
  const level = month >= 1 && base < 3 && h % 2 === 0 ? base + 1 : base;
  return STRUGGLING.includes(student) && month === 2 && subject < 3 ? 1 : level;
}

const FOCUS_TEXT: Record<string, string> = {
  Mathematics: "worked on shapes and measurement with hands-on problems, comparing strategies before checking each answer",
  English: "read short stories aloud, practised dialogue and wrote a paragraph with a clear beginning and end",
  Science: "observed plants over several days, recorded what changed and explained what plants need to grow",
  Mindfulness: "practised naming feelings and a slow breathing routine before reacting",
  PBL: "planned a small project together, shared the work and presented what the group made",
  "Universal Support": "talked about kindness, asking for help in words and offering help to a classmate",
};
const MONTH_WORDS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthWord = (month: string) => MONTH_WORDS[Number(month.slice(5, 7)) - 1] ?? month;
const FOCUS = (subject: string, month: string) => `In ${monthWord(month)} the class ${FOCUS_TEXT[subject] ?? "worked through hands-on activities, short discussions and practice tasks"} in ${subject}, building on what was learned before.`;
const HIGHLIGHT = (first: string, subject: string, level: number) =>
  `${first} ${level === 3 ? "worked with confidence" : level === 2 ? "is making steady progress" : "is still building the first steps"} in ${subject} and took part in the activities of the month.`;

// A picture of the size a camera gives, a colour and a word on it, so the photos of the report can be told apart.
async function highlightPicture(label: string, hue: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1500"><rect width="2000" height="1500" fill="hsl(${hue},45%,62%)"/><text x="1000" y="800" font-size="120" text-anchor="middle" fill="white" font-family="sans-serif">${label}</text></svg>`;
  return new File([new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer())], `${label}.jpg`, { type: "image/jpeg" });
}

let exitCode = 0;
try {
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true, grade_id: true } });
  if (process.argv.includes("--reset")) await prismaClient.classReport.deleteMany({ where: { class_id: klass.id } });
  if ((await prismaClient.classReport.count({ where: { class_id: klass.id } })) > 0) throw new Error("The class has reports already; run again with --reset to write them again.");

  const coordinator = await principal("koordinator-se");
  const homeroom = await principal("wali-kelas");
  const coordinator2 = await principal("koordinator-se");
  const director = await principal("kepala-sekolah");
  const teachers = new Map<string, Awaited<ReturnType<typeof principal>>>();
  for (const subject of SUBJECTS) teachers.set(subject.writer, await principal(subject.writer));

  // The subjects of Grade 1. A grade whose subjects Central lists keeps them (only the scale of each is set, and what Central does not list is left out of the report);
  // for another grade, a subject that no teacher has been assigned yet is made here.
  const grade = await prismaClient.grade.findUniqueOrThrow({ where: { id: klass.grade_id }, select: { subjects_central_at: true, subjects: { select: { subject: { select: { id: true, name: true } } } } } });
  let rows = grade.subjects.map((row) => row.subject);
  if (!grade.subjects_central_at) {
    for (const subject of SUBJECTS) {
      const key = subject.name.toLowerCase();
      await prismaClient.subject.upsert({ where: { name_key: key }, update: {}, create: { name_key: key, name: subject.name, synced_at: new Date() } });
    }
    rows = await prismaClient.subject.findMany({ where: { name_key: { in: SUBJECTS.map((subject) => subject.name.toLowerCase()) } }, select: { id: true, name: true } });
  }
  await ClassSubjectService.setForGrade(klass.grade_id, { subjects: rows.map((row) => ({ subject_id: row.id, scale: SUBJECTS.find((subject) => subject.name === row.name)?.scale ?? ReportScale.BEGINNER })) }, coordinator);
  const listed = new Set(rows.map((row) => row.name));

  const students = await prismaClient.student.findMany({ where: { class_id: klass.id, is_active: true }, orderBy: { full_name: "asc" }, select: { id: true, full_name: true, nick_name: true } });
  let written = 0;
  for (const [monthIndex, month] of MONTHS.entries()) {
    const report = await ClassReportService.get(klass.id, month, homeroom);
    for (const [subjectIndex, subject] of SUBJECTS.entries()) {
      if (!listed.has(subject.name)) continue;
      const section = report.subjects.find((row) => row.subject.name === subject.name)!;
      const writer = teachers.get(subject.writer)!;
      const saved = await ClassReportService.saveSubject(klass.id, month, section.subject.id, { expected_version: section.version, focus: FOCUS(subject.name, month), objectives: subject.objectives.map((text) => ({ text })) }, writer);
      const objectives = saved.subjects.find((row) => row.subject.id === section.subject.id)!.objectives;
      for (const [studentIndex, student] of students.entries()) {
        // November is not finished: the last three students have no English yet.
        if (monthIndex === 2 && subject.name === "English" && studentIndex >= students.length - 3) continue;
        const levels = Object.fromEntries(objectives.map((objective, objectiveIndex) => [objective.id, levelOf(studentIndex, monthIndex, subjectIndex, objectiveIndex)]));
        const mean = Math.round(Object.values(levels).reduce((sum, level) => sum + level, 0) / objectives.length);
        await StudentReportService.saveSubject(klass.id, month, student.id, section.subject.id, { expected_version: 0, highlight: HIGHLIGHT(student.nick_name, subject.name, mean), levels }, writer);
        written += 1;
      }
    }
    // The highlights of the month: photos of the first two students, five of the first one in November, the first of each being the main one.
    for (const [studentIndex, student] of students.filter((row, index) => index < 2 || row.full_name === FULL_STUDENT).entries()) {
      const count = studentIndex === 0 && monthIndex === 2 ? 5 : 3;
      for (let number = 1; number <= count; number += 1) await ClassReportPhotoService.upload(klass.id, month, student.id, await highlightPicture(`${student.nick_name}, ${monthWord(month)}, ${number}`, (monthIndex * 70 + number * 35 + studentIndex * 20) % 360), homeroom);
    }
    for (const [studentIndex, student] of students.entries()) {
      // In November only the first eight students have their homeroom parts.
      if (monthIndex === 2 && studentIndex >= 8) continue;
      const first = student.nick_name;
      await StudentReportService.save(
        klass.id,
        month,
        student.id,
        {
          expected_version: 0,
          highlights: "",
          areas_of_growth: `${first} is learning to explain ideas in more detail and to check work before handing it in.`,
          goals_next_month: `${first} will share one idea in each group discussion and complete each task with a short self check.`,
          classroom_support: `In the classroom we give ${first} guiding questions, short steps for each task and regular feedback.`,
          parental_support: `At home, parents can ask ${first} to explain what was learned that day and read together for ten minutes.`,
          closing: `Your progress is clear, ${first}!`,
        },
        homeroom,
      );
    }
  }
  // The first two months are complete: they go to the coordinator and the principal and are approved. November stays a draft.
  for (const month of MONTHS.slice(0, 2)) {
    const sent = (await ClassReportService.get(klass.id, month, homeroom)).version;
    await ClassReportReviewService.submit(klass.id, month, { expected_version: sent }, homeroom);
    await ClassReportReviewService.decide(klass.id, month, ClassReportStage.COORDINATOR, { command: ClassReportCommand.APPROVE, comment: "", expected_version: sent + 1 }, coordinator2);
    await ClassReportReviewService.decide(klass.id, month, ClassReportStage.DIRECTOR, { command: ClassReportCommand.APPROVE, comment: "", expected_version: sent + 2 }, director);
  }
  // October goes to the guardians now; September stays scheduled for its day, and November is still being written.
  await ClassReportPublicationService.issue(klass.id, MONTHS[1], director.user.id, null);
  console.log(JSON.stringify({ class: klass.id, months: MONTHS, students: students.length, studentSubjectRows: written }, null, 2));
} catch (error) {
  console.error(`UAT class report failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
