import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("event-homeroom");
const artTeacher = people.create("event-art");
const editor = people.create("event-editor");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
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

describe("the events of a Mid Semester narrative", () => {
  const base = () => `/api/classes/${classId}/mid-semester-reports/${semester}/narrative`;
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
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, homeroom);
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
    expect(done.body.data!.progress).toMatchObject({ total: 2, done: 1 });
    // A done event is reopened before it changes.
    expect((await call("PUT", `${base()}/events/${event!.id}`, homeroom, { expected_version: 2, title: "Independence Day", text: "Changed." })).status).toBe(409);
    // The narrative waits for every subject too.
    expect(done.body.data!.status).toBe("DRAFT");
  });

  it("goes to the editor with the subjects, and a revision of the event opens only the event", async () => {
    expect((await call("PUT", `${base()}/subjects/${art}`, artTeacher, { expected_version: 0, focus: "Painting.", groups: [{ level: 1, is_rest: true, student_ids: [], texts: FIVE }] })).status).toBe(200);
    const sent = await call("POST", `${base()}/subjects/${art}/done`, artTeacher);
    expect(sent.body.data!.status).toBe("EDITOR_REVIEW");
    const [event] = sent.body.data!.events;
    const back = await call("POST", `${base()}/decision`, editor, { command: "REQUEST_REVISION", comment: "Name the games.", expected_version: sent.body.data!.version, targets: [{ scope: "EVENT", event_id: event!.id }], revision_items: [{ target: { scope: "EVENT", event_id: event!.id }, comment: "Name the games." }] }, EDITOR);
    expect(back.status).toBe(200);
    const after = (await call("GET", base(), homeroom)).body.data!;
    expect(after.status).toBe("REVISION_REQUESTED");
    expect(after.events).toMatchObject([{ done: false, can_write: true }]);
    expect(after.subjects.find((row) => row.subject_id === art)?.done ?? true).toBe(true);
  });

  it("is taken away by the homeroom teacher while the narrative is written", async () => {
    const [event] = await eventsOf();
    expect((await call("DELETE", `${base()}/events/${event!.id}`, artTeacher)).status).toBe(403);
    const removed = await call("DELETE", `${base()}/events/${event!.id}`, homeroom);
    expect(removed.status).toBe(200);
    expect(removed.body.data!.events).toEqual([]);
    expect((await call("DELETE", `${base()}/events/${event!.id}`, homeroom)).status).toBe(404);
  });
});
