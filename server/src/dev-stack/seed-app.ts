import type { HubSessionClaims } from "mws-central-auth/server";
import { AttendanceStatus, Weekday } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { AttendanceCorrectionService } from "../service/attendance-correction-service";
import { AttendanceService } from "../service/attendance-service";
import { FedcObservationService } from "../service/fedc-observation-service";
import { IepService } from "../service/iep-service";
import { seedIep } from "./seed-iep";
import { HolidayService } from "../service/holiday-service";
import { ObservationAssignmentService } from "../service/observation-assignment-service";
import { ObservationDefinitionService } from "../service/observation-definition-service";
import { SchoolHourService } from "../service/school-hour-service";
import { UserService } from "../service/user-service";
import { addDays, schoolDaysBetween } from "../utils/date";
import { actorById, type DevActor } from "./actors";
import { UNITS, type DevWorld } from "./world";

const HISTORY_DAYS = 10;
const WEEKDAYS = [Weekday.MONDAY, Weekday.TUESDAY, Weekday.WEDNESDAY, Weekday.THURSDAY, Weekday.FRIDAY];

const SAMPLE_INSTRUMENT = {
  milestones: [
    {
      id: 1,
      title: "Regulation and Shared Attention",
      items: [
        { id: "m1-1", number: "1.1", text: "Looks at the person who is speaking" },
        { id: "m1-2", number: "1.2", text: "Stays calm during a short activity" },
      ],
    },
    {
      id: 2,
      title: "Engagement",
      items: [
        { id: "m2-1", number: "2.1", text: "Smiles or responds when greeted" },
        { id: "m2-2", number: "2.2", text: "Shows interest in a shared toy" },
      ],
    },
  ],
};

type Principals = Map<string, AuthPrincipal>;

// A person signed in as a UAT actor would be, built without a Hub cookie: the services only read the user and the person id.
async function principalOf(actor: DevActor, unitCentralId: string): Promise<AuthPrincipal> {
  const user = await UserService.upsertFromHub({
    personId: actor.personId,
    email: actor.email,
    fullName: actor.name,
    role: actor.role,
    permissions: [...actor.permissions],
    entitlementVersion: 1,
    unitCentralId,
  });
  const claims = { iss: "mws-hub", aud: "mws-apps", sub: actor.personId, email: actor.email, source: "employee", tags: [], sid: `seed-${actor.id}`, jti: `seed-${actor.id}`, iat: 0, exp: 0 } satisfies HubSessionClaims;
  return { user, claims };
}

// Learnspace's own data starts empty, so a seed that is run again begins by clearing it. It only touches what the app owns.
async function clearAppData() {
  await prismaClient.observationChange.deleteMany();
  await prismaClient.fedcObservation.deleteMany();
  await prismaClient.observationAssignment.deleteMany();
  await prismaClient.observationDefinition.deleteMany();
  await prismaClient.iepReportPublication.deleteMany();
  await prismaClient.iepReport.deleteMany();
  await prismaClient.iepWeeklyEvidence.deleteMany();
  await prismaClient.iepChange.deleteMany();
  await prismaClient.iepPlan.deleteMany();
  await prismaClient.attendanceCorrectionRequest.deleteMany();
  await prismaClient.attendanceChange.deleteMany();
  await prismaClient.attendanceRecord.deleteMany();
  await prismaClient.schoolHour.deleteMany();
  await prismaClient.schoolHoliday.deleteMany();
  await prismaClient.guardianAccessPeriod.deleteMany();
}

