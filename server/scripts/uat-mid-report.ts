import sharp from "sharp";
import { AttendanceStatus, ReportPhotoSlot, MtssCriterion, MtssFrequency, MtssSignal, MtssTier } from "../src/generated/prisma/client";
import { actorById } from "../src/dev-stack/actors";
import { principalOf } from "../src/dev-stack/seed-app";
import { UNITS } from "../src/dev-stack/world";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";
import { MidSemesterPhotoService } from "../src/service/mid-semester-photo-service";
import { SCHOOL_TIME_ZONE } from "../src/constants/attendance";
import { ClassReportPublicationService } from "../src/service/class-report-publication-service";
import { ClassReportDeliveryService } from "../src/service/class-report-delivery-service";
import { MidSemesterReportService } from "../src/service/mid-semester-report-service";
import { MtssInterventionService } from "../src/service/mtss-intervention-service";
import { todayIn } from "../src/utils/date";

// Fills the Mid Semester report of Grade 1 Alpha in the UAT for Semester 1, so every part of it can be looked at in the app:
//   Indra Santoso     complete: the five texts and the closing of every activity, a gallery of 1 to 4 photos for each, the main photo, two MTSS
//                     interventions, and days away in the first half of the semester.
//   Jihan Lestari     all but one activity (Mindfulness), with photos.
//   Kirana, Lukman    one or two activities only. The others have nothing written.
// The report stays a draft, so it can still be written. It refuses any database that is not for UAT.
//   bun run uat:mid-report            fills what is not written yet
//   bun run uat:mid-report --reset    takes the Mid Semester report of the class away and writes it again
//   bun run uat:mid-report --approve  also writes the texts of every other student, and marks the report approved, as its narrative would be,
//                                     so it is scheduled for the guardians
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
const PHOTOS = [3, 2, 4, 1, 2, 3];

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

// A picture of the size a camera gives, a colour and a label, so the photos can be told apart.
async function picture(label: string, hue: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1500"><rect width="2000" height="1500" fill="hsl(${hue},45%,62%)"/><text x="1000" y="800" font-size="110" text-anchor="middle" fill="white" font-family="sans-serif">${label}</text></svg>`;
  return new File([new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer())], `${label}.jpg`, { type: "image/jpeg" });
}

