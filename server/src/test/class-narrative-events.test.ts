import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { env } from "../lib/env";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse, NarrativeReviewResponse } from "../model/class-narrative-model";
import type { MidOverviewResponse, MidSemesterSheetResponse, MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { FinalCheckKey } from "../service/report-final-check-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, seedAuthorId, setReviewPhases, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("event-homeroom");
const artTeacher = people.create("event-art");
const editor = people.create("event-editor");
const head = people.create("event-head");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const HEAD = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const EDITOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const FIVE = { accomplishments: "x", areas_of_growth: "x", classroom_support: "x", parental_support: "x", closing: "x" };

async function call<T = ClassNarrativeResponse>(method: "GET" | "POST" | "PUT" | "DELETE", url: string, person: TestPerson, body?: unknown, permissions: Permission[] = WRITER) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  const json = method === "GET" ? undefined : JSON.stringify(body ?? {});
  const res = await web.request(url, { method, headers: { cookie: await hubCookie(person), ...(json === undefined ? {} : { "content-type": "application/json" }) }, body: json });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let semester = "";
let art = "";
let ana = "";

describe("the events of a Mid Semester narrative", () => {
  const report = () => `/api/classes/${classId}/mid-semester-reports/${semester}`;
  const base = () => `${report()}/narrative`;
  const upload = async (student: string, eventId: string, person: TestPerson) => {
    FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...WRITER] });
    const form = new FormData();
    form.set("file", new File([(await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer()) as BlobPart], "gallery.jpg", { type: "image/jpeg" }));
    const res = await web.request(`${report()}/students/${student}/events/${eventId}/photos`, { method: "POST", headers: { cookie: await hubCookie(person), origin: env.APP_BASE_URL }, body: form });
    return { status: res.status, body: (await res.json()) as { data?: MidStudentReportResponse; errors?: string } };
  };
  // The formal and the signature photo of Ana, as rows only.
  const formalAndSignature = async () => {
    const anaRow = await prismaClient.studentReport.findFirstOrThrow({ where: { student_id: ana, report: { class_id: classId, kind: "MID_SEMESTER" } }, select: { id: true } });
    const uploader = { id: await seedAuthorId() };
    for (const slot of ["FORMAL", "SIGNATURE"] as const) {
      await prismaClient.classReportPhoto.create({ data: { student_report_id: anaRow.id, uploaded_by_id: uploader.id, original_name: "p.webp", size_bytes: 1, checksum_sha256: "0".repeat(64), storage_key: `test/${anaRow.id}/${slot}`, slot } });
    }
  };
  const eventsOf = async (person: TestPerson = homeroom) => (await call("GET", base(), person)).body.data!.events;

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "event-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Art"), subject_id: centralId("event-art"), subject_name: testSubject("Art"), subject_pillar: "ARTISTIC_ABILITY", workforce_member: memberFor(artTeacher.email, "event-art", artTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" })]);
    await StudentSyncService.syncStudents();
    semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
    art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") } })).id;
    ana = (await prismaClient.student.findFirstOrThrow({ where: { full_name: "Ana Lestari", class_id: classId } })).id;
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, homeroom);
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, editor, undefined, EDITOR);
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, head, undefined, HEAD);
    await setReviewPhases(classId, "MID_SEMESTER", [editor], [head]);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is added only by the homeroom teacher, only to a Mid Semester or Semester narrative, with a name", async () => {
    const month = new Date().toISOString().slice(0, 7);
    expect((await call("POST", `/api/classes/${classId}/monthly-reports/${month}/narrative/events`, homeroom, { expected_version: 0, title: "Independence Day" })).status).toBe(400);
    expect((await call("POST", `${base()}/events`, artTeacher, { expected_version: 0, title: "Independence Day" })).status).toBe(403);
    expect((await call("POST", `${base()}/events`, homeroom, { expected_version: 0, title: "  " })).status).toBe(400);
    expect((await call("POST", `${base()}/events`, homeroom, { expected_version: 0, title: "x".repeat(81) })).status).toBe(400);
    const added = await call("POST", `${base()}/events`, homeroom, { expected_version: 0, title: "Independence Day" });
    expect(added.status).toBe(200);
    expect(added.body.data!.events).toMatchObject([{ title: "Independence Day", text: "", version: 1, done: false, can_write: true }]);
    // The subject teacher reads it, and may not write it.
    expect(await eventsOf(artTeacher)).toMatchObject([{ title: "Independence Day", can_write: false }]);
  });

  it("is written with its version, and marked as done only with words", async () => {
    const [event] = await eventsOf();
    expect((await call("POST", `${base()}/events/${event!.id}/done`, homeroom)).status).toBe(409);
    expect((await call("PUT", `${base()}/events/${event!.id}`, homeroom, { expected_version: 0, title: "Independence Day", text: "We raised the flag." })).status).toBe(409);
    expect((await call("PUT", `${base()}/events/${event!.id}`, artTeacher, { expected_version: 1, title: "Independence Day", text: "We raised the flag." })).status).toBe(403);
    const saved = await call("PUT", `${base()}/events/${event!.id}`, homeroom, { expected_version: 1, title: "Independence Day", text: "#N raised the flag." });
    expect(saved.body.data!.events).toMatchObject([{ text: "#N raised the flag.", version: 2 }]);
    const done = await call("POST", `${base()}/events/${event!.id}/done`, homeroom);
    expect(done.body.data!.events).toMatchObject([{ done: true, can_reopen: true }]);
    // Art, the event and the photos.
    expect(done.body.data!.progress).toMatchObject({ total: 3, done: 1 });
    // A done event is reopened before it changes.
    expect((await call("PUT", `${base()}/events/${event!.id}`, homeroom, { expected_version: 2, title: "Independence Day", text: "Changed." })).status).toBe(409);
    // The narrative waits for every subject too.
    expect(done.body.data!.status).toBe("DRAFT");
  });

  it("goes to the editor with the subjects, and a revision of the event opens only the event", async () => {
    expect((await call("PUT", `${base()}/subjects/${art}`, artTeacher, { expected_version: 0, focus: "Painting.", groups: [{ level: 1, is_rest: true, student_ids: [], texts: FIVE }] })).status).toBe(200);
    // The photos are confirmed before the narrative can go: the formal and the signature photo of every student, and a photo of each in every event.
    const [event] = await eventsOf();
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(409);
    expect((await upload(ana, event!.id, homeroom)).status).toBe(201);
    await formalAndSignature();
    expect((await call("GET", base(), homeroom)).body.data!.delivery!.checks).toEqual([{ key: FinalCheckKey.FORMAL, have: 1, total: 1 }, { key: FinalCheckKey.SIGNATURE, have: 1, total: 1 }, { key: FinalCheckKey.EXCELLENCE, have: 1, total: 1 }]);
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(200);
    // Confirmed, the photos are locked.
    expect((await upload(ana, event!.id, homeroom)).status).toBe(409);
    const sent = await call("POST", `${base()}/subjects/${art}/done`, artTeacher);
    expect(sent.body.data!.status).toBe("EDITOR_REVIEW");
    const back = await call("POST", `${base()}/decision`, editor, { command: "REQUEST_REVISION", comment: "Name the games.", expected_version: sent.body.data!.version, targets: [{ scope: "EVENT", event_id: event!.id }], revision_items: [{ target: { scope: "EVENT", event_id: event!.id }, comment: "Name the games." }] }, EDITOR);
    expect(back.status).toBe(200);
    const after = (await call("GET", base(), homeroom)).body.data!;
    expect(after.status).toBe("REVISION_REQUESTED");
    expect(after.events).toMatchObject([{ done: false, can_write: true }]);
    expect(after.subjects.find((row) => row.subject_id === art)?.done ?? true).toBe(true);
  });

  it("has a Gallery for each student, added by the homeroom teacher, and taken away with its photos", async () => {
    // The photos are opened again to be changed.
    expect((await call("POST", `${base()}/photos/reopen`, homeroom)).status).toBe(200);
    const before = await prismaClient.classReportPhoto.count({ where: { student_report: { student_id: ana } } });
    const added = await call("POST", `${base()}/events`, homeroom, { expected_version: 0, title: "Book Week" });
    const book = added.body.data!.events.find((row) => row.title === "Book Week")!;
    expect((await upload(ana, book.id, artTeacher)).status).toBe(403);
    const sent = await upload(ana, book.id, homeroom);
    expect(sent.status).toBe(201);
    expect(sent.body.data!.events).toMatchObject([{ title: "Independence Day", photos: [{}], can_write: true }, { title: "Book Week", text: "", photos: [{ name: "gallery.jpg" }] }]);
    expect((await call<MidOverviewResponse>("GET", `${report()}/overview`, homeroom)).body.data!.students[0]!.photos.gallery[book.id]).toBe(1);
    expect((await call("DELETE", `${base()}/events/${book.id}`, artTeacher)).status).toBe(403);
    const removed = await call("DELETE", `${base()}/events/${book.id}`, homeroom);
    expect(removed.status).toBe(200);
    expect(removed.body.data!.events.map((row) => row.title)).toEqual(["Independence Day"]);
    expect(await prismaClient.classReportPhoto.count({ where: { student_report: { student_id: ana } } })).toBe(before);
    expect((await call("DELETE", `${base()}/events/${book.id}`, homeroom)).status).toBe(404);
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(200);
  });

  it("is kept in the report of each student, with the name of the student, when the narrative is approved", async () => {
    const [event] = await eventsOf();
    // The point of the editor on the event is the homeroom teacher's to resolve, then it is done again.
    const request = (await call<NarrativeReviewResponse[]>("GET", `${base()}/reviews`, homeroom)).body.data![0]!;
    expect((await call("POST", `${base()}/revision-items/${request.id}/0`, artTeacher, { status: "RESOLVED" })).status).toBe(403);
    expect((await call("POST", `${base()}/revision-items/${request.id}/0`, homeroom, { status: "RESOLVED" })).status).toBe(200);
    const confirmed = await call<ClassNarrativeResponse>("POST", `${base()}/events/${event!.id}/done`, homeroom);
    expect(confirmed.body.data!.status).toBe("EDITOR_REVIEW");
    expect((await call("POST", `${base()}/decision`, editor, { command: "APPROVE", expected_version: confirmed.body.data!.version }, EDITOR)).status).toBe(200);
    expect((await call("POST", `${base()}/decision`, head, { command: "APPROVE", expected_version: confirmed.body.data!.version + 1 }, HEAD)).status).toBe(200);
    // Approved, it keeps the names of its levels whatever the unit calls them later.
    expect((await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classId, kind: "MID_SEMESTER" }, select: { scale: true, status: true } }))).toEqual({ status: "APPROVED", scale: ["Exploring", "Emerging", "Thriving"] });
    const kept = await call<MidStudentReportResponse>("GET", `${report()}/students/${ana}`, homeroom);
    // The photos are locked with the narrative once it is approved.
    expect(kept.body.data!.events).toMatchObject([{ id: event!.id, title: "Independence Day", can_write: false }]);
    expect(kept.body.data!.events[0]!.text).toContain("raised the flag.");
    expect(kept.body.data!.events[0]!.text).not.toContain("#N");
    expect((await upload(ana, event!.id, homeroom)).status).toBe(409);
    // The sheet the guardians read has it too.
    expect((await call<MidSemesterSheetResponse>("GET", `${report()}/students/${ana}/sheet`, homeroom)).body.data!.events).toMatchObject([{ title: "Independence Day" }]);
  });
});