// A small, repeatable spread of statuses: most come, a few do not. The same student on the same day gets the same status every run.
function statusOn(studentIndex: number, dayIndex: number): { status: AttendanceStatus; minutes_late: number | null; notes: string | null } {
  const roll = (studentIndex * 7 + dayIndex * 13) % 50;
  if (roll === 0) return { status: AttendanceStatus.SICK, minutes_late: null, notes: "Fever" };
  if (roll === 1 || roll === 26) return { status: AttendanceStatus.LATE, minutes_late: 10 + (roll % 20), notes: "Traffic" };
  if (roll === 2) return { status: AttendanceStatus.EXCUSED_ABSENCE, minutes_late: null, notes: "Family event" };
  if (roll === 3) return { status: AttendanceStatus.UNEXCUSED_ABSENCE, minutes_late: null, notes: null };
  return { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null };
}

type Seeded = { holidays: number; schoolHours: number; instruments: number; observations: number; attendanceDays: number; records: number; evidenceWeeks: number; reports: number; guardianLogins: GuardianLogin[] };

// Who can sign in to the guardian portal and see what was shared: the guardians of the student with the shared report.
type GuardianLogin = { student: string; guardian: string; email: string };

export async function seedApp(world: DevWorld): Promise<Seeded> {
  const today = world.today();
  if ((await prismaClient.class.count({ where: { central_id: { startsWith: "dev-class-" } } })) === 0) {
    throw new Error("Learnspace has no classes from the dev stack yet. Run the sync first: bun run uat:sync");
  }
  await clearAppData();

  const unitCentralId = new Map(UNITS.map((unit) => [unit.key, unit.id]));
  const principals: Principals = new Map();
  const needed = new Set([...world.data.classes.map((klass) => klass.homeroomId), "admin-absensi", "koordinator-se", "guru-se", "guru-se-dua", "super-admin", "wali-kelas", "kepala-sekolah"]);
  for (const id of needed) {
    const actor = actorById(id)!;
    principals.set(id, await principalOf(actor, unitCentralId.get(actor.unit)!));
  }
  const who = (id: string) => principals.get(id)!;
  const seeded: Seeded = { holidays: 0, schoolHours: 0, instruments: 0, observations: 0, attendanceDays: 0, records: 0, evidenceWeeks: 0, reports: 0, guardianLogins: [] };

  // ---- School hours: kindergarten goes home at noon, elementary at three, and a dated schedule replaces it next month.
  const units = new Map((await prismaClient.unit.findMany({ where: { central_id: { in: UNITS.map((unit) => unit.id) } } })).map((unit) => [unit.central_id, unit.id]));
  const hours: { unit: string; name: string; start: string; end: string }[] = [
    { unit: "dev-unit-kindergarten", name: "Regular", start: "07:30", end: "12:00" },
    { unit: "dev-unit-elementary", name: "Regular", start: "07:00", end: "15:00" },
    { unit: "dev-unit-junior-high", name: "Regular", start: "07:00", end: "14:30" },
  ];
  for (const hour of hours) {
    await SchoolHourService.create({ unit_id: units.get(hour.unit)!, name: hour.name, start_time: hour.start, end_time: hour.end, days: WEEKDAYS, start_date: null, end_date: null }, who("admin-absensi"));
    seeded.schoolHours += 1;
  }
  const nextMonth = `${addDays(today, 31).slice(0, 7)}-01`;
  await SchoolHourService.create(
    { unit_id: units.get("dev-unit-elementary")!, name: "Ramadan Hours", start_time: "08:00", end_time: "13:00", days: WEEKDAYS, start_date: nextMonth, end_date: addDays(nextMonth, 27) },
    who("admin-absensi"),
  );
  seeded.schoolHours += 1;

  // ---- Holidays: a short break next week and a single day after it, when the year still has room.
  const yearEnd = world.data.year.end_date;
  const nextMonday = addDays(today, 7 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  for (const holiday of [
    { name: "Cuti Bersama", start_date: nextMonday, end_date: addDays(nextMonday, 1) },
    { name: "Hari Libur Nasional", start_date: addDays(nextMonday, 9), end_date: addDays(nextMonday, 9) },
  ]) {
    if (holiday.end_date > yearEnd) continue;
    await HolidayService.create(holiday, who("admin-absensi"));
    seeded.holidays += 1;
  }

  // ---- The family portal opens for a week around today, so the reports that were shared can be read, and the notes they are
  // made of were due before it opened.
  await prismaClient.guardianAccessPeriod.create({
    data: {
      name: "Laporan bulan ini",
      opens_on: new Date(`${addDays(today, -1)}T00:00:00.000Z`),
      closes_on: new Date(`${addDays(today, 5)}T00:00:00.000Z`),
      fill_deadline: new Date(`${addDays(today, -3)}T00:00:00.000Z`),
      covers_from: new Date(`${addDays(today, -35)}T00:00:00.000Z`),
      covers_to: new Date(`${addDays(today, -4)}T00:00:00.000Z`),
      created_by_id: who("admin-absensi").user.id,
    },
  });

  // ---- Attendance: ten school days of history for every class, today for most of them.
  const holidayRanges = await HolidayService.rangesBetween(addDays(today, -40), today);
  const days = schoolDaysBetween(addDays(today, -40), today, holidayRanges).slice(-HISTORY_DAYS);
  const dayList = days.filter((day) => day >= world.data.year.start_date);
  const latest = dayList.at(-1);
  const classes = await prismaClient.class.findMany({ where: { central_id: { startsWith: "dev-class-" } }, include: { students: { where: { is_active: true }, orderBy: { central_id: "asc" } } } });
  for (const klass of world.data.classes) {
    const row = classes.find((item) => item.central_id === klass.class_id);
    if (!row) continue;
    const teacher = who(klass.homeroomId);
    for (const [dayIndex, date] of dayList.entries()) {
      // Grade 1 Beta has not taken attendance today, and Grade 7 Alpha only for half of its students.
      const isLatest = date === latest;
      if (isLatest && klass.key === "g1-beta") continue;
      const students = isLatest && klass.key === "g7-alpha" ? row.students.slice(0, Math.ceil(row.students.length / 2)) : row.students;
      if (students.length === 0) continue;
      const version = (await AttendanceService.getDay(row.id, date, teacher)).version;
      const records = students.map((student, studentIndex) => ({ student_id: student.id, ...statusOn(studentIndex, dayIndex) }));
      await AttendanceService.save(row.id, { date, expected_version: version, records }, teacher);
      seeded.attendanceDays += 1;
      seeded.records += records.length;
    }
  }

  // Three correction requests on Grade 1 Alpha: one approved, one rejected, one still waiting. A record is only
  // changed by an approval, so the history and the Audit Log carry the requester and the approver.
  const alpha = classes.find((item) => item.central_id === "dev-class-g1-alpha");
  if (alpha) {
    const homeroom = who("wali-kelas");
    const approver = who("kepala-sekolah");
    const request = async (studentIndex: number, dayIndex: number, status: AttendanceStatus, notes: string | null, reason: string) => {
      const student = alpha.students[studentIndex];
      const date = dayList.at(dayIndex);
      if (!student || !date) return null;
      return AttendanceCorrectionService.request(alpha.id, { date, student_id: student.id, status, minutes_late: null, notes, reason }, homeroom);
    };
    const approved = await request(3, -2, AttendanceStatus.SICK, "Doctor's note", "Parent sent a doctor's note");
    if (approved) await AttendanceCorrectionService.approve(approved.id, "Seen the note", approver);
    const rejected = await request(4, -3, AttendanceStatus.UNEXCUSED_ABSENCE, null, "Marked present by mistake");
    if (rejected) await AttendanceCorrectionService.reject(rejected.id, "The student was in class that day", approver);
    await request(5, -4, AttendanceStatus.EXCUSED_ABSENCE, "Family event", "Parent called after the day");
  }

  // ---- Observations: one finished and read, one draft, one cancelled and then assigned again, one waiting.
  const coordinator = who("koordinator-se");
  const definition = await ObservationDefinitionService.create({ key: "fedc-sample", type: "FEDC", title: "FEDC Sample", body: SAMPLE_INSTRUMENT }, coordinator);
  await ObservationDefinitionService.publish(definition.id);
  seeded.instruments += 1;

  const supported = await prismaClient.studentSupport.findMany({ include: { student: true }, orderBy: [{ member_email: "asc" }, { student: { central_id: "asc" } }] });
  const ofTeacher = (email: string) => supported.filter((support) => support.member_email === email).map((support) => support.student);
  const [first, second] = ofTeacher("guru-se@dev.local");
  const [third] = ofTeacher("guru-se-dua@dev.local");
  const due = addDays(today, 14);
  const assign = (studentId: string, actorId: string) =>
    ObservationAssignmentService.assign({ student_id: studentId, definition_id: definition.id, assigned_to_person_id: actorById(actorId)!.personId, due_date: due, notes: null }, coordinator);

  if (first && second && third) {
    const answers = (rating: "ALWAYS" | "SOMETIMES" | "NEVER") => SAMPLE_INSTRUMENT.milestones.flatMap((milestone) => milestone.items.map((item) => ({ item_id: item.id, rating })));
    const finished = await assign(first.id, "guru-se");
    await FedcObservationService.complete(finished.id, { expected_version: 0, observation_date: today, notes: "Calm today", responses: answers("SOMETIMES") }, who("guru-se"));
    // Someone other than the teacher reads the answers, which the Observation Log records.
    await ObservationAssignmentService.get(finished.id, coordinator);
    await ObservationAssignmentService.get(finished.id, who("super-admin"));

    const draft = await assign(second.id, "guru-se");
    await FedcObservationService.saveDraft(draft.id, { expected_version: 0, observation_date: today, notes: null, responses: answers("ALWAYS").slice(0, 2) }, who("guru-se"));
    // A draft that is past its due date, so the coordinator's summary has something late (the API refuses a past due date).
    await prismaClient.observationAssignment.update({ where: { id: draft.id }, data: { due_date: new Date(`${addDays(today, -2)}T00:00:00.000Z`) } });

    const cancelled = await assign(third.id, "guru-se-dua");
    await ObservationAssignmentService.cancel(cancelled.id, { reason: "Assigned by mistake" }, coordinator);
    await assign(third.id, "guru-se-dua");
    seeded.observations += 4;

    // ---- IEP starts empty so the flow can be walked from "No Plan". UAT_IEP=sample fills one student with goals, a ready plan,
    // five weeks of evidence and reports at different review stages, and a second one with a goal nobody is responsible for.
    if (process.env.UAT_IEP === "sample") {
      const teacher = who("guru-se");
      const goal = (text: string, owners: string[]) => ({
        goal_text: text,
        strategy_support: "Visual cues and a short routine every day",
        success_criteria: "Does it without a reminder on four days out of five",
        effective_from: addDays(today, -45),
        effective_to: addDays(today, 90),
        owner_person_ids: owners,
      });
      const owner = [actorById("guru-se")!.personId];
      await IepService.addGoal(first.id, goal("Greets a classmate by name", owner), teacher);
      await IepService.addGoal(first.id, goal("Asks for a break with a card", owner), teacher);
      await IepService.setReadiness(first.id, { expected_version: 2, readiness: "READY" }, coordinator);
      await IepService.addGoal(second.id, goal("Stays seated during a short activity", []), teacher);
      const iep = await seedIep({ today, studentId: first.id, teacher, coordinator });
      seeded.evidenceWeeks += iep.evidenceWeeks;
      seeded.reports += iep.reports;
    }
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: first.id, is_active: true }, include: { student: { select: { full_name: true } } }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }] });
    seeded.guardianLogins = guardians.map((guardian) => ({ student: guardian.student.full_name, guardian: guardian.full_name, email: guardian.email }));
  }

  return seeded;
}
