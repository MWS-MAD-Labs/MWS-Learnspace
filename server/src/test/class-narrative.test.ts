import { testOutbox } from "../lib/mailer";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { StudentReportResponse } from "../model/class-report-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("nar-homeroom");
const artTeacher = people.create("nar-art");
const editor = people.create("nar-editor");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MONTH = "2026-09";

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
async function call<T>(method: "GET" | "POST" | "PUT", url: string, person: TestPerson, body?: unknown, permissions: Permission[] = WRITER) {
  const res = await web.request(url, { method, headers: { cookie: await signIn(person, permissions), ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let ana = "";
let budi = "";
let math = "";
let art = "";


const EDITOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const base = () => `/api/classes/${classId}/monthly-reports/${MONTH}/narrative`;
const group = (level: number, student_ids: string[], texts: object, is_rest = false) => ({ level, is_rest, student_ids, texts });

// Marking a subject as done needs it complete, so what a test saves is completed: every part the subject writes in every group, and a group of the rest for the students not named.
const PARTS_OF = (homeroomHeld: boolean) => (homeroomHeld ? ["accomplishments", "areas_of_growth", "goals_next_month", "classroom_support", "parental_support", "closing"] : ["accomplishments"]);
const completed = (groups: unknown[], parts: string[]) => {
  const list = (groups as { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[]).map((row) => ({ ...row, texts: { ...Object.fromEntries(parts.map((part) => [part, "x"])), ...row.texts } }));
  if (list.length === 0 || list.some((row) => row.is_rest)) return list;
  const level = [1, 2, 3].find((candidate) => !list.some((row) => row.level === candidate));
  return level === undefined ? list : [...list, { level, is_rest: true, student_ids: [], texts: Object.fromEntries(parts.map((part) => [part, "x"])) }];
};
const save = (person: TestPerson, subject: string, expected_version: number, groups: unknown[], focus = "Focus.") => call<ClassNarrativeResponse>("PUT", `${base()}/subjects/${subject}`, person, { expected_version, focus, objectives: [{ text: "One" }], groups: completed(groups, PARTS_OF(subject === math)) });
const decide = (command: string, comment = "", expected_version = 3) => call<NarrativeApplyResponse>("POST", `${base()}/decision`, editor, { command, comment, expected_version }, EDITOR);
const student = (id: string) => call<StudentReportResponse>("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${id}`, homeroom).then((res) => res.body.data!);

describe("the narrative of a class: written, checked by the editor, and put into the reports", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    const placed = (name: string, pillar: string) => ({ subject: testSubject(name), subject_id: centralId(`nar-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "nar-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(homeroom.email, "nar-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Art", "ARTISTIC_ABILITY"), workforce_member: memberFor(artTeacher.email, "nar-art", artTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
    art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") } })).id;
    await prismaClient.subject.update({ where: { id: math }, data: { homeroom_held: true } });
    await call("GET", `/api/classes/${classId}/monthly-reports/${MONTH}`, homeroom);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is written by the writer of each subject, with only the accomplishments for a subject the homeroom teacher does not hold", async () => {
    expect((await save(artTeacher, math, 0, [])).status).toBe(403);
    expect((await save(artTeacher, art, 0, [group(3, [ana], { areas_of_growth: "x" })])).status).toBe(400);
    expect((await save(artTeacher, art, 0, [group(3, ["00000000-0000-4000-8000-000000000000"], { accomplishments: "x" })])).status).toBe(400);
    const first = await save(homeroom, math, 0, [group(3, [ana], { accomplishments: "#N does well.", areas_of_growth: "#N is learning to plan.", closing: "Keep going, #N!" }), group(2, [], { accomplishments: "#N is learning.", closing: "Keep learning, #N!" }, true)]);
    expect(first.status).toBe(200);
    expect(first.body.data!.status).toBe("DRAFT");
    expect(first.body.data!.subjects.find((row) => row.subject_id === math)).toMatchObject({ version: 1, focus: "Focus.", can_write: true });
    expect((await save(homeroom, math, 0, [])).status).toBe(409);
    expect((await save(homeroom, math, 1, [group(3, [ana], { accomplishments: "#N does well.", areas_of_growth: "#N is learning to plan.", closing: "Keep going, #N!" }), group(2, [], { accomplishments: "#N is learning.", closing: "Keep learning, #N!" }, true)])).status).toBe(200);
  });

  it("makes the words of the report come from the narrative: a form with other words is refused, the rest of the form is not", async () => {
    const student_url = `/api/classes/${classId}/monthly-reports/${MONTH}/students/${ana}`;
    const home = { expected_version: 0, areas_of_growth: "Typed by hand.", goals_next_month: "", classroom_support: "", parental_support: "", closing: "" };
    const refused = await call("PUT", student_url, homeroom, home);
    expect(refused.status).toBe(400);
    const subject = await call("PUT", `${student_url}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "Typed by hand.", levels: {} });
    expect(subject.status).toBe(400);
    // The same words as kept, with the levels changed, are fine.
    expect((await call("PUT", `${student_url}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "", levels: {} })).status).toBe(200);
    expect((await call("PUT", student_url, homeroom, { ...home, areas_of_growth: "" })).status).toBe(200);
  });

  it("goes to the editor by itself when every subject is marked done, and is then locked", async () => {
    const done = (person: TestPerson, subject: string) => call<ClassNarrativeResponse>("POST", `${base()}/subjects/${subject}/done`, person);
    const status = async () => (await call<ClassNarrativeResponse>("GET", base(), homeroom)).body.data!.status;
    expect((await done(artTeacher, math)).status).toBe(403);
    // A subject that was not written cannot be marked done.
    expect((await done(artTeacher, art)).status).toBe(409);
    expect((await done(homeroom, math)).status).toBe(200);
    expect(await status()).toBe("DRAFT");
    expect((await save(artTeacher, art, 0, [group(3, [budi], { accomplishments: "#N paints well." })])).status).toBe(200);
    // A subject marked as done cannot be changed: it is reopened first, and marked once more when finished.
    expect((await save(homeroom, math, 2, [])).status).toBe(409);
    expect((await call("POST", `${base()}/subjects/${math}/reopen`, homeroom)).status).toBe(200);
    expect((await save(homeroom, math, 2, [group(3, [ana], { accomplishments: "#N does well.", areas_of_growth: "#N is learning to plan.", closing: "Keep going, #N!" }), group(2, [], { accomplishments: "#N is learning.", closing: "Keep learning, #N!" }, true)])).status).toBe(200);
    expect((await done(homeroom, math)).status).toBe(200);
    expect(await status()).toBe("DRAFT");
    const last = await done(artTeacher, art);
    expect(last.status).toBe(200);
    expect(last.body.data).toMatchObject({ status: "EDITOR_REVIEW", version: 2 });
    expect((await save(homeroom, math, 3, [])).status).toBe(409);
  });

  it("is sent back with a reason only, and opens again for writing", async () => {
    expect((await decide("REQUEST_REVISION")).status).toBe(400);
    expect((await call("POST", `${base()}/decision`, homeroom, { command: "APPROVE", expected_version: 2 })).status).toBe(403);
    expect((await decide("REQUEST_REVISION", "Fix the grammar.", 2)).status).toBe(200);
    const read = await call<ClassNarrativeResponse>("GET", base(), homeroom);
    expect(read.body.data!.status).toBe("REVISION_REQUESTED");
    expect((await save(homeroom, math, 3, [group(3, [ana], { accomplishments: "#N does well.", areas_of_growth: "#N is learning to plan.", closing: "Keep going, #N!" }), group(2, [], { accomplishments: "#N is learning.", closing: "Keep learning, #N!" }, true)])).status).toBe(200);
    // Sent back, every subject is open again: marking them done sends it to the editor once more.
    const read2 = await call<ClassNarrativeResponse>("GET", base(), homeroom);
    expect(read2.body.data!.subjects.every((row) => !row.done)).toBe(true);
    expect((await call("POST", `${base()}/subjects/${math}/done`, homeroom)).status).toBe(200);
    expect((await call("POST", `${base()}/subjects/${art}/done`, artTeacher)).status).toBe(200);
  });

  it("lists where every narrative of the class stands, for the pickers", async () => {
    const list = await call<{ kind: string; key: string; status: string }[]>("GET", `/api/classes/${classId}/narratives/status`, homeroom);
    expect(list.status).toBe(200);
    expect(list.body.data).toContainEqual({ kind: "MONTHLY", key: MONTH, status: expect.any(String) });
    expect((await call("GET", `/api/classes/not-an-id/narratives/status`, homeroom)).status).toBe(400);
  });

  it("can be pulled back from the editor by a writer before it is decided: a draft again with only that subject open, sent again once it is done", async () => {
    const before = (await call<ClassNarrativeResponse>("GET", base(), homeroom)).body.data!;
    expect(before.status).toBe("EDITOR_REVIEW");
    expect(before.subjects.find((row) => row.subject_id === math)).toMatchObject({ done: true, can_reopen: true });
    expect((await call("POST", `${base()}/subjects/${math}/reopen`, editor, undefined, EDITOR)).status).toBe(403);
    const pulled = await call<ClassNarrativeResponse>("POST", `${base()}/subjects/${math}/reopen`, homeroom);
    expect(pulled.status).toBe(200);
    expect(pulled.body.data).toMatchObject({ status: "DRAFT", version: before.version + 1 });
    expect(pulled.body.data!.subjects.map((row) => [row.subject_id === math, row.done])).toEqual(expect.arrayContaining([[true, false], [false, true]]));
    // The decision the editor was about to make is refused: the narrative moved on.
    expect((await decide("APPROVE", "", before.version)).status).toBe(409);
    const again = await call<ClassNarrativeResponse>("POST", `${base()}/subjects/${math}/done`, homeroom);
    expect(again.body.data).toMatchObject({ status: "EDITOR_REVIEW", version: before.version + 2 });
    const trail = await call<{ decision: string }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data!.slice(0, 2).map((row) => row.decision)).toEqual(["SUBMITTED", "WITHDRAWN"]);
    // Approved, it cannot be reopened.
  });

  it("cannot be written for one student before the narrative is approved", async () => {
    const edit = (person: TestPerson) => call("PUT", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${ana}/custom`, person, { field: "accomplishments", subject_id: math, text: "Own.", reason: "Needs it." });
    expect((await edit(homeroom)).status).toBe(409);
  });

  it("when approved is put into every student, except a part written for a student with a reason, and schedules the report", async () => {
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    const budiRow = await prismaClient.studentReport.create({ data: { report_id: report.id, student_id: budi, version: 0, closing: "Mine." }, select: { id: true } });
    await prismaClient.classReportCustomEdit.create({ data: { student_report_id: budiRow.id, subject_key: "", field: "closing", reason: "A special closing.", edited_by_id: (await prismaClient.user.findFirstOrThrow({ select: { id: true } })).id } });
    // The objectives the narrative wrote become the ones of the report, with the ids it gave them.
    const objective = { id: crypto.randomUUID(), text: "Identify parts of a circle" };
    await prismaClient.classNarrativeSubject.updateMany({ where: { subject_id: math, narrative: { class_id: classId, kind: "MONTHLY" } }, data: { objectives: [objective] } });
    const done = await decide("APPROVE", "", 6);
    expect(done.status).toBe(200);
    expect(done.body.data).toEqual({ written: expect.any(Number), kept: 1, too_long: 0 });
    expect((await prismaClient.classReportSubject.findFirstOrThrow({ where: { report_id: report.id, subject_id: math }, select: { objectives: true } })).objectives).toEqual([objective]);
    // Each student starts at the level of their group for every objective of the subject.
    const levelsOf = async (studentId: string) => (await prismaClient.studentReportSubject.findFirstOrThrow({ where: { subject_id: math, student_report: { student_id: studentId, report_id: report.id } }, select: { levels: true } })).levels;
    expect(await levelsOf(ana)).toEqual({ [objective.id]: 3 });
    expect(await levelsOf(budi)).toEqual({ [objective.id]: 2 });
    const anaReport = await student(ana);
    expect(anaReport.subjects.find((row) => row.subject.id === math)!.highlight).toBe("ana does well.");
    expect(anaReport).toMatchObject({ areas_of_growth: "ana is learning to plan.", closing: "Keep going, ana!" });
    const budiReport = await student(budi);
    expect(budiReport.subjects.find((row) => row.subject.id === math)!.highlight).toBe("budi is learning.");
    expect(budiReport.subjects.find((row) => row.subject.id === art)!.highlight).toBe("budi paints well.");
    expect(budiReport.closing).toBe("Mine.");
    const after = await prismaClient.classReport.findUniqueOrThrow({ where: { id: report.id }, select: { status: true, delivery_state: true } });
    expect(after).toEqual({ status: "APPROVED", delivery_state: "SCHEDULED" });
    const trail = await call<{ decision: string }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data!.map((row) => row.decision)).toEqual(["APPROVED", "SUBMITTED", "WITHDRAWN", "SUBMITTED", "REVISION_REQUESTED", "SUBMITTED"]);
    expect((await decide("APPROVE", "", 7)).status).toBe(409);
  });

  it("is written for one student with a reason, held back from the guardians until the editor looks, and can go back to the narrative", async () => {
    const custom = `/api/classes/${classId}/monthly-reports/${MONTH}/students/${ana}/custom`;
    const edit = (person: TestPerson, body: object) => call<StudentReportResponse>("PUT", custom, person, body);
    const own = { field: "accomplishments", subject_id: math, text: "Ana did something special.", reason: "She led the project." };
    expect((await edit(homeroom, { ...own, reason: "  " })).status).toBe(400);
    expect((await edit(homeroom, { ...own, subject_id: undefined })).status).toBe(400);
    expect((await edit(artTeacher, own)).status).toBe(403);
    expect((await call("PUT", custom, editor, own, EDITOR)).status).toBe(403);
    const done = await edit(homeroom, own);
    expect(done.status).toBe(200);
    expect(done.body.data!.subjects.find((row) => row.subject.id === math)!.highlight).toBe("Ana did something special.");

    const pending = await call<{ id: string; reason: string; subject_name: string | null }[]>("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/custom-edits`, editor, undefined, EDITOR);
    // The edit made for Budi in the test above has not been looked at either.
    expect(pending.body.data!.map((row) => row.reason)).toEqual(["A special closing.", "She led the project."]);
    expect(pending.body.data![1]).toMatchObject({ subject_name: testSubject("Math") });
    expect(await ClassReportDeliveryService.run("2999-01-01")).toBe(0);
    expect((await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { delivery_state: true } })).delivery_state).toBe("SCHEDULED");

    const review = (person: TestPerson, ids: string[], permissions: Permission[]) => call<{ reviewed: number }>("POST", `/api/classes/${classId}/monthly-reports/${MONTH}/custom-edits/review`, person, { ids }, permissions);
    expect((await review(homeroom, pending.body.data!.map((row) => row.id), WRITER)).status).toBe(403);
    expect((await review(editor, pending.body.data!.map((row) => row.id), EDITOR)).body.data).toEqual({ reviewed: 2 });
    expect((await call<unknown[]>("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/custom-edits`, editor, undefined, EDITOR)).body.data).toEqual([]);

    const reset = (person: TestPerson, permissions: Permission[], body: object = { field: "accomplishments", subject_id: math }) => call<StudentReportResponse>("POST", `${custom}/reset`, person, body, permissions);
    expect((await reset(artTeacher, WRITER)).status).toBe(403);
    expect((await reset(homeroom, WRITER, { field: "closing" })).status).toBe(404);
    const back = await reset(editor, EDITOR);
    expect(back.status).toBe(200);
    expect(back.body.data!.subjects.find((row) => row.subject.id === math)!.highlight).toBe("ana does well.");
    expect((await reset(editor, EDITOR)).status).toBe(404);
  });
  it("is sent back by the editor with a reason: the part returns to the narrative and the trail says which and why", async () => {
    const root = `/api/classes/${classId}/monthly-reports/${MONTH}`;
    const own = { field: "accomplishments", subject_id: math, text: "Ana did something else.", reason: "She asked." };
    expect((await call("PUT", `${root}/students/${ana}/custom`, homeroom, own)).status).toBe(200);
    const pending = await call<{ id: string }[]>("GET", `${root}/custom-edits`, editor, undefined, EDITOR);
    const ids = pending.body.data!.map((row) => row.id);
    const revise = (person: TestPerson, permissions: Permission[], body: object) => call<{ revised: number }>("POST", `${root}/custom-edits/revision`, person, body, permissions);
    expect((await revise(editor, EDITOR, { ids })).status).toBe(400);
    expect((await revise(homeroom, WRITER, { ids, comment: "No." })).status).toBe(403);
    testOutbox.length = 0;
    expect((await revise(editor, EDITOR, { ids, comment: "Keep the class words." })).body.data).toEqual({ revised: 1 });
    // The writer of the part is told which part and why.
    const sent = testOutbox.filter((mail) => mail.subject.includes("sent back"));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain("Ana Lestari");
    expect(sent[0]!.text).toContain("Keep the class words.");
    expect((await student(ana)).subjects.find((row) => row.subject.id === math)!.highlight).toBe("ana does well.");
    expect((await call<unknown[]>("GET", `${root}/custom-edits`, editor, undefined, EDITOR)).body.data).toEqual([]);
    const trail = await call<{ decision: string; comment: string }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data![0]).toMatchObject({ decision: "EDIT_REVISION_REQUESTED" });
    expect(trail.body.data![0]!.comment).toContain("Ana Lestari");
    expect(trail.body.data![0]!.comment).toContain("Keep the class words.");
  });
});
