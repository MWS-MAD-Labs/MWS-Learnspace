import { seedFocus } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { ClassReportStatus } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { TeacherRole } from "../generated/prisma/client";
import { env } from "../lib/env";
import { prismaClient } from "../lib/prisma";
import type { MidOverviewResponse, MidSemesterReportResponse, MidSemesterSheetResponse, MidStudentReportResponse } from "../model/mid-semester-report-model";
import { CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("mid-homeroom");
const danceTeacher = people.create("mid-dance");
const mathTeacher = people.create("mid-math");
const coordinator = people.create("mid-coordinator");
const principal = people.create("mid-principal");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const COORDINATOR = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];
const TEXTS = { accomplishments: "Moves well.", areas_of_growth: "Keeps the tempo.", classroom_support: "Cues.", parental_support: "Practise.", closing: "Keep going!" };

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
async function call<T>(method: "GET" | "PUT" | "POST" | "DELETE", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}
const picture = () => sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();

let classId = "";
let semester = "";
let ana = "";
let budi = "";
let dance = "";
let math = "";
let loose = "";
// The two reports of a semester are written, reviewed and shared the same way: every test below runs for each.
const KINDS = [
  { kind: "MID_SEMESTER", segment: "mid-semester-reports", end: "2026-09-30", endField: "half_end_date" },
  { kind: "SEMESTER", segment: "semester-reports", end: "2026-12-18", endField: "end_date" },
] as const;
let current: (typeof KINDS)[number] = KINDS[0];
const base = () => `/api/classes/${classId}/${current.segment}/${semester}`;
const report = async (person: TestPerson = homeroom, permissions: Permission[] = WRITER) => (await call<MidSemesterReportResponse>("GET", base(), await signIn(person, permissions))).body.data!;
const student = async (id: string, person: TestPerson = homeroom, permissions: Permission[] = WRITER) => (await call<MidStudentReportResponse>("GET", `${base()}/students/${id}`, await signIn(person, permissions))).body.data!;
// Seed what final Narrative approval writes into the report, then read the public contract.
const writeStudent = async (id: string, subject: string, _person: TestPerson, texts: Record<string, string>, _expected_version: number) => {
  const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: current.kind }, select: { id: true } });
  const studentReport = await prismaClient.studentReport.upsert({ where: { report_id_student_id: { report_id: report.id, student_id: id } }, create: { report_id: report.id, student_id: id, version: 0 }, update: {}, select: { id: true } });
  await prismaClient.studentReportSubject.upsert({
    where: { student_report_id_subject_id: { student_report_id: studentReport.id, subject_id: subject } },
    create: { student_report_id: studentReport.id, subject_id: subject, texts, version: 1 },
    update: { texts, version: { increment: 1 } },
  });
  return { status: 200, body: { data: await student(id) } };
};
const writeFocus = async (subject: string, _person: TestPerson, focus: string, _expected_version: number) => {
  await seedFocus(classId, subject, focus);
  return { status: 200, body: { data: await report() } };
};
const upload = async (id: string, subject: string, person: TestPerson) => {
  const form = new FormData();
  form.set("file", new File([(await picture()) as BlobPart], "gallery.jpg", { type: "image/jpeg" }));
  const res = await web.request(`${base()}/students/${id}/activities/${subject}/photos`, { method: "POST", headers: { cookie: await signIn(person), origin: env.APP_BASE_URL }, body: form });
  return { status: res.status, body: (await res.json()) as { data?: MidStudentReportResponse; errors?: string } };
};

