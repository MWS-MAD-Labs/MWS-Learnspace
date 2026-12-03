import { ClassReportCommand } from "../src/constants/class-report";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import { ClassReportKind } from "../src/generated/prisma/client";
import { prismaClient } from "../src/lib/prisma";
import { ClassNarrativeService, type NarrativeTarget } from "../src/service/class-narrative-service";
import { ClassReportService } from "../src/service/class-report-service";

// Writes a complete monthly narrative for Grade 1 Alpha in the UAT: every subject with its focus, objectives, a group for each level and the rest, marked as done by its writer,
// then approved by the coordinator, so the reports of the students show the words and each objective at the level of the student's group. It refuses any database that is not for UAT.
//   bun run uat:narrative                      month 2026-12, approved
//   bun run uat:narrative --month=2026-11      another month
//   bun run uat:narrative --stop               stops when it waits for the editor, to approve it by hand
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

const month = process.argv.find((arg) => arg.startsWith("--month="))?.slice("--month=".length) ?? "2026-12";
const stop = process.argv.includes("--stop");

const WRITERS: Record<string, string> = { Mathematics: "guru-math", English: "guru-english", Science: "guru-mapel", Mindfulness: "wali-kelas", "Universal Support": "wali-kelas", PBL: "wali-kelas" };
const OBJECTIVES: Record<string, string[]> = {
  Mathematics: ["Identify the parts of a circle", "Calculate the area and circumference of a circle", "Find the volume of cubes and prisms"],
  English: ["Develop dialogue that shows character and emotion", "Use tone and pacing to convey meaning"],
  Science: ["Describe the parts of a plant", "Explain what plants need to grow", "Record observations of a plant over a week"],
  Mindfulness: ["Name feelings and where they are felt in the body", "Use a breathing routine to calm down before reacting"],
  "Universal Support": ["Ask for help in words when a task is hard", "Offer help kindly to a classmate"],
  PBL: ["Plan the steps of a small project with the group", "Present what the group made and what was learned"],
};

// The words of each level, written as a teacher would: the sentence says how the student stands, and the level of the group is what the objectives start at.
const WORDS = (subject: string, level: number) => {
  const stand = level === 3 ? "works with confidence and helps others" : level === 2 ? "is making steady progress and needs a little guidance" : "is still building the first steps and needs close support";
  return {
    accomplishments: `#N ${stand} in ${subject} this month.`,
    areas_of_growth: `#N is learning to ${level === 3 ? "explain ideas in more detail" : "check work before handing it in"}.`,
    goals_next_month: `#N will ${level === 3 ? "take on a harder task" : "finish each task with a short self check"} in ${subject}.`,
    classroom_support: `In the classroom we give #N ${level === 3 ? "open questions" : "guiding questions and short steps"}.`,
    parental_support: `At home, parents can ask #N to explain what was learned in ${subject}.`,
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
  const target: NarrativeTarget = { kind: ClassReportKind.MONTHLY, classId: klass.id, key: month };
  const homeroom = await principal("wali-kelas");
  const coordinator = await principal("koordinator-se");
  await ClassReportService.get(klass.id, month, homeroom);

  const students = await prismaClient.student.findMany({ where: { class_id: klass.id, is_active: true }, orderBy: { full_name: "asc" }, select: { id: true } });
  // A third of the students at level 3 and a third at level 2, a few at level 1, and the rest in the group of the rest (level 2 too, so they start there).
  const third = Math.ceil(students.length / 3);
  const ids = students.map((row) => row.id);
  const at3 = ids.slice(0, third);
  const at1 = ids.slice(third, third + Math.max(2, Math.floor(third / 2)));

  const narrative = await ClassNarrativeService.get(target, homeroom);
  let done = 0;
  for (const subject of narrative.subjects) {
    const writerId = WRITERS[subject.subject_name];
    if (!writerId || !subject.has_writer) continue;
    const writer = await principal(writerId);
    const parts = (level: number) => {
      const all = WORDS(subject.subject_name, level);
      return subject.homeroom_held ? all : { accomplishments: all.accomplishments };
    };
    const current = await ClassNarrativeService.get(target, writer);
    if (current.status === "APPROVED") throw new Error(`The narrative of ${month} is approved already; run again with another --month.`);
    // What the writer left marked as done is opened again, so it can be written over.
    if (current.subjects.find((row) => row.subject_id === subject.subject_id)?.done) await ClassNarrativeService.reopen(target, subject.subject_id, writer);
    const own = (await ClassNarrativeService.get(target, writer)).subjects.find((row) => row.subject_id === subject.subject_id)!;
    await ClassNarrativeService.saveSubject(
      target,
      subject.subject_id,
      {
        expected_version: own.version,
        focus: `In ${month} the class worked on ${subject.subject_name} through hands-on activities, short discussions and practice tasks.`,
        objectives: (OBJECTIVES[subject.subject_name] ?? []).map((text) => ({ text })),
        groups: [
          { level: 3, is_rest: false, student_ids: at3, texts: parts(3) },
          { level: 1, is_rest: false, student_ids: at1, texts: parts(1) },
          { level: 2, is_rest: true, student_ids: [], texts: parts(2) },
        ],
      },
      writer,
    );
    await ClassNarrativeService.markDone(target, subject.subject_id, writer);
    done += 1;
  }
  const after = await ClassNarrativeService.get(target, coordinator);
  if (!stop && after.status === "EDITOR_REVIEW") await ClassNarrativeService.decide(target, { command: ClassReportCommand.APPROVE, comment: "", expected_version: after.version }, coordinator);
  const final = await ClassNarrativeService.get(target, coordinator);
  console.log(JSON.stringify({ class: klass.id, month, subjectsDone: done, status: final.status, level3: at3.length, level1: at1.length, rest: students.length - at3.length - at1.length }, null, 2));
} catch (error) {
  console.error(`UAT narrative failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
