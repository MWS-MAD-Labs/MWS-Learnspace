
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { env } from "../lib/env";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { PcMentorMonthlyResponse, PcMentorPeriodResponse, PcMentorStudentsResponse } from "../model/pc-mentor-model";
import type { MidStudentReportResponse } from "../model/mid-semester-report-model";
import type { StudentReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { PcSyncService } from "../service/pc-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralPcMentor, centralPcPlacement, centralPcRoom } from "./pc-fixtures";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("pcm-homeroom");
const danceTeacher = people.create("pcm-dance");
const mentor = people.create("pcm-mentor");
const reader = people.create("pcm-reader");
const stranger = people.create("pcm-stranger");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MENTOR = [...WRITER, Permission.PC_MENTOR];
const MONTH = "2026-09";
const TEXTS = { accomplishments: "Moves well.", areas_of_growth: "Keeps the tempo.", classroom_support: "Cues.", parental_support: "Practise.", closing: "Keep going!" };

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
async function call<T>(method: "GET" | "PUT", url: string, person: TestPerson, body?: unknown, permissions: Permission[] = MENTOR) {
  const cookie = await signIn(person, permissions);
  const res = await web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let semester = "";
let ana = "";
let budi = "";
let dance = "";
let math = "";

describe("the mentor of a PC room writes the Passion part", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    const placed = (name: string, pillar: string) => ({ subject: testSubject(name), subject_id: centralId(`pcm-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "pcm-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Dance", "PASSION"), workforce_member: memberFor(danceTeacher.email, "pcm-dance", danceTeacher.sub) }),
      centralAssignment("1a", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(homeroom.email, "pcm-homeroom", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
    dance = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Dance") } })).id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;

    // Ana is placed in a room the mentor looks after; Budi is in no room.
    FakeCentral.pc(
      [centralPcRoom("pcm", { mentors: [centralPcMentor("pcm-mentor", { workforce_member: memberFor(mentor.email, "pcm-mentor", mentor.sub) }), centralPcMentor("pcm-reader", { workforce_member: memberFor(reader.email, "pcm-reader", reader.sub) })] })],
      [centralPcPlacement("ana", "pcm")],
    );
    await PcSyncService.syncPc();
    // Both reports are opened by the homeroom teacher, as a class does.
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, homeroom);
    await call("GET", `/api/classes/${classId}/monthly-reports/${MONTH}`, homeroom);
  });

  afterAll(async () => {
    FakeCentral.resetPc();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const period = (id: string, person: TestPerson = mentor) => call<PcMentorPeriodResponse>("GET", `/api/pc-mentor/students/${id}/mid-semester/${semester}`, person);
  const savePeriod = (id: string, subject: string, person: TestPerson, version = 0) =>
    call<PcMentorPeriodResponse>("PUT", `/api/pc-mentor/students/${id}/mid-semester/${semester}/activities/${subject}`, person, { expected_version: version, ...TEXTS });
  const monthly = (id: string, person: TestPerson = mentor) => call<PcMentorMonthlyResponse>("GET", `/api/pc-mentor/students/${id}/monthly/${MONTH}`, person);
  const saveMonthly = (id: string, subject: string, person: TestPerson, version = 0) =>
    call<PcMentorMonthlyResponse>("PUT", `/api/pc-mentor/students/${id}/monthly/${MONTH}/subjects/${subject}`, person, { expected_version: version, highlight: "Led the warm-up.", levels: {} });

  it("lists the rooms of the mentor with the students placed in them, and nobody else's", async () => {
    const res = await call<PcMentorStudentsResponse>("GET", "/api/pc-mentor/students", mentor);

    expect(res.body.data!.rooms.map((room) => [room.name, room.students.map((student) => [student.full_name, student.class.name])])).toEqual([["Basketball pcm", [["Ana Lestari", "Class 1a"]]]]);
    expect((await call<PcMentorStudentsResponse>("GET", "/api/pc-mentor/students", stranger)).body.data!.rooms).toEqual([]);
    // Each student comes with the reports of the class that exist, to open one.
    const reports = res.body.data!.rooms[0]!.students[0]!.reports;
    expect(reports.find((report) => report.kind === "MONTHLY")).toMatchObject({ key: MONTH, label: null });
    expect(reports.find((report) => report.kind === "MID_SEMESTER")).toMatchObject({ key: semester });
  });

  it("shows the mentor only the Passion activities of the student, and lets the mentor write them in the Mid Semester report", async () => {
    const before = (await period(ana)).body.data!;
    expect(before.activities.map((activity) => activity.subject.name)).toEqual([testSubject("Dance")]);
    expect(before.can_write).toBe(true);

    const saved = await savePeriod(ana, dance, mentor);
    expect(saved.status).toBe(200);
    expect(saved.body.data!.activities[0]).toMatchObject({ accomplishments: "Moves well.", version: 1 });
    expect((await savePeriod(ana, dance, mentor, 0)).status).toBe(409);
  });

  it("keeps the Gallery of a Passion activity for the mentor, and not for the teacher of the class or for another subject", async () => {
    const root = `/api/pc-mentor/students/${ana}/mid-semester/${semester}/activities`;
    const send = async (url: string, person: TestPerson, permissions: Permission[]) => {
      const form = new FormData();
      form.set("file", new File([(await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer()) as BlobPart], "g.jpg", { type: "image/jpeg" }));
      FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
      const res = await web.request(url, { method: "POST", headers: { cookie: await hubCookie(person), origin: env.APP_BASE_URL }, body: form });
      return { status: res.status, body: (await res.json()) as { data?: PcMentorPeriodResponse } };
    };
    const added = await send(`${root}/${dance}/photos`, mentor, MENTOR);
    expect(added.status).toBe(201);
    const photo = added.body.data!.activities[0]!.photos[0]!;
    expect((await web.request(`${root}/${dance}/photos/${photo.id}`, { headers: { cookie: await signIn(mentor, MENTOR) } })).status).toBe(200);
    expect((await send(`${root}/${math}/photos`, mentor, MENTOR)).status).toBe(403);
    expect((await send(`${root}/${dance}/photos`, reader, [Permission.REPORT_READ, Permission.PC_MENTOR])).status).toBe(403);
    // The teacher of the class no longer adds to a Passion Gallery.
    const asTeacher = await send(`/api/classes/${classId}/mid-semester-reports/${semester}/students/${ana}/activities/${dance}/photos`, danceTeacher, WRITER);
    expect(asTeacher.status).toBe(403);
    const removed = await web.request(`${root}/${dance}/photos/${photo.id}`, { method: "DELETE", headers: { cookie: await signIn(mentor, MENTOR), origin: env.APP_BASE_URL } });
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as { data: PcMentorPeriodResponse }).data.activities[0]!.photos).toHaveLength(0);
  });

  it("does not let the mentor write what is not Passion, a student of no room of theirs, or anything without the permission", async () => {
    expect((await savePeriod(ana, math, mentor)).status).toBe(403);
    expect((await period(budi)).status).toBe(403);
    expect((await savePeriod(budi, dance, mentor)).status).toBe(403);
    expect((await period(ana, stranger)).status).toBe(403);
    expect((await call("PUT", `/api/pc-mentor/students/${ana}/mid-semester/${semester}/activities/${dance}`, reader, { expected_version: 1, ...TEXTS }, [Permission.REPORT_READ, Permission.PC_MENTOR])).status).toBe(403);
    expect((await call("GET", "/api/pc-mentor/students", danceTeacher, undefined, WRITER)).status).toBe(403);
  });

  it("takes Passion away from the teachers of the class, and leaves them the rest", async () => {
    const asDanceTeacher = await call<MidStudentReportResponse>("GET", `/api/classes/${classId}/mid-semester-reports/${semester}/students/${ana}`, danceTeacher, undefined, WRITER);
    const activity = asDanceTeacher.body.data!.pillars.flatMap((group) => group.activities).find((item) => item.subject.name === testSubject("Dance"))!;
    expect(activity.can_write).toBe(false);
    expect(activity.accomplishments).toBe("Moves well.");
    const attempt = await call("PUT", `/api/classes/${classId}/mid-semester-reports/${semester}/students/${ana}/activities/${dance}`, danceTeacher, { expected_version: 1, ...TEXTS }, WRITER);
    expect(attempt.status).toBe(403);
    const math_ = await call("PUT", `/api/classes/${classId}/mid-semester-reports/${semester}/students/${ana}/activities/${math}`, homeroom, { expected_version: 0, accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "" }, WRITER);
    expect(math_.status).toBe(200);
  });

  it("does the same in the monthly report: the mentor writes Passion, the teacher of the class does not", async () => {
    const before = (await monthly(ana)).body.data!;
    expect(before.subjects.map((subject) => subject.subject.name)).toEqual([testSubject("Dance")]);

    const saved = await saveMonthly(ana, dance, mentor);
    expect(saved.status).toBe(200);
    expect(saved.body.data!.subjects[0]).toMatchObject({ highlight: "Led the warm-up.", version: 1 });
    expect((await saveMonthly(ana, math, mentor)).status).toBe(403);
    expect((await monthly(budi)).status).toBe(403);

    const asTeacher = await call<StudentReportResponse>("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${ana}`, danceTeacher, undefined, WRITER);
    expect(asTeacher.body.data!.subjects.find((subject) => subject.subject.id === dance)).toMatchObject({ can_write: false, highlight: "Led the warm-up." });
    expect((await call("PUT", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${ana}/subjects/${dance}`, danceTeacher, { expected_version: 1, highlight: "x", levels: {} }, WRITER)).status).toBe(403);
  });
});