describe.each(KINDS)("the $kind report of a class", (which) => {
  beforeAll(async () => {
    current = which;
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    const placed = (name: string, pillar: string | null) => ({ subject: testSubject(name), subject_id: centralId(`mid-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "mid-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Dance", "ARTISTIC_ABILITY"), workforce_member: memberFor(danceTeacher.email, "mid-dance", danceTeacher.sub) }),
      centralAssignment("1a", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(mathTeacher.email, "mid-math", mathTeacher.sub) }),
      // A subject without a pillar is still part of Narrative and the report.
      centralAssignment("1a", { ...placed("Loose", null), workforce_member: memberFor("loose@millennia21.id", "mid-loose") }),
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
    loose = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Loose") } })).id;
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    FakeCentral.resetHealth();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is made with every Central subject, grouped by pillar with ungrouped subjects last", async () => {
    const res = await report();

    expect(res.status).toBe(ClassReportStatus.DRAFT);
    expect(res.pillars.map((group) => [group.pillar, group.activities.map((activity) => activity.subject.name)])).toEqual([["ARTISTIC_ABILITY", [testSubject("Dance")]], ["INTELLECT", [testSubject("Math")]], [null, [testSubject("Loose")]]]);
    expect(res.pillars[0]!.activities[0]).toMatchObject({ learning_focus: "", version: 1, source: "SUBJECT_TEACHER", writers: [{ person_id: danceTeacher.sub }] });
    expect(res.semester).toMatchObject({ position: 1, period_end: current.end, kind: current.kind });
    expect(res.can_send).toBe(true);
    expect(res.can_submit).toBe(false);
  });

  it("keeps the monthly report apart: both live in the same class and month without meeting", async () => {
    const monthly = await call("GET", `/api/classes/${classId}/monthly-reports/2026-07`, await signIn(homeroom));
    expect(monthly.status).toBe(200);
    expect(await prismaClient.classReport.count({ where: { class_id: classId } })).toBe(2);
  });

  it("does not expose a direct focus writer outside Narrative", async () => {
    const before = (await report()).pillars[0]!.activities[0]!;
    expect((await call("PUT", `${base()}/activities/${dance}`, await signIn(danceTeacher), { expected_version: before.version, learning_focus: "x" })).status).toBe(404);
    const written = await writeFocus(dance, danceTeacher, "Basic steps.", before.version);
    expect(written.body.data!.pillars[0]!.activities[0]).toMatchObject({ learning_focus: "Basic steps." });
  });

  it("does not expose a direct student text writer outside Narrative", async () => {
    expect((await call("PUT", `${base()}/students/${ana}/activities/${dance}`, await signIn(danceTeacher), { expected_version: 0, ...TEXTS })).status).toBe(404);
    const first = await writeStudent(ana, dance, danceTeacher, TEXTS, 0);

    expect(first.status).toBe(200);
    const row = first.body.data!.pillars.flatMap((group) => group.activities).find((activity) => activity.subject.id === dance)!;
    expect(row).toMatchObject({ accomplishments: TEXTS.accomplishments });
    // Another activity is another row, and the teacher of one does not see the other as writable.
    const seen = await student(ana, danceTeacher);
    expect(seen.pillars.flatMap((group) => group.activities).map((activity) => [activity.subject.name, activity.can_write])).toEqual([[testSubject("Dance"), true], [testSubject("Math"), false], [testSubject("Loose"), false]]);
    expect(seen.class_label).toBe("Grade 1 Class 1a");
  });

  it("counts a student done in an activity only with the focus and the four texts, and the closing line is free", async () => {
    await writeStudent(budi, dance, danceTeacher, { ...TEXTS, closing: "" }, 0);
    const overview = (await call<MidOverviewResponse>("GET", `${base()}/overview`, await signIn(homeroom))).body.data!;

    expect(overview.activities.map((activity) => [activity.name, activity.pillar])).toEqual([[testSubject("Dance"), "ARTISTIC_ABILITY"], [testSubject("Loose"), null], [testSubject("Math"), "INTELLECT"]]);
    const by = Object.fromEntries(overview.students.map((row) => [row.full_name, row.activities]));
    expect(by["Ana Lestari"]).toEqual({ [dance]: "DONE", [loose]: "EMPTY", [math]: "EMPTY" });
    expect(overview.students.every((row) => typeof row.photos.formal === "boolean" && typeof row.photos.signature === "boolean" && typeof row.photos.gallery === "object")).toBe(true);
    expect(by["Budi Santoso"]![dance]).toBe("DONE");
    await writeStudent(budi, dance, danceTeacher, { ...TEXTS, parental_support: "" }, 1);
    const partial = (await call<MidOverviewResponse>("GET", `${base()}/overview`, await signIn(homeroom))).body.data!;
    expect(partial.students.find((row) => row.full_name === "Budi Santoso")!.activities[dance]).toBe("PARTIAL");
    await writeStudent(budi, dance, danceTeacher, TEXTS, 2);
  });

  it("keeps the photos of a student under their activity, written by the teacher of the activity, up to the most photos for the whole Gallery", async () => {
    expect((await upload(ana, dance, mathTeacher)).status).toBe(403);
    for (let count = 1; count < LIMITS.MID_GALLERY_PHOTOS_MAX; count += 1) {
      const added = await upload(ana, dance, danceTeacher);
      expect(added.status).toBe(201);
      expect(added.body.data!.pillars.flatMap((group) => group.activities).find((activity) => activity.subject.id === dance)!.photos).toHaveLength(count);
    }
    // The last place goes to another activity: the Gallery is one for the whole student.
    expect((await upload(ana, math, mathTeacher)).status).toBe(201);
    expect((await upload(ana, dance, danceTeacher)).status).toBe(409);
    expect((await upload(ana, math, mathTeacher)).status).toBe(409);
    const seen = await student(ana, danceTeacher);
    expect(seen.pillars.flatMap((group) => group.activities).map((activity) => activity.photos.length)).toEqual([LIMITS.MID_GALLERY_PHOTOS_MAX - 1, 1, 0]);

    const photo = seen.pillars[0]!.activities[0]!.photos[0]!;
    const shown = await web.request(`${base()}/students/${ana}/activities/${dance}/photos/${photo.id}`, { headers: { cookie: await signIn(homeroom) } });
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/webp");
    expect((await web.request(`${base()}/students/${ana}/activities/${math}/photos/${photo.id}`, { headers: { cookie: await signIn(homeroom) } })).status).toBe(404);
    const removed = await call<MidStudentReportResponse>("DELETE", `${base()}/students/${ana}/activities/${dance}/photos/${photo.id}`, await signIn(danceTeacher));
    expect(removed.status).toBe(200);
    expect(removed.body.data!.pillars[0]!.activities[0]!.photos).toHaveLength(LIMITS.MID_GALLERY_PHOTOS_MAX - 2);
    // A place freed is open again.
    expect((await upload(ana, dance, danceTeacher)).status).toBe(201);
  });

  it("has the health of a student: the measures and vaccines from Central, the days away counted here, and what the homeroom teacher says", async () => {
    const row = await prismaClient.student.findUniqueOrThrow({ where: { id: ana }, select: { central_id: true } });
    await Cache.del(cacheKey(CacheKey.STUDENT_HEALTH, row.central_id));
    const user = await prismaClient.user.findFirstOrThrow({ where: { email: homeroom.email }, select: { id: true } });
    const day = (date: string, status: "SICK" | "EXCUSED_ABSENCE") => prismaClient.attendanceRecord.create({ data: { student_id: ana, class_id: classId, date: new Date(`${date}T00:00:00Z`), status, recorded_by_id: user.id } });
    await day("2026-08-04", "SICK");
    await day("2026-08-05", "SICK");
    await day("2026-09-01", "EXCUSED_ABSENCE");
    // A day after the mid semester date is not counted.
    await day("2026-10-06", "SICK");

    // Central cannot say: the measures are not known, and the page still reads.
    const unknown = (await student(ana)).health;
    expect(unknown).toMatchObject({ measures_known: false, height_cm: null, bmi: null, attendance: { with_permission: 1, without_permission: 0, sick: current.kind === "MID_SEMESTER" ? 2 : 3 } });
    expect(unknown.vaccines).toHaveLength(8);

    const notes = [
      { category: "HEALTH_INFO", description: " Wears glasses. ", status: "ACTIVE" },
      { category: "HEALTH_INFO", description: "Asthma plan", status: "ACTIVE" },
      { category: "HEALTH_INFO", description: "Old cast", status: "RESOLVED" },
      { category: "DIETARY_HABITS", description: "Brings snacks only.", status: "ACTIVE" },
      { category: "SPECIAL_NEEDS", description: "Never in the report", status: "ACTIVE" },
    ];
    FakeCentral.health(row.central_id, { status: 200, body: { data: { height_cm: 153.5, weight_kg: 57, vaccines: [{ vaccine_type: "POLIO", received: true }, { vaccine_type: "BCG", received: false }], notes } } });
    const known = (await student(ana)).health;
    // The active notes of Central of each kind are the two texts, one to a line; a resolved note and a special needs note are not in them.
    expect(known).toMatchObject({ measures_known: true, height_cm: 153.5, weight_kg: 57, bmi: 24.2, health_info: "Wears glasses.\nAsthma plan", dietary_habits: "Brings snacks only." });
    expect(known.vaccines.map((entry) => [entry.vaccine_type, entry.received]).slice(0, 3)).toEqual([["POLIO", true], ["DPT", false], ["MEASLES", false]]);

    // The report keeps what it read: Central changing later does not change it.
    FakeCentral.health(row.central_id, { status: 200, body: { data: { height_cm: 160, weight_kg: 60, vaccines: [], notes: [] } } });
    await Cache.del(cacheKey(CacheKey.STUDENT_HEALTH, row.central_id));
    expect((await student(ana)).health).toMatchObject({ height_cm: 153.5, version: 1, can_write: true });
  });

  it("keeps the health in the report, changed by the homeroom teacher or taken again from Central while it can be written, beside the other reports of the year", async () => {
    const row = await prismaClient.student.findUniqueOrThrow({ where: { id: ana }, select: { central_id: true } });
    const before = (await student(ana)).health;
    const body = { expected_version: before.version, height_cm: 155, weight_kg: 50, vaccines: [{ vaccine_type: "BCG", received: true }], health_info: "Glasses.", dietary_habits: "" };
    expect((await call("PUT", `${base()}/students/${ana}/health`, await signIn(danceTeacher), body)).status).toBe(403);
    expect((await call("PUT", `${base()}/students/${ana}/health`, await signIn(homeroom), { ...body, height_cm: LIMITS.HEALTH_HEIGHT_CM_MAX + 1 })).status).toBe(400);
    expect((await call("PUT", `${base()}/students/${ana}/health`, await signIn(homeroom), { ...body, extra: 1 })).status).toBe(400);
    const saved = await call<MidStudentReportResponse>("PUT", `${base()}/students/${ana}/health`, await signIn(homeroom), body);
    expect(saved.status).toBe(200);
    expect(saved.body.data!.health).toMatchObject({ height_cm: 155, weight_kg: 50, bmi: 20.8, health_info: "Glasses.", version: before.version! + 1 });
    expect(saved.body.data!.health.vaccines.find((entry) => entry.vaccine_type === "BCG")?.received).toBe(true);
    // A save of a version that is gone is refused.
    expect((await call("PUT", `${base()}/students/${ana}/health`, await signIn(homeroom), body)).status).toBe(409);

    // The table of the year: a column for each report, this one marked, the others empty until they keep one.
    const history = saved.body.data!.health.history!;
    expect(history.map((entry) => entry.kind).slice(0, 2)).toEqual(["MID_SEMESTER", "SEMESTER"]);
    expect(history.filter((entry) => entry.current)).toMatchObject([{ kind: current.kind, height_cm: 155, bmi: 20.8 }]);
    expect(history.filter((entry) => !entry.current).every((entry) => entry.height_cm === null)).toBe(true);

    FakeCentral.health(row.central_id, { status: 200, body: { data: { height_cm: 160, weight_kg: 64, vaccines: [], notes: [] } } });
    expect((await call("POST", `${base()}/students/${ana}/health/refresh`, await signIn(danceTeacher), {})).status).toBe(403);
    const taken = await call<MidStudentReportResponse>("POST", `${base()}/students/${ana}/health/refresh`, await signIn(homeroom), {});
    expect(taken.body.data!.health).toMatchObject({ height_cm: 160, weight_kg: 64, health_info: "" });
    FakeCentral.health(row.central_id, { status: 503, body: { errors: "Down" } });
    expect((await call("POST", `${base()}/students/${ana}/health/refresh`, await signIn(homeroom), {})).status).toBe(503);
    expect((await student(ana)).health.height_cm).toBe(160);
  });

  it("keeps a formal photo for the cover and a signature photo for the Life page, each replaced by the next of its own, added by the homeroom teacher", async () => {
    const put = async (person: TestPerson, slot: "formal" | "signature") => {
      const form = new FormData();
      form.set("file", new File([(await picture()) as BlobPart], `${slot}.jpg`, { type: "image/jpeg" }));
      const res = await web.request(`${base()}/students/${ana}/photos/${slot}`, { method: "POST", headers: { cookie: await signIn(person), origin: env.APP_BASE_URL }, body: form });
      return { status: res.status, body: (await res.json()) as { data?: MidStudentReportResponse } };
    };
    const slots = () => prismaClient.classReportPhoto.count({ where: { slot: { not: null }, student_report: { student_id: ana, report: { class_id: classId, kind: current.kind } } } });
    const seen = await student(ana);
    expect(seen.main_photo).toBeNull();
    expect(seen.formal_photo).toBeNull();
    expect((await call("GET", `${base()}/students/${ana}/photos/signature`, await signIn(homeroom))).status).toBe(404);
    expect((await put(danceTeacher, "formal")).status).toBe(403);
    expect((await call("GET", `${base()}/students/${ana}/photos/other`, await signIn(homeroom))).status).toBe(400);

    const formal = await put(homeroom, "formal");
    expect(formal.status).toBe(201);
    const signature = await put(homeroom, "signature");
    expect(signature.body.data).toMatchObject({ formal_photo: { id: formal.body.data!.formal_photo!.id }, main_photo: { id: expect.any(String) } });
    expect(signature.body.data!.main_photo!.id).not.toBe(signature.body.data!.formal_photo!.id);
    const again = await put(homeroom, "signature");
    expect(again.body.data!.main_photo!.id).not.toBe(signature.body.data!.main_photo!.id);
    expect(again.body.data!.formal_photo!.id).toBe(formal.body.data!.formal_photo!.id);
    expect(await slots()).toBe(2);
    const shown = await web.request(`${base()}/students/${ana}/photos/formal`, { headers: { cookie: await signIn(homeroom) } });
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/webp");

    // The sheet has both, and the PDF has the page of Life @ Millennia WS besides.
    const sheet = (await call<MidSemesterSheetResponse>("GET", `${base()}/students/${ana}/sheet`, await signIn(homeroom))).body.data!;
    expect(sheet.main_photo).not.toBeNull();
    expect(sheet.formal_photo).not.toBeNull();
    expect(sheet.mtss).toMatchObject({ plan: [], next_check_in: null });
    // The days away are counted up to the end of the report: a sick day after the mid semester date is in the Semester report only.
    expect(sheet.health.attendance.sick).toBe(current.kind === "MID_SEMESTER" ? 2 : 3);
    expect((await student(ana)).mtss).toMatchObject({ plan: [], next_check_in: null });
    // The file to keep, and the same file shown in the page of the preview.
    const kept = await web.request(`${base()}/students/${ana}/sheet/pdf`, { headers: { cookie: await signIn(homeroom) } });
    expect(kept.headers.get("content-disposition")).toStartWith("attachment");
    const preview = await web.request(`${base()}/students/${ana}/sheet/pdf?inline=1`, { headers: { cookie: await signIn(homeroom) } });
    expect(preview.headers.get("content-disposition")).toStartWith("inline");
    expect((await web.request(`${base()}/students/${ana}/sheet/pdf?inline=2`, { headers: { cookie: await signIn(homeroom) } })).status).toBe(400);
    const pdf = new TextDecoder("latin1").decode(new Uint8Array(await (await web.request(`${base()}/students/${ana}/sheet/pdf`, { headers: { cookie: await signIn(homeroom) } })).arrayBuffer()));
    // The health of the school year has its own page once the report keeps a measure.
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(12);

    const removed = await call<MidStudentReportResponse>("DELETE", `${base()}/students/${ana}/photos/signature`, await signIn(homeroom));
    expect(removed.body.data!.main_photo).toBeNull();
    expect(removed.body.data!.formal_photo).not.toBeNull();
    expect((await call("DELETE", `${base()}/students/${ana}/photos/signature`, await signIn(homeroom))).status).toBe(404);
    await put(homeroom, "signature");
  });

  it("has the father and the mother on the cover, each with the number Central gave", async () => {
    const make = (relationship: "FATHER" | "MOTHER", full_name: string, phone: string | null, is_primary = false) =>
      prismaClient.guardian.create({ data: { central_id: `mid-${relationship}-${ana}`, student_id: ana, full_name, email: `${relationship.toLowerCase()}.mid@parents.example.com`, relationship, phone, is_primary, synced_at: new Date() } });
    await make("FATHER", "Rano Ayah", "0813 111");
    await make("MOTHER", "Ayu Ibu", null, true);

    const sheet = (await call<MidSemesterSheetResponse>("GET", `${base()}/students/${ana}/sheet`, await signIn(homeroom))).body.data!;

    expect(sheet.profile).toMatchObject({ father: "Rano Ayah", father_phone: "0813 111", mother: "Ayu Ibu", mother_phone: null });
    expect(sheet.profile).not.toHaveProperty("phone");
    await prismaClient.guardian.deleteMany({ where: { student_id: ana } });
  });

  it("is read as a sheet with the profile on the cover and the activities under their pillars, and printed as a landscape PDF with a page of gallery for each", async () => {
    const res = await call<MidSemesterSheetResponse>("GET", `${base()}/students/${ana}/sheet`, await signIn(homeroom));

    expect(res.status).toBe(200);
    const sheet = res.body.data!;
    expect(sheet).toMatchObject({ student: { full_name: "Ana Lestari" }, class: { name: "Class 1a", label: "Grade 1 Class 1a" }, semester: { position: 1 }, profile: { birth_date: null, father: null, mother: null } });
    expect(sheet.pillars.map((group) => [group.pillar, group.activities.map((activity) => activity.subject.name)])).toEqual([["ARTISTIC_ABILITY", [testSubject("Dance")]], ["INTELLECT", [testSubject("Math")]], [null, [testSubject("Loose")]]]);
    expect(sheet.pillars[0]!.activities[0]).toMatchObject({ ...TEXTS, learning_focus: "Basic steps." });
    expect((await call("GET", `${base()}/students/${crypto.randomUUID()}/sheet`, await signIn(homeroom))).status).toBe(404);

    const pdf = await web.request(`${base()}/students/${ana}/sheet/pdf`, { headers: { cookie: await signIn(homeroom) } });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toContain(`Ana Lestari - ${current.kind === "MID_SEMESTER" ? "Mid Semester" : "Semester"} 1.pdf`);
    expect(pdf.headers.get("cache-control")).toContain("no-store");
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    // The cover, the main photo, philosophy, health, the health of the year, three activities, two galleries, and two MTSS pages.
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(12);
    expect(text).toContain("/MediaBox [0 0 792 612]");
  });

  it("refuses the sheet to someone who may not read the reports", async () => {
    expect((await call("GET", `${base()}/students/${ana}/sheet`, await signIn(people.create("mid-outsider"), [Permission.STUDENTS_READ_ALL]))).status).toBe(403);
  });

  it("is sent by the homeroom teacher only when every student is done in every activity, then reviewed like the monthly report", async () => {
    const early = await call("POST", `${base()}/submit`, await signIn(homeroom), { expected_version: (await report()).version });
    expect(early.status).toBe(409);
    expect((await report()).not_ready_students).toBe(2);

    // Everything is written: Math and the ungrouped subject for both students.
    const mathActivity = (await report()).pillars.flatMap((group) => group.activities).find((activity) => activity.subject.id === math)!;
    await writeFocus(math, mathTeacher, "Fractions.", mathActivity.version);
    for (const id of [ana, budi]) await writeStudent(id, math, mathTeacher, TEXTS, 0);
    await writeFocus(loose, homeroom, "Open inquiry.", 1);
    for (const id of [ana, budi]) await writeStudent(id, loose, homeroom, TEXTS, 0);
    const ready = await report();
    expect(ready).toMatchObject({ can_submit: true, not_ready_students: 0 });

    expect((await call("POST", `${base()}/submit`, await signIn(mathTeacher), { expected_version: ready.version })).status).toBe(403);
    expect((await call("POST", `${base()}/submit`, await signIn(homeroom), { expected_version: ready.version + 5 })).status).toBe(409);
    const sent = await call<MidSemesterReportResponse>("POST", `${base()}/submit`, await signIn(homeroom), { expected_version: ready.version });
    expect(sent.status).toBe(200);
    expect(sent.body.data!.status).toBe(ClassReportStatus.COORDINATOR_REVIEW);
    // Sent, it is locked.
    expect((await call("PUT", `${base()}/students/${ana}/activities/${math}`, await signIn(mathTeacher), { expected_version: 1, ...TEXTS })).status).toBe(404);
    expect((await upload(ana, math, mathTeacher)).status).toBe(409);

    const version = sent.body.data!.version;
    expect((await call("POST", `${base()}/coordinator-decision`, await signIn(danceTeacher, WRITER), { command: "APPROVE", comment: "", expected_version: version })).status).toBe(403);
    const first = await call<MidSemesterReportResponse>("POST", `${base()}/coordinator-decision`, await signIn(coordinator, COORDINATOR), { command: "APPROVE", comment: "", expected_version: version });
    expect(first.body.data!.status).toBe(ClassReportStatus.DIRECTOR_REVIEW);
    const back = await call<MidSemesterReportResponse>("POST", `${base()}/director-decision`, await signIn(principal, PRINCIPAL), { command: "REQUEST_REVISION", comment: "Add more.", expected_version: first.body.data!.version });
    expect(back.body.data!.status).toBe(ClassReportStatus.REVISION_REQUESTED);
    expect(back.body.data!.reviews.map((review) => review.decision)).toEqual(["DIRECTOR_REVISION_REQUESTED", "COORDINATOR_APPROVED", "SUBMITTED"]);
    // Sent back, it can be written again.
    expect((await writeStudent(ana, math, mathTeacher, { ...TEXTS, closing: "Again" }, 1)).status).toBe(200);
  });

  it("refuses a semester that is not the class's, has no end date for this report, or is not a uuid", async () => {
    expect((await call("GET", `/api/classes/${classId}/${current.segment}/not-a-uuid`, await signIn(homeroom))).status).toBe(400);
    expect((await call("GET", `/api/classes/${classId}/${current.segment}/${crypto.randomUUID()}`, await signIn(homeroom))).status).toBe(404);
    // The Mid Semester report needs the mid semester date of the semester; the Semester report does not, and needs only its end.
    await prismaClient.semester.update({ where: { id: semester }, data: { half_end_date: null } });
    expect((await call("GET", base(), await signIn(homeroom))).status).toBe(current.kind === "MID_SEMESTER" ? 409 : 200);
    await prismaClient.semester.update({ where: { id: semester }, data: { half_end_date: new Date("2026-09-30") } });
  });
});
