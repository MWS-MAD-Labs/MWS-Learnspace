import { actorById } from "../src/dev-stack/actors";
import { approveNarrative, ensureClassPhases, labelledPhoto, sendNarrative } from "../src/dev-stack/class-narrative-flow";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import { ClassReportKind } from "../src/generated/prisma/client";
import { prismaClient } from "../src/lib/prisma";
import { ClassNarrativeService, type NarrativeTarget } from "../src/service/class-narrative-service";
import { ClassReportPhotoService } from "../src/service/class-report-photo-service";
import { ClassSubjectService } from "../src/service/class-subject-service";
import { ClassReportService } from "../src/service/class-report-service";

// Writes a complete monthly narrative for Grade 1 Alpha in the UAT: every subject with its focus, its objectives and the level of every student at each (different from
// one objective to the next, and one student not assessed at the last), the homeroom summary, all marked as done, then approved by the coordinator. It refuses any database that is not for UAT.
//   bun run uat:narrative                                  month 2026-11, approved
//   bun run uat:narrative --month=2026-10                  another month
//   bun run uat:narrative --months=2026-08,2026-10,2026-11 several months, one after the other (not one of a Mid Semester or Semester report)
//   bun run uat:narrative --reset                          takes the narrative and the report of those months away first, so an approved month is written again
//   bun run uat:narrative --stop                           stops when it waits for the editor, to approve it by hand
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const months = (process.argv.find((arg) => arg.startsWith("--months="))?.slice("--months=".length) ?? process.argv.find((arg) => arg.startsWith("--month="))?.slice("--month=".length) ?? "2026-11").split(",");
const reset = process.argv.includes("--reset");
const stop = process.argv.includes("--stop");

// Who writes each subject of Grade 1 Alpha: its subject teacher, else the homeroom teacher.
const WRITERS: Record<string, string> = { Math: "guru-math", English: "guru-english", "Bahasa Indonesia": "guru-mapel" };
const OBJECTIVES: Record<string, string[]> = {
  "Arts (Painting and Drawing)": ["Mix primary colours to make new ones", "Draw a still life from observation"],
  Music: ["Keep a steady beat with body percussion", "Sing a short song in tune with the group"],
  "Physical Education": ["Throw and catch a ball with control", "Move safely in a team game"],
  MakerSpace: ["Plan a simple model before building it", "Join materials in more than one way"],
  "Work Habits": ["Get ready for a task without reminders", "Finish a task and tidy the workspace"],
  Cooking: ["Follow the steps of a simple recipe", "Use kitchen tools safely"],
  Math: ["Count, read and write numbers to 100", "Add and subtract within 20", "Name and sort 2D shapes"],
  "Bahasa Indonesia": ["Membaca teks pendek dengan lancar", "Menulis kalimat sederhana dengan huruf kapital dan titik"],
  English: ["Read short stories and retell them in order", "Write a sentence with a capital letter and a full stop"],
  PBL: ["Plan the steps of a small project with the group", "Present what the group made and what was learned"],
  "Gardening & Farming": ["Plant seeds and water them on schedule", "Observe and record how a plant grows"],
  Sustainability: ["Sort waste into the right bins", "Save water and electricity at school"],
  Religion: ["Tell a story of the faith in own words", "Show respect during prayer time"],
  "Character Building": ["Keep a promise made to a friend", "Say sorry and make things right"],
  "Social & Emotional Health": ["Name feelings and where they are felt in the body", "Use a breathing routine to calm down before reacting"],
};

// What a student gets at an objective: the first of the class are ahead, a few need support, and the
// level differs from one objective to the next so the report shows it.
const levelAt = (studentIndex: number, objectiveIndex: number) => {
  const base = studentIndex < 4 ? 3 : studentIndex < 6 ? 1 : 2;
  return Math.min(3, Math.max(1, base + (((studentIndex + objectiveIndex) % 3) - 1 === 0 ? 0 : objectiveIndex % 2 === 0 ? 0 : studentIndex % 2 === 0 ? -1 : 1)));
};
// The words of the homeroom summary for a level, written as a teacher would, with #N for the name.
const WORDS = (level: number) => {
  const stand = level === 3 ? "worked with confidence and helped others across the subjects" : level === 2 ? "made steady progress and asked for guidance when needed" : "kept building the first steps with close support";
  return {
    highlights: `#N ${stand} this month, from the projects in class to the tasks of each subject.`,
    areas_of_growth: `#N is learning to ${level === 3 ? "explain ideas in more detail" : "check work before handing it in"}.`,
    goals_next_month: `#N will ${level === 3 ? "take on a harder task" : "finish each task with a short self check"}.`,
    classroom_support: `In the classroom we give #N ${level === 3 ? "open questions" : "guiding questions and short steps"}.`,
    parental_support: `At home, parents can ask #N to explain what was learned that day.`,
    closing: `Keep going, #N!`,
  };
};

