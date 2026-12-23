import { AttendanceStatus, ReportPhotoSlot, MtssCriterion, MtssFrequency, MtssSignal, MtssTier } from "../src/generated/prisma/client";
import { actorById } from "../src/dev-stack/actors";
import { approveNarrative, ensureClassPhases, labelledPhoto, sendNarrative } from "../src/dev-stack/class-narrative-flow";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import { LIMITS } from "../src/constants/limits";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { MidSemesterPhotoService } from "../src/service/mid-semester-photo-service";
import { ClassReportPublicationService } from "../src/service/class-report-publication-service";
import { ClassNarrativeService, type NarrativeTarget } from "../src/service/class-narrative-service";
import { MidSemesterReportService } from "../src/service/mid-semester-report-service";
import { MtssInterventionService } from "../src/service/mtss-intervention-service";

// Fills the Mid Semester report of Grade 1 Alpha in the UAT for Semester 1, so every part of it can be looked at in the app. Its words come from
// the narrative of the class: the learning focus and the five texts of every activity, for a group of the students and for the rest.
//   Indra, Jihan, Kirana  a full gallery, one photo for each of the first activities, and Indra and Kirana two MTSS interventions and days away
//   every student         the formal and the signature photo
// The narrative stays a draft with no activity marked as done, so it can still be written. It refuses any database that is not for UAT.
//   bun run uat:mid-report            fills what is not written yet
//   bun run uat:mid-report --reset    takes the Mid Semester report of the class away and writes it again
//   bun run uat:mid-report --approve  also marks every activity as done, sends the narrative and approves it through its phases, which schedules
//                                     the report for the guardians
//   bun run uat:mid-report --send     with --approve, sends it to the guardians now
//   bun run uat:semester-report       the same for the Semester report (every flag above works with it)
// --semester writes the Semester report (up to the end of the semester) instead of the Mid Semester one; everything else is the same.
const KIND = process.argv.includes("--semester") ? ("SEMESTER" as const) : ("MID_SEMESTER" as const);
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to write to database "${name}": its name must contain "uat".`);

// Who writes each activity of Grade 1 Alpha, what it is about, and the skill practised in it.
const ACTIVITIES = [
  { name: "Math", writer: "guru-math", topic: "numbers to 100, adding and taking away, and shapes", skill: "choosing a strategy and checking the answer" },
  { name: "English", writer: "guru-english", topic: "reading short stories and writing a sentence", skill: "organising ideas in order with a clear ending" },
  { name: "Bahasa Indonesia", writer: "guru-mapel", topic: "membaca teks pendek dan menulis kalimat sederhana", skill: "reading aloud with care and checking the spelling" },
  { name: "Arts (Painting and Drawing)", writer: "wali-kelas", topic: "mixing colours and drawing from observation", skill: "looking closely before drawing" },
  { name: "Music", writer: "wali-kelas", topic: "keeping a beat and singing together", skill: "listening to the group while playing" },
  { name: "Physical Education", writer: "wali-kelas", topic: "throwing, catching and team games", skill: "moving safely and taking turns" },
  { name: "MakerSpace", writer: "wali-kelas", topic: "planning and building simple models", skill: "trying again when a model does not hold" },
  { name: "Work Habits", writer: "wali-kelas", topic: "getting ready and finishing tasks", skill: "keeping the workspace tidy" },
  { name: "Cooking", writer: "wali-kelas", topic: "following simple recipes", skill: "using kitchen tools safely" },
  { name: "PBL", writer: "wali-kelas", topic: "a class project about caring for the school garden", skill: "planning together and sharing the work" },
  { name: "Gardening & Farming", writer: "wali-kelas", topic: "planting seeds and caring for them", skill: "observing and recording growth" },
  { name: "Sustainability", writer: "wali-kelas", topic: "sorting waste and saving water", skill: "noticing what can be reused" },
  { name: "Religion", writer: "wali-kelas", topic: "stories of the faith and prayer time", skill: "showing respect for others" },
  { name: "Character Building", writer: "wali-kelas", topic: "keeping promises and making things right", skill: "owning a mistake" },
  { name: "Social & Emotional Health", writer: "wali-kelas", topic: "naming feelings and calming the body with breathing", skill: "pausing before reacting and asking for help" },
] as const;

// The narrative puts the name of each student in the place of this word.
const NAME = "{nick_name}";

// The texts speak of the half of the semester or of the whole of it, as the report does.
const WHOLE = KIND === "SEMESTER";
const texts = (first: string, activity: (typeof ACTIVITIES)[number]) => ({
  accomplishments: WHOLE
    ? `Over the whole semester ${first} has shown steady and thoughtful progress in ${activity.name}. ${first} joined the lessons with curiosity, asked a question when an idea was unclear, and used ${activity.skill} with growing confidence from the first weeks to the last. The work of the semester shows careful planning, attention to detail and a willingness to try again after feedback, and ${first} often helped classmates kindly when they were stuck.`
    : `${first} has shown steady and thoughtful progress in ${activity.name}. ${first} joins the lessons with curiosity, asks a question when an idea is unclear, and uses ${activity.skill} with growing confidence. Recent work shows careful planning, attention to detail and a willingness to try again after feedback. ${first} also helps classmates kindly when they are stuck.`,
  areas_of_growth: WHOLE
    ? `In the next semester ${first} can keep growing by slowing down at the start of a task to plan the steps, and by checking the finished work against what was asked. Sharing ideas aloud more often in discussion will help ${first} practise explaining reasoning clearly.`
    : `${first} can keep growing by slowing down at the start of a task to plan the steps, and by checking the finished work against what was asked. Sharing ideas aloud more often in discussion will help ${first} practise explaining reasoning clearly.`,
  classroom_support: `In class we give ${first} short checklists, worked examples and time to rehearse before sharing. Quiet check-ins during independent work help ${first} feel safe to ask for help, and partner work lets ${first} learn by explaining to others.`,
  parental_support: WHOLE
    ? `During the break and in the next semester, please invite ${first} to talk about what was practised in ${activity.name} and to show one example. About fifteen minutes of regular practice helps more than one long session, and praising effort and strategies keeps motivation high.`
    : `At home, please invite ${first} to talk about what was practised in ${activity.name} each week and to show one example. About fifteen minutes of regular practice helps more than one long session, and praising effort and strategies keeps motivation high.`,
  closing: WHOLE ? `A wonderful semester, ${first}! We are proud of your effort in ${activity.name}.` : `Keep your spirit, ${first}! We are proud of your effort in ${activity.name}.`,
});

let exitCode = 0;
try {
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true } });
  const semester = await prismaClient.semester.findFirstOrThrow({ where: { position: 1, ...(KIND === "MID_SEMESTER" ? { half_end_date: { not: null } } : {}) }, orderBy: { start_date: "asc" }, select: { id: true, start_date: true, half_end_date: true } });
  if (process.argv.includes("--reset")) {
    await prismaClient.classNarrative.deleteMany({ where: { class_id: klass.id, kind: KIND, semester_id: semester.id } });
    await prismaClient.classReport.deleteMany({ where: { class_id: klass.id, kind: KIND, semester_id: semester.id } });
  }

  const homeroom = await principal("wali-kelas");
  const writers = new Map<string, Awaited<ReturnType<typeof principal>>>();
  for (const activity of ACTIVITIES) writers.set(activity.writer, await principal(activity.writer));

  const coordinator = await principal("koordinator-se");
  await ensureClassPhases(klass.id, KIND, principal);
  const report = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);
  const target: NarrativeTarget = { kind: KIND, classId: klass.id, key: semester.id };
  const students = await prismaClient.student.findMany({ where: { class_id: klass.id, is_active: true }, orderBy: { full_name: "asc" }, select: { id: true, full_name: true, nick_name: true, religion_code: true } });
  const student = (full: string) => students.find((row) => row.full_name === full)!;
  const indra = student("Indra Santoso");
  const kirana = student("Kirana Kusuma");
  const open = ["DRAFT", "REVISION_REQUESTED", null].includes((await ClassNarrativeService.get(target, coordinator)).status);
  const approve = process.argv.includes("--approve");
  const written: string[] = [];

  // Each activity, by the one who writes it. Religion is written for each religion of the class; every other activity once for the class.
  const religions = [...new Set(students.flatMap((row) => (row.religion_code ? [row.religion_code] : [])))];
  for (const activity of open ? ACTIVITIES : []) {
    const writer = writers.get(activity.writer)!;
    const read = async () => (await ClassNarrativeService.get(target, writer)).subjects.find((row) => row.subject_name === activity.name);
    const row = await read();
    if (!row) throw new Error(`${activity.name} is not an activity of the class: run bun run uat:sync`);
    if (row.done) continue;
    for (const religion of row.is_religion_subject ? religions : [undefined]) {
      const those = students.filter((item) => religion === undefined || item.religion_code === religion);
      const named = those.slice(0, Math.ceil(those.length / 2)).map((item) => item.id);
      const [strong, rest] = [texts(NAME, activity), texts(NAME, activity)];
      rest.accomplishments = rest.accomplishments.replace("steady and thoughtful progress", "growing confidence and a willingness to try");
      const current = (await read())!;
      const part = religion === undefined ? current : current.religions.find((item) => item.code === religion);
      if (part?.done) continue;
      // What is written already stays.
      if (!part || part.groups.length === 0) await ClassNarrativeService.saveSubject(
        target,
        row.subject_id,
        {
          expected_version: current.version,
          ...(religion === undefined ? {} : { religion_code: religion }),
          focus: `${WHOLE ? "Throughout the semester" : "Up until mid-semester"}, students have been exploring ${activity.topic}.`,
          objectives: [],
          groups: [
            { level: 3, is_rest: false, student_ids: named, texts: strong },
            { level: 2, is_rest: true, student_ids: [], texts: rest },
          ],
        },
        writer,
      );
      if (approve) await ClassNarrativeService.markDone(target, row.subject_id, writer, religion);
    }
    written.push(activity.name);
  }

  // The gallery of three students by the writer of each activity, and the formal and the signature photo of everyone by the homeroom teacher.
  for (const [studentIndex, row] of (open ? students : []).entries()) {
    const view = await MidSemesterReportService.student(KIND, klass.id, semester.id, row.id, homeroom);
    if (!view.formal_photo) await MidSemesterPhotoService.uploadMain(KIND, klass.id, semester.id, row.id, ReportPhotoSlot.FORMAL, await labelledPhoto(`${row.nick_name} formal`, 30 + studentIndex * 25), homeroom);
    if (!view.main_photo) await MidSemesterPhotoService.uploadMain(KIND, klass.id, semester.id, row.id, ReportPhotoSlot.SIGNATURE, await labelledPhoto(`${row.nick_name} signature`, 200 + studentIndex * 25), homeroom);
    if (![indra, kirana, student("Jihan Lestari")].includes(row)) continue;
    const activities = view.pillars.flatMap((group) => group.activities);
    let left = LIMITS.MID_GALLERY_PHOTOS_MAX - activities.reduce((sum, item) => sum + item.photos.length, 0);
    for (const [index, activity] of ACTIVITIES.entries()) {
      const item = activities.find((other) => other.subject.name === activity.name)!;
      if (left <= 0 || item.photos.length > 0) continue;
      await MidSemesterPhotoService.upload(KIND, klass.id, semester.id, row.id, item.subject.id, await labelledPhoto(`${row.nick_name} ${activity.name}`, (studentIndex * 90 + index * 25) % 360), writers.get(activity.writer)!);
      left -= 1;
    }
  }

  // Days away of Indra and of Kirana in the first half of the semester: three sick, one with permission, one without.
  const days: [string, AttendanceStatus][] = [
    ["2026-07-14", AttendanceStatus.SICK],
    ["2026-07-15", AttendanceStatus.SICK],
    ["2026-08-11", AttendanceStatus.SICK],
    ["2026-08-25", AttendanceStatus.EXCUSED_ABSENCE],
    ["2026-09-08", AttendanceStatus.UNEXCUSED_ABSENCE],
  ];
  for (const away of [indra, kirana]) {
    for (const [day, status] of days) {
      const date = new Date(`${day}T00:00:00Z`);
      await prismaClient.attendanceRecord.upsert({
        where: { student_id_class_id_date: { student_id: away.id, class_id: klass.id, date } },
        update: { status },
        create: { student_id: away.id, class_id: klass.id, date, status, notes: "UAT sample", recorded_by_id: homeroom.user.id },
      });
    }
  }

  // Two interventions of Indra and of Kirana, which the MTSS pages of the report show: Mathematics (started by the coordinator, as the Mathematics rule asks) with a number to
  // reach, and SEL (started by the homeroom teacher) with a level to hold.
  const CLEAR = { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false, pathway_reference: null };
  const strategyFor = async (areaId: string) => (await prismaClient.mtssStrategy.findFirst({ where: { is_active: true, tiers: { has: MtssTier.TIER_2 }, focus_areas: { some: { focus_area_id: areaId } } }, select: { id: true } }))?.id;
  const specs = [
    { area: "Mathematics", by: "koordinator-se", goal: "Computation Accuracy", baseline_value: 55, target_value: 80, baseline_signal: null, criterion: MtssCriterion.TARGET_TWICE_IN_ROW },
    { area: "SEL", by: "wali-kelas", goal: "Self-Regulation", baseline_value: null, target_value: null, baseline_signal: MtssSignal.EMERGING, criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW },
  ] as const;
  const started: string[] = [];
  for (const spec of specs.flatMap((item) => [indra, kirana].map((who) => ({ ...item, who })))) {
    const area = await prismaClient.mtssFocusArea.findFirstOrThrow({ where: { name: spec.area }, select: { id: true } });
    const goal = await prismaClient.mtssGoalTemplate.findFirstOrThrow({ where: { focus_area_id: area.id, title: spec.goal }, select: { id: true } });
    const running = await prismaClient.mtssIntervention.count({ where: { student_id: spec.who.id, focus_area_id: area.id, status: { in: ["ACTIVE", "PAUSED"] } } });
    if (running > 0) continue;
    const strategy = await strategyFor(area.id);
    await MtssInterventionService.create(
      { student_id: spec.who.id, focus_area_id: area.id, tier: MtssTier.TIER_2, goal_template_id: goal.id, baseline_value: spec.baseline_value, target_value: spec.target_value, baseline_signal: spec.baseline_signal, criterion: spec.criterion, duration_weeks: 8, frequency: MtssFrequency.WEEKLY, custom_schedule: false, started_on: null, strategy_ids: strategy ? [strategy] : [], safety: CLEAR },
      spec.by === "wali-kelas" ? homeroom : await principal(spec.by),
    );
    started.push(`${spec.who.nick_name}: ${spec.area}`);
  }

  // The narrative goes through its phases, and the last approval puts it into the report of every student and schedules it.
  if (approve) {
    if (open) await sendNarrative(target, homeroom);
    await approveNarrative(target, coordinator, principal);
    const current = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);
    if (process.argv.includes("--send") && current.delivery?.state !== "SENT") await ClassReportPublicationService.issueReport(report.id, (await principal("kepala-sekolah")).user.id, current.version);
  }
  const { status } = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);

  await redis.flushdb();
  const link = (row: { id: string }) => `http://localhost:5181/classes/${klass.id}/${WHOLE ? "semester" : "mid-semester"}/students/${row.id}?semester=${semester.id}`;
  console.log(JSON.stringify({ status, class: klass.id, semester: semester.id, written, interventions_started: started, complete: { name: indra.full_name, report: link(indra), preview: link(indra).replace("?semester", "/sheet?semester") } }, null, 2));
} catch (error) {
  console.error(`UAT mid report failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
  redis.disconnect();
}
process.exit(exitCode);