let exitCode = 0;
try {
  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principal = async (id: string) => {
    const actor = actorById(id)!;
    return principalOf(actor, unitCentralId.get(actor.unit)!);
  };
  const klass = await prismaClient.class.findFirstOrThrow({ where: { name: { contains: "Alpha" }, grade: { name: "Grade 1" } }, select: { id: true } });
  const semester = await prismaClient.semester.findFirstOrThrow({ where: { position: 1, ...(KIND === "MID_SEMESTER" ? { half_end_date: { not: null } } : {}) }, orderBy: { start_date: "asc" }, select: { id: true, start_date: true, half_end_date: true } });
  if (process.argv.includes("--reset")) await prismaClient.classReport.deleteMany({ where: { class_id: klass.id, kind: KIND, semester_id: semester.id } });

  const homeroom = await principal("wali-kelas");
  const writers = new Map<string, Awaited<ReturnType<typeof principal>>>();
  for (const activity of ACTIVITIES) writers.set(activity.writer, await principal(activity.writer));

  // The Learning Focus of each activity, by the one who writes it.
  let report = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);
  const subjectIds = new Map<string, string>();
  for (const activity of ACTIVITIES) {
    const row = report.pillars.flatMap((group) => group.activities).find((item) => item.subject.name === activity.name);
    if (!row) throw new Error(`${activity.name} is not an activity of the class: is it under a pillar? Run bun run uat:sync`);
    subjectIds.set(activity.name, row.subject.id);
    report = await MidSemesterReportService.saveFocus(KIND, klass.id, semester.id, row.subject.id, { expected_version: row.version, learning_focus: `${WHOLE ? "Throughout the semester" : "Up until mid-semester"}, students have been exploring ${activity.topic}. They practised ${activity.skill} through guided tasks, small group work and short projects, and explained their choices to classmates.` }, writers.get(activity.writer)!);
  }

  const students = await prismaClient.student.findMany({ where: { class_id: klass.id, is_active: true }, orderBy: { full_name: "asc" }, select: { id: true, full_name: true, nick_name: true } });
  const named = (full: string) => students.find((student) => student.full_name === full)!;
  const plan = [
    { student: named("Indra Santoso"), activities: ACTIVITIES.map((activity) => activity.name) },
    { student: named("Jihan Lestari"), activities: ["Math", "English", "Bahasa Indonesia"] },
    // Kirana is the student of the full UAT (see uat:full-student): every activity, with photos.
    { student: named("Kirana Kusuma"), activities: ACTIVITIES.map((activity) => activity.name) },
    { student: named("Lukman Saputra"), activities: ["Math"] },
  ];
  const done: Record<string, string[]> = {};
  for (const [studentIndex, row] of plan.entries()) {
    for (const [activityIndex, activityName] of row.activities.entries()) {
      const activity = ACTIVITIES.find((item) => item.name === activityName)!;
      const writer = writers.get(activity.writer)!;
      const subjectId = subjectIds.get(activityName)!;
      const current = (await MidSemesterReportService.student(KIND, klass.id, semester.id, row.student.id, writer)).pillars.flatMap((group) => group.activities).find((item) => item.subject.id === subjectId)!;
      if (current.accomplishments.trim() === "") await MidSemesterReportService.saveStudent(KIND, klass.id, semester.id, row.student.id, subjectId, { expected_version: current.version, ...texts(row.student.nick_name, activity) }, writer);
      // The gallery: the students with the most written have the photos.
      if (studentIndex < 3 && current.photos.length === 0) {
        for (let number = 1; number <= PHOTOS[activityIndex % PHOTOS.length]!; number += 1) await MidSemesterPhotoService.upload(KIND, klass.id, semester.id, row.student.id, subjectId, await picture(`${row.student.nick_name} ${activityName} ${number}`, (studentIndex * 90 + activityIndex * 60 + number * 25) % 360), writer);
      }
      (done[row.student.full_name] ??= []).push(activityName);
    }
  }

  // The formal and the signature photo of Indra and Jihan, by the homeroom teacher.
  for (const [index, student] of [named("Indra Santoso"), named("Jihan Lestari"), named("Kirana Kusuma")].entries()) {
    const view = await MidSemesterReportService.student(KIND, klass.id, semester.id, student.id, homeroom);
    if (!view.formal_photo) await MidSemesterPhotoService.uploadMain(KIND, klass.id, semester.id, student.id, ReportPhotoSlot.FORMAL, await picture(`${student.nick_name} formal`, 30 + index * 80), homeroom);
    if (!view.main_photo) await MidSemesterPhotoService.uploadMain(KIND, klass.id, semester.id, student.id, ReportPhotoSlot.SIGNATURE, await picture(`${student.nick_name} signature`, 200 + index * 80), homeroom);
  }

  // Days away of Indra and of Kirana in the first half of the semester: three sick, one with permission, one without.
  const indra = named("Indra Santoso");
  const kirana = named("Kirana Kusuma");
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

  // The rest of the class is filled with short texts, and the report goes through the review to the guardians.
  let approved = false;
  if (process.argv.includes("--approve")) {
    for (const student of students) {
      for (const activity of ACTIVITIES) {
        const writer = writers.get(activity.writer)!;
        const subjectId = subjectIds.get(activity.name)!;
        const current = (await MidSemesterReportService.student(KIND, klass.id, semester.id, student.id, writer)).pillars.flatMap((group) => group.activities).find((item) => item.subject.id === subjectId)!;
        if (current.accomplishments.trim() === "") await MidSemesterReportService.saveStudent(KIND, klass.id, semester.id, student.id, subjectId, { expected_version: current.version, ...texts(student.nick_name, activity) }, writer);
      }
    }
    const director = await principal("kepala-sekolah");
    let current = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);
    // Approved as its narrative would approve it: the report is scheduled for the day its period ends, with the decision in the trail.
    if (current.status !== "APPROVED") {
      await prismaClient.classReport.update({ where: { id: current.id }, data: { status: "APPROVED", version: { increment: 1 }, ...ClassReportDeliveryService.scheduledOn(current.semester.period_end, todayIn(SCHOOL_TIME_ZONE)) } });
      await prismaClient.classReportReview.create({ data: { report_id: current.id, decision: "DIRECTOR_APPROVED", comment: "", report_version: current.version + 1, actor_id: director.user.id } });
      current = await MidSemesterReportService.get(KIND, klass.id, semester.id, homeroom);
    }
    approved = current.status === "APPROVED";
    if (approved && process.argv.includes("--send") && current.delivery?.state !== "SENT") await ClassReportPublicationService.issueReport(current.id, director.user.id, current.version);
  }

  await redis.flushdb();
  const link = (student: { id: string }) => `http://localhost:5181/classes/${klass.id}/mid-semester/students/${student.id}?semester=${semester.id}`;
  console.log(JSON.stringify({ approved, class: klass.id, semester: semester.id, written: done, interventions_started: started, complete: { name: indra.full_name, report: link(indra), preview: link(indra).replace("?semester", "/sheet?semester") } }, null, 2));
} catch (error) {
  console.error(`UAT mid report failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
  redis.disconnect();
}
process.exit(exitCode);