let exitCode = 0;
try {
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true } });
  await ensureClassPhases(klass.id, ClassReportKind.MONTHLY, principal);
  const monthStart = (value: string) => new Date(`${value}-01T00:00:00.000Z`);
  if (reset) {
    await prismaClient.classNarrative.deleteMany({ where: { class_id: klass.id, kind: ClassReportKind.MONTHLY, month: { in: months.map(monthStart) } } });
    await prismaClient.classReport.deleteMany({ where: { class_id: klass.id, kind: ClassReportKind.MONTHLY, month: { in: months.map(monthStart) } } });
  }
  for (const month of months) {
    const target: NarrativeTarget = { kind: ClassReportKind.MONTHLY, classId: klass.id, key: month };
    const homeroom = await principal("wali-kelas");
    const coordinator = await principal("koordinator-se");
    await ClassReportService.get(klass.id, month, homeroom);

    const students = await prismaClient.student.findMany({ where: { class_id: klass.id, is_active: true }, orderBy: { full_name: "asc" }, select: { id: true, nick_name: true } });
    const ids = students.map((row) => row.id);
    const third = Math.ceil(ids.length / 3);
    const at3 = ids.slice(0, third);
    const at1 = ids.slice(third, third + Math.max(2, Math.floor(third / 2)));

    // The subjects no subject teacher holds are learning objectives the homeroom teacher adds. Religion is left out, as it is written for each religion.
    const listed = new Set((await ClassNarrativeService.get(target, coordinator)).subjects.map((row) => row.subject_id));
    for (const row of await ClassSubjectService.compose(klass.id)) {
      if (listed.has(row.subject.id) || row.subject.is_religion_subject || !OBJECTIVES[row.subject.name]) continue;
      await ClassNarrativeService.addLearningObjective(target, { mode: "SUBJECT", subject_id: row.subject.id }, homeroom);
    }
    // The coordinator sees every subject; the homeroom teacher only the ones they write.
    const narrative = await ClassNarrativeService.get(target, coordinator);
    let done = 0;
    for (const subject of narrative.subjects) {
      const writerId = WRITERS[subject.subject_name] ?? "wali-kelas";
      if (!writerId || !subject.has_writer) continue;
      const writer = await principal(writerId);
      const current = await ClassNarrativeService.get(target, writer);
      if (current.status === "APPROVED") throw new Error(`The narrative of ${month} is approved already; run again with another --month.`);
      // What the writer left marked as done is opened again, so it can be written over.
      if (current.subjects.find((row) => row.subject_id === subject.subject_id)?.done) await ClassNarrativeService.reopen(target, subject.subject_id, writer);
      const own = (await ClassNarrativeService.get(target, writer)).subjects.find((row) => row.subject_id === subject.subject_id)!;
      const texts = OBJECTIVES[subject.subject_name] ?? [];
      await ClassNarrativeService.saveSubject(
        target,
        subject.subject_id,
        {
          expected_version: own.version,
          focus: `In ${month} the class worked on ${subject.subject_name} through hands-on activities, short discussions and practice tasks.`,
          objectives: texts.map((text, objectiveIndex) => ({ text, levels: Object.fromEntries(ids.map((id, studentIndex) => [id, levelAt(studentIndex, objectiveIndex)])) })),
          groups: [],
        },
        writer,
      );
      await ClassNarrativeService.markDone(target, subject.subject_id, writer);
      done += 1;
    }
    // The homeroom summary: highlights and the parts of the homeroom teacher, for the three groups.
    const summary = (await ClassNarrativeService.get(target, homeroom)).summary!;
    if (summary.done) await ClassNarrativeService.reopenSummary(target, homeroom);
    const version = (await ClassNarrativeService.get(target, homeroom)).summary!.version;
    await ClassNarrativeService.saveSummary(target, { expected_version: version, focus_general: "This month the class explored how businesses can create positive change.", groups: [{ level: 3, is_rest: false, student_ids: at3, texts: WORDS(3) }, { level: 1, is_rest: false, student_ids: at1, texts: WORDS(1) }, { level: 2, is_rest: true, student_ids: [], texts: WORDS(2) }] }, homeroom);
    await ClassNarrativeService.markSummaryDone(target, homeroom);
    // Every student has a highlight photo before the narrative goes to its reviewers.
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: klass.id, kind: ClassReportKind.MONTHLY, month: monthStart(month) }, select: { id: true } });
    const without = new Set(await ClassReportPhotoService.studentsWithoutPhoto(report.id));
    for (const [index, student] of students.entries()) {
      if (without.has(student.id)) await ClassReportPhotoService.upload(klass.id, month, student.id, await labelledPhoto(`${student.nick_name} ${month}`, (index * 37) % 360), homeroom);
    }
    await sendNarrative(target, homeroom);
    if (!stop) await approveNarrative(target, coordinator, principal);
    const final = await ClassNarrativeService.get(target, coordinator);
    console.log(JSON.stringify({ class: klass.id, month, subjectsDone: done, status: final.status, level3: at3.length, level1: at1.length, rest: students.length - at3.length - at1.length }, null, 2));
  }
} catch (error) {
  console.error(`UAT narrative failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
