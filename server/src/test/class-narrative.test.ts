import { ReviewBlock, ReviewKind, ReviewPhaseRole, holdsRole, reviewPhaseName } from "../constants/iep-narrative";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { LIMITS } from "../constants/limits";
import { ClassNarrativeLearningObjectiveStatus, ClassReportKind, TeacherRole, UserNotificationKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { StudentReportResponse } from "../model/class-report-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse, NarrativeReviewResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ReviewChainService } from "../service/review-chain-service";
import { UserNotificationService } from "../service/user-notification-service";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { seedReportPhotos } from "./narrative-seed";
import { createPersonTracker, seedAuthorId, setReviewPhases, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("nar-homeroom");
const artTeacher = people.create("nar-art");
const editor = people.create("nar-editor");
const signer = people.create("nar-signing");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MONTH = "2026-10";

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
const root = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
const base = () => `${root()}/narrative`;
const group = (level: number, student_ids: string[], texts: object, is_rest = false) => ({ level, is_rest, student_ids, texts });

// A monthly subject writes its focus, its objectives and the level of every student at each (0 for a student the objective does not assess).
const objectivesOf = (levels: [Record<string, number>, Record<string, number>] = [{ [ana]: 3, [budi]: 1 }, { [ana]: 2, [budi]: 1 }]) => [
  { text: "One", levels: levels[0] },
  { text: "Two", levels: levels[1] },
];
const save = (person: TestPerson, subject: string, expected_version: number, objectives: unknown[] = objectivesOf(), focus = "Focus.", extra: object = {}) => call<ClassNarrativeResponse>("PUT", `${base()}/subjects/${subject}`, person, { expected_version, focus, objectives, ...extra });
const wordsFor = (suffix: string) => ({ highlights: `#N shone${suffix}.`, areas_of_growth: "#N is learning to plan.", goals_next_month: "#N will plan.", classroom_support: "We guide #N.", parental_support: "Ask #N.", closing: "Keep going, #N!" });
const summary = (person: TestPerson, expected_version: number, groups: unknown[], focus_general = "This month the class explored enterprise.") => call<ClassNarrativeResponse>("PUT", `${base()}/summary`, person, { expected_version, focus_general, groups });
const fullSummary = () => [group(3, [ana], wordsFor(" brightly")), group(2, [], wordsFor(""), true), group(1, [budi], wordsFor(" steadily"))];
const done = (person: TestPerson, subject: string) => call<ClassNarrativeResponse>("POST", `${base()}/subjects/${subject}/done`, person);
const summaryDone = (person: TestPerson) => call<ClassNarrativeResponse>("POST", `${base()}/summary/done`, person);
const read = async (person: TestPerson = homeroom) => (await call<ClassNarrativeResponse>("GET", base(), person)).body.data!;
const decide = async (command: string, comment = "") => call<NarrativeApplyResponse>("POST", `${base()}/decision`, editor, { command, comment, expected_version: (await read()).version }, EDITOR);
const student = (id: string) => call<StudentReportResponse>("GET", `${root()}/students/${id}`, homeroom).then((res) => res.body.data!);

describe("the names of the review phases", () => {
  it("names a phase by its place: the editor alone, the reviews counted, the last one the sign-off", () => {
    const names = (count: number) => Array.from({ length: count }, (_, at) => reviewPhaseName(at, count));
    expect(names(1)).toEqual(["Editor Review"]);
    expect(names(2)).toEqual(["Editor Review", "Principal Sign-off"]);
    expect(names(3)).toEqual(["Review 1", "Review 2", "Principal Sign-off"]);
  });

  it("asks the permissions of the document: those of the class reports never stand for those of the IEP", () => {
    const holds = (kind: ReviewKind, permission: Permission) => [ReviewPhaseRole.REVIEW, ReviewPhaseRole.SIGN_OFF].map((role) => holdsRole(kind, role, [permission]));
    expect([Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE, Permission.IEP_MANAGE, Permission.IEP_APPROVE].map((permission) => holds(ReviewKind.CLASS_REPORT, permission))).toEqual([[true, false], [true, false], [false, true], [false, false], [false, false]]);
    expect([Permission.REPORT_MANAGE, Permission.REPORT_APPROVE, Permission.IEP_WRITE, Permission.IEP_MANAGE, Permission.IEP_APPROVE].map((permission) => holds(ReviewKind.IEP_SEMESTER, permission))).toEqual([[false, false], [false, false], [false, false], [true, false], [false, true]]);
  });
});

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
    await call("GET", root(), homeroom);
    // The editor reviews the monthly narratives of the unit.
    await call("GET", root(), editor, undefined, EDITOR);
    await setReviewPhases(classId, "MONTHLY", [editor]);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is written by the writer of each subject: the objectives and the level of every student at each, and no focus of its own", async () => {
    // A monthly narrative needs a Learning Objective added by the homeroom teacher: here the homeroom teacher's own subject.
    const addMath = () => call("POST", `${base()}/learning-objectives`, homeroom, { mode: "SUBJECT", subject_id: math });
    expect((await addMath()).status).toBe(201);
    expect((await addMath()).status).toBe(409);
    expect((await save(artTeacher, math, 1)).status).toBe(403);
    // A monthly subject writes no groups of words.
    expect((await save(homeroom, math, 1, objectivesOf(), "Focus.", { groups: [group(3, [ana], { accomplishments: "x" })] })).status).toBe(400);
    expect((await save(homeroom, math, 1, [{ text: "One", levels: { "00000000-0000-4000-8000-000000000000": 2 } }])).status).toBe(400);
    expect((await save(homeroom, math, 1, [{ text: "One", levels: { [ana]: 4 } }])).status).toBe(400);
    expect((await save(homeroom, math, 1, [{ text: "One", levels: { [ana]: 0 } }])).status).toBe(400);
    const first = await save(homeroom, math, 1);
    expect(first.status).toBe(200);
    expect(first.body.data!.status).toBe("DRAFT");
    const own = first.body.data!.subjects.find((row) => row.subject_id === math)!;
    // The learning focus of a month is the one of the summary: what a subject sends for it is not kept.
    expect(own).toMatchObject({ version: 2, focus: "", can_write: true });
    // The levels are kept by the id the objective was given.
    expect(own.objective_levels).toEqual({ [own.objectives[0]!.id]: { [ana]: 3, [budi]: 1 }, [own.objectives[1]!.id]: { [ana]: 2, [budi]: 1 } });
    expect((await save(homeroom, math, 1)).status).toBe(409);
    expect((await save(homeroom, math, 2)).status).toBe(200);
  });

  it("makes the words and the levels of the report come from the narrative: a form with other values is refused, the rest of the form is not", async () => {
    const url = `${root()}/students/${ana}`;
    const home = { expected_version: 0, highlights: "", areas_of_growth: "Typed by hand.", goals_next_month: "", classroom_support: "", parental_support: "", closing: "" };
    expect((await call("PUT", url, homeroom, home)).status).toBe(404);
    expect((await call("PUT", `${url}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "Typed by hand.", levels: {} })).status).toBe(404);
    const one = (await call<ClassNarrativeResponse>("GET", base(), homeroom)).body.data!.subjects.find((row) => row.subject_id === math)!.objectives[0]!.id;
    expect((await call("PUT", `${url}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "", levels: { [one]: 3 } })).status).toBe(404);
    expect((await call("PUT", `${url}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "", levels: {} })).status).toBe(404);
    expect((await call("PUT", url, homeroom, { ...home, areas_of_growth: "" })).status).toBe(404);
  });

  it("is marked done only when complete: the objectives and a level for every student at every objective", async () => {
    expect((await done(artTeacher, math)).status).toBe(403);
    // A subject that was not written cannot be marked done.
    expect((await done(artTeacher, art)).status).toBe(409);
    expect((await save(artTeacher, art, 0, objectivesOf([{ [ana]: 3 }, { [ana]: 2, [budi]: 1 }]), "")).status).toBe(200);
    // Budi has no level (not even "not assessed") at the first objective.
    expect((await done(artTeacher, art)).status).toBe(409);
    expect((await save(artTeacher, art, 1, objectivesOf([{ [ana]: 3 }, { [ana]: 2, [budi]: 1 }]))).status).toBe(200);
    expect((await done(artTeacher, art)).status).toBe(409);
    expect((await save(artTeacher, art, 2)).status).toBe(200);
    const marked = await done(artTeacher, art);
    expect(marked.status).toBe(200);
    expect(marked.body.data!.status).toBe("DRAFT");
    // Marked as done, it cannot be changed until it is reopened.
    expect((await save(artTeacher, art, 3)).status).toBe(409);
    expect((await call("POST", `${base()}/subjects/${art}/reopen`, artTeacher)).status).toBe(200);
    expect((await done(artTeacher, art)).status).toBe(200);
  });

  it("has a homeroom summary written by the homeroom teacher alone, with the highlights and the parts of the homeroom teacher for each group", async () => {
    expect((await read()).summary).toMatchObject({ version: 0, done: false, has_writer: true, can_write: true, groups: [] });
    // A teacher who only writes a subject sees neither the summary nor the other subjects.
    expect((await read(artTeacher)).summary).toBeNull();
    const art_ = await read(artTeacher);
    expect(art_).toMatchObject({ sees_all: false });
    expect(art_.subjects.map((row) => row.subject_id)).toEqual([art]);
    // Every section is named for them all the same, so a revision of another teacher's subject reads with its name.
    expect(art_.sections.map((row) => row.key).sort()).toEqual([art, math, "summary"].sort());
    expect(art_.sections.find((row) => row.key === math)?.name).toBeTruthy();
    const all = (await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!;
    expect(all.sees_all).toBe(true);
    expect(all.subjects.map((row) => row.subject_id).sort()).toEqual([art, math].sort());
    expect(all.summary).not.toBeNull();
    // The progress counts every subject and the summary, whoever reads it.
    expect(art_.progress).toEqual(all.progress);
    expect((await summary(artTeacher, 0, fullSummary())).status).toBe(403);
    expect((await summary(homeroom, 0, [group(3, [ana], { accomplishments: "x" })])).status).toBe(400);
    expect((await summary(homeroom, 0, [group(3, ["00000000-0000-4000-8000-000000000000"], wordsFor(""))])).status).toBe(400);
    expect((await summaryDone(homeroom)).status).toBe(409);
    const incomplete = await summary(homeroom, 0, [group(3, [ana], wordsFor("")), group(2, [], { highlights: "#N did well." }, true), group(1, [budi], wordsFor(""))]);
    expect(incomplete.status).toBe(200);
    expect(incomplete.body.data!.summary).toMatchObject({ version: 1 });
    expect(incomplete.body.data!.summary!.groups).toEqual(expect.arrayContaining([expect.objectContaining({ level: 2, is_rest: true }), expect.objectContaining({ level: 3, student_ids: [ana] })]));
    // A part is missing from the group of the rest.
    expect((await summaryDone(homeroom)).status).toBe(409);
    expect((await summary(homeroom, 0, fullSummary())).status).toBe(409);
    // The general focus is kept with the summary and is needed to mark it as done.
    expect(incomplete.body.data!.summary).toMatchObject({ focus_general: "This month the class explored enterprise." });
    expect((await summary(homeroom, 1, fullSummary(), "x".repeat(LIMITS.REPORT_FOCUS_GENERAL_MAX + 1))).status).toBe(400);
    expect((await summary(homeroom, 1, fullSummary(), "  ")).status).toBe(200);
    expect((await summaryDone(homeroom)).status).toBe(409);
    expect((await summary(homeroom, 2, fullSummary())).status).toBe(200);
    expect((await summaryDone(artTeacher)).status).toBe(403);
  });

  it("can be written for one student from the start, before the narrative is approved, and goes back to the narrative", async () => {
    const edit = (text: string) => call("PUT", `${root()}/students/${budi}/custom`, homeroom, { field: "parental_support", text, reason: "Needs it." });
    expect((await edit("Own words for Budi.")).status).toBe(200);
    expect((await student(budi)).parental_support).toBe("Own words for Budi.");
    expect((await call("POST", `${root()}/students/${budi}/custom/reset`, homeroom, { field: "parental_support" })).status).toBe(200);
    expect(await prismaClient.classReportCustomEdit.count({ where: { field: "parental_support" } })).toBe(0);
  });

  it("goes to the editor by itself when every subject and the homeroom summary are done, and is then locked", async () => {
    const status = async () => (await read()).status;
    expect((await done(homeroom, math)).status).toBe(200);
    // The summary is not done yet.
    expect(await status()).toBe("DRAFT");
    // The photos are confirmed before the narrative can go: every student has a highlight photo.
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(409);
    await seedReportPhotos(classId, "MONTHLY");
    // Only the homeroom teacher confirms the photos.
    expect((await read(artTeacher)).photos_can_done).toBe(false);
    expect((await read()).photos_can_done).toBe(true);
    expect((await call("POST", `${base()}/photos/done`, artTeacher)).status).toBe(403);
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(200);
    expect((await read()).photos_can_done).toBe(false);
    expect(await status()).toBe("DRAFT");
    const focus = await call<ClassNarrativeResponse>("POST", `${base()}/summary/done?section=focus`, homeroom);
    expect(focus.status).toBe(200);
    expect(focus.body.data).toMatchObject({ status: "DRAFT", summary: { focus_done: true, levels_done: false }, progress: { pending: [{ key: "summary-levels", name: "Levels", writers: expect.any(Array) }] } });
    const expected_version = focus.body.data!.summary!.version;
    expect((await call("PUT", `${base()}/summary`, homeroom, { expected_version, focus_general: "Locked" })).status).toBe(409);
    const savedLevels = await call<ClassNarrativeResponse>("PUT", `${base()}/summary`, homeroom, { expected_version, groups: fullSummary() });
    expect(savedLevels.status).toBe(200);
    expect(savedLevels.body.data!.summary).toMatchObject({ focus_general: "This month the class explored enterprise.", focus_done: true, levels_done: false });
    const last = await call<ClassNarrativeResponse>("POST", `${base()}/summary/done?section=levels`, homeroom);
    expect(last.status).toBe(200);
    expect(last.body.data).toMatchObject({ status: "EDITOR_REVIEW", version: 2 });
    expect(last.body.data!.summary).toMatchObject({ done: true, can_reopen: true });
    expect((await save(homeroom, math, 3)).status).toBe(409);
    expect((await summary(homeroom, 2, fullSummary())).status).toBe(409);
  });

  it("is sent back with a reason only, and opens again for writing", async () => {
    expect((await decide("REQUEST_REVISION")).status).toBe(400);
    expect((await call("POST", `${base()}/decision`, homeroom, { command: "APPROVE", expected_version: 2 })).status).toBe(403);
    expect((await decide("REQUEST_REVISION", "Fix the grammar.")).status).toBe(200);
    const after = await read();
    expect(after.status).toBe("REVISION_REQUESTED");
    // Sent back, every subject and the summary are open again: marking them done sends it to the editor once more.
    expect(after.subjects.every((row) => !row.done)).toBe(true);
    expect(after.summary).toMatchObject({ done: false });
    expect((await save(homeroom, math, 3)).status).toBe(200);
    expect((await call("POST", `${base()}/subjects/${math}/done`, homeroom)).status).toBe(200);
    expect((await call("POST", `${base()}/subjects/${art}/done`, artTeacher)).status).toBe(200);
    expect((await summaryDone(homeroom)).status).toBe(200);
    expect((await read()).status).toBe("EDITOR_REVIEW");
  });

  it("opens for a month whose report was never opened, making the report once", async () => {
    const other = `/api/classes/${classId}/monthly-reports/2026-08/narrative`;
    expect((await call("GET", other, homeroom)).status).toBe(200);
    expect((await call("GET", other, homeroom)).status).toBe(200);
    expect(await prismaClient.classReport.count({ where: { class_id: classId, kind: "MONTHLY", month: new Date("2026-08-01T00:00:00Z") } })).toBe(1);
    await prismaClient.classReport.deleteMany({ where: { class_id: classId, kind: "MONTHLY", month: new Date("2026-08-01T00:00:00Z") } });
  });

  it("lists where every narrative of the class stands, for the pickers", async () => {
    const list = await call<{ kind: string; key: string; status: string }[]>("GET", `/api/classes/${classId}/narratives/status`, homeroom);
    expect(list.status).toBe(200);
    expect(list.body.data).toContainEqual({ kind: "MONTHLY", key: MONTH, status: expect.any(String) });
    expect((await call("GET", `/api/classes/not-an-id/narratives/status`, homeroom)).status).toBe(400);
  });

  it("can be pulled back from the editor by a writer before it is decided: a draft again with only that part open, sent again once it is done", async () => {
    const before = await read();
    expect(before.status).toBe("EDITOR_REVIEW");
    expect(before.subjects.find((row) => row.subject_id === math)).toMatchObject({ done: true, can_reopen: true });
    expect((await call("POST", `${base()}/subjects/${math}/reopen`, editor, undefined, EDITOR)).status).toBe(403);
    const pulled = await call<ClassNarrativeResponse>("POST", `${base()}/summary/reopen?section=levels`, homeroom);
    expect(pulled.status).toBe(200);
    expect(pulled.body.data).toMatchObject({ status: "DRAFT", version: before.version + 1 });
    expect(pulled.body.data!.summary).toMatchObject({ done: false, focus_done: true, levels_done: false });
    expect(pulled.body.data!.subjects.every((row) => row.done)).toBe(true);
    // The decision the editor was about to make is refused: the narrative moved on.
    expect((await call("POST", `${base()}/decision`, editor, { command: "APPROVE", comment: "", expected_version: before.version }, EDITOR)).status).toBe(409);
    const again = await call<ClassNarrativeResponse>("POST", `${base()}/summary/done?section=levels`, homeroom);
    expect(again.body.data).toMatchObject({ status: "EDITOR_REVIEW", version: before.version + 2 });
    const trail = await call<{ decision: string }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data!.slice(0, 2).map((row) => row.decision)).toEqual(["SUBMITTED", "WITHDRAWN"]);
  });

  it("takes an unclear point as answered: the writer's question is kept apart from the editor's words, and Done sends it back to the editor", async () => {
    const asked = await call("POST", `${base()}/decision`, editor, { command: "REQUEST_REVISION", comment: "WDYM?\nShorter.", expected_version: (await read()).version, targets: [{ scope: "SUMMARY" }, { scope: "SUBJECT", subject_id: math }], revision_items: [{ target: { scope: "SUMMARY" }, comment: "WDYM?" }, { target: { scope: "SUBJECT", subject_id: math }, comment: "Shorter." }] }, EDITOR);
    expect(asked.status).toBe(200);
    expect(asked.status).toBe(200);
    const request = (await call<NarrativeReviewResponse[]>("GET", `${base()}/reviews`, homeroom)).body.data![0]!;
    const mark = (index: number, body: object) => call("POST", `${base()}/revision-items/${request.id}/${index}`, homeroom, body);
    expect((await mark(0, { status: "UNCLEAR", note: "" })).status).toBe(400);
    expect((await mark(0, { status: "UNCLEAR", note: "Which part?" })).status).toBe(200);
    expect((await mark(1, { status: "RESOLVED" })).status).toBe(200);

    const items = (await call<NarrativeReviewResponse[]>("GET", `${base()}/reviews`, homeroom)).body.data!.find((row) => row.id === request.id)!.items!;
    expect(items[0]).toMatchObject({ comment: "WDYM?", status: "UNCLEAR", question: { text: "Which part?", by: expect.any(String) } });
    expect(items[1]).toMatchObject({ comment: "Shorter.", status: "RESOLVED" });

    const finish = async () => {
      const now = await read();
      for (const row of now.subjects.filter((subject) => !subject.done)) expect((await done(row.subject_id === art ? artTeacher : homeroom, row.subject_id)).status).toBe(200);
      if (now.summary && !now.summary.done) expect((await summaryDone(homeroom)).status).toBe(200);
      expect((await read()).status).toBe("EDITOR_REVIEW");
    };
    await finish();

    // The editor answers the unclear point before deciding: neither Approve nor a revision that leaves it out goes.
    const decision = async (body: object) => call("POST", `${base()}/decision`, editor, { expected_version: (await read()).version, ...body }, EDITOR);
    const blocked = await decision({ command: "APPROVE", comment: "" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.errors).toBe("Reply to or close every unclear point first");
    const other = { target: { scope: "SUBJECT", subject_id: math }, comment: "Else." };
    expect((await decision({ command: "REQUEST_REVISION", comment: "Else.", targets: [other.target], revision_items: [other] })).status).toBe(409);
    // A reply is a point of the next request, on the same words; the point it answers is marked replied.
    const reply = { target: { scope: "SUMMARY" }, comment: "The first sentence.", reply_to: { review_id: request.id, item_index: 0 } };
    expect((await decision({ command: "REQUEST_REVISION", comment: "The first sentence.", targets: [reply.target], revision_items: [reply] })).status).toBe(200);
    const after = (await call<NarrativeReviewResponse[]>("GET", `${base()}/reviews`, homeroom)).body.data!;
    expect(after.find((row) => row.id === request.id)!.items![0]).toMatchObject({ status: "REPLIED", replied_in: after[0]!.id });

    // Asked again, the editor may instead keep the words and close the point.
    expect((await call("POST", `${base()}/revision-items/${after[0]!.id}/0`, homeroom, { status: "UNCLEAR", note: "Still unsure." })).status).toBe(200);
    await finish();
    const close = (person: TestPerson, permissions?: Permission[]) => call("POST", `${base()}/revision-items/${after[0]!.id}/0/close`, person, undefined, permissions);
    expect((await close(homeroom)).status).toBe(403);
    expect((await close(editor, EDITOR)).status).toBe(200);
    expect((await close(editor, EDITOR)).status).toBe(409);
    const closed = (await call<NarrativeReviewResponse[]>("GET", `${base()}/reviews`, homeroom)).body.data!.find((row) => row.id === after[0]!.id)!.items![0]!;
    expect(closed).toMatchObject({ status: "CLOSED", closed: { by: expect.any(String) } });
  });

  it("cannot be written for one student while the editor holds the narrative", async () => {
    const edit = (person: TestPerson) => call("PUT", `${root()}/students/${ana}/custom`, person, { field: "highlights", text: "Own.", reason: "Needs it." });
    expect((await edit(homeroom)).status).toBe(409);
  });

  it("takes a point about the photos of one student: nothing else opens, the homeroom teacher resolves it, and it goes back to the editor", async () => {
    const send = async (target: object) => call("POST", `${base()}/decision`, editor, { command: "REQUEST_REVISION", comment: "Use a clearer photo.", expected_version: (await read()).version, targets: [target], revision_items: [{ target, comment: "Use a clearer photo." }] }, EDITOR);
    expect((await send({ scope: "PHOTO" })).status).toBe(400);
    expect((await send({ scope: "PHOTO", student_id: crypto.randomUUID() })).status).toBe(400);
    expect((await send({ scope: "PHOTO", student_id: ana })).status).toBe(200);
    const after = await read();
    expect(after.status).toBe("REVISION_REQUESTED");
    // The photos stay open while it is sent back, so no part is opened for writing.
    expect(after.subjects.every((row) => row.done)).toBe(true);
    expect(after.summary).toMatchObject({ done: true });
    const request = (await call<{ id: string }[]>("GET", `${base()}/reviews`, homeroom)).body.data![0]!;
    expect((await call("POST", `${base()}/revision-items/${request.id}/0`, artTeacher, { status: "RESOLVED" })).status).toBe(403);
    // Photos reopened for the change: resolving the point and reading the narrative do not send it without a new confirmation.
    expect((await call("POST", `${base()}/photos/reopen`, artTeacher)).status).toBe(403);
    expect((await call("POST", `${base()}/photos/reopen`, homeroom)).status).toBe(200);
    expect((await call("POST", `${base()}/revision-items/${request.id}/0`, homeroom, { status: "RESOLVED" })).status).toBe(200);
    expect((await read()).status).toBe("REVISION_REQUESTED");
    expect((await read()).status).toBe("REVISION_REQUESTED");
    expect((await call("POST", `${base()}/photos/done`, artTeacher)).status).toBe(403);
    expect((await call("POST", `${base()}/photos/done`, homeroom)).status).toBe(200);
    expect((await read()).status).toBe("EDITOR_REVIEW");
  });

  it("is approved with others from the tracker one by one, each telling why it was not", async () => {
    const mine = { version: (await read()).version };
    const approve = (items: object[], person = editor, permissions = EDITOR) => call<{ approved: boolean; error: string | null }[]>("POST", "/api/class-reports/narratives/approve", person, { items }, permissions);
    expect((await approve([])).status).toBe(400);
    expect((await approve([{ class_id: classId, kind: "MONTHLY", key: "not-a-month", expected_version: 1 }])).status).toBe(400);
    const results = await approve([
      { class_id: classId, kind: "MONTHLY", key: MONTH, expected_version: mine.version + 5 },
      // A month the class has no narrative for.
      { class_id: classId, kind: "MONTHLY", key: "2026-08", expected_version: 1 },
    ]);
    expect(results.status).toBe(200);
    expect(results.body.data!.map((row) => row.approved)).toEqual([false, false]);
    expect(results.body.data!.map((row) => row.error)).toEqual(["The data changed, reload and try again", "The narrative has not been started"]);
    // A writer is not a reviewer of the phase: nothing is approved.
    expect((await approve([{ class_id: classId, kind: "MONTHLY", key: MONTH, expected_version: mine.version }], homeroom, WRITER)).body.data![0]!.approved).toBe(false);
    expect((await read()).status).toBe("EDITOR_REVIEW");
  });

  it("is not decided by a reviewer who teaches the class: another reviewer does, or nobody when none is left, and the tracker does not wait for them", async () => {
    const { id: _id, created_at: _created, updated_at: _updated, ...row } = await prismaClient.teachingAssignment.findFirstOrThrow({ where: { class_id: classId, role: TeacherRole.HOMEROOM } });
    const added = await prismaClient.teachingAssignment.create({ data: { ...row, role: TeacherRole.SUPPORTING_HOMEROOM, member_person_id: editor.sub, member_central_id: "nar-editor-teaches", member_email: editor.email, member_name: "Editor" } });
    const asEditor = async () => (await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!;
    const waiting = async () => (await call<{ items: { class: { id: string }; report: { review: { waiting_for_me: boolean } | null } }[] }>("GET", `/api/class-reports/tracker?month=${MONTH}`, editor, undefined, EDITOR)).body.data!.items.find((item) => item.class.id === classId)!.report.review!.waiting_for_me;
    try {
      expect(await asEditor()).toMatchObject({ status: "EDITOR_REVIEW", can_decide: false, teaches_class: true });
      const refused = await decide("APPROVE");
      expect(refused.status).toBe(403);
      expect(refused.body.errors).toBe("You teach this class, so another reviewer decides on its narrative");
      expect(await waiting()).toBe(false);
      // The editor is the only reviewer of the phase: nobody takes over, not even whoever manages and approves reports.
      expect((await asEditor()).review.blocked).toBe(ReviewBlock.NO_REVIEWER_LEFT);
      const manager = people.create("nar-manager");
      const MANAGER = [...EDITOR, Permission.REPORT_APPROVE];
      const stuck = await call<NarrativeApplyResponse>("POST", `${base()}/decision`, manager, { command: "APPROVE", comment: "", expected_version: (await read()).version }, MANAGER);
      expect(stuck.status).toBe(409);
      expect(stuck.body.errors).toBe("Every reviewer of this phase teaches this class, so nobody can approve it. Ask whoever manages reports to add another reviewer in Report Setup");
    } finally {
      await prismaClient.teachingAssignment.delete({ where: { id: added.id } });
    }
    expect(await asEditor()).toMatchObject({ can_decide: true, teaches_class: false });
    expect(await waiting()).toBe(true);
  });

  it("resets a part written before any narrative was saved: it goes back to empty", async () => {
    const other = `/api/classes/${classId}/monthly-reports/2026-08`;
    await call("GET", other, homeroom);
    const own = { field: "closing", text: "Own closing.", reason: "Needs it." };
    expect((await call("PUT", `${other}/students/${ana}/custom`, homeroom, own)).status).toBe(200);
    // The list carries the words now in the report, and the new ones after the part is written again.
    expect((await call<{ text: string }[]>("GET", `${other}/custom-edits`, homeroom)).body.data!.map((row) => row.text)).toEqual(["Own closing."]);
    expect((await call("PUT", `${other}/students/${ana}/custom`, homeroom, { ...own, text: "Changed closing." })).status).toBe(200);
    expect((await call<{ text: string }[]>("GET", `${other}/custom-edits`, homeroom)).body.data!.map((row) => row.text)).toEqual(["Changed closing."]);
    const back = await call<StudentReportResponse>("POST", `${other}/students/${ana}/custom/reset`, homeroom, { field: "closing" });
    expect(back.status).toBe(200);
    expect(back.body.data!.closing).toBe("");
    expect((await call<unknown[]>("GET", `${other}/custom-edits`, homeroom)).body.data).toEqual([]);
    await prismaClient.classReport.deleteMany({ where: { class_id: classId, kind: "MONTHLY", month: new Date("2026-08-01T00:00:00Z") } });
  });

  it("goes through the phases of the review of the unit, each passing when all its reviewers approved, and goes back to the writers from any phase", async () => {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    const unitId = klass.grade.unit_id!;
    const chain = `/api/units/${unitId}/review-chain`;
    const VICE = [Permission.REPORT_READ, Permission.REPORT_REVIEW, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const PRINCIPAL = [Permission.REPORT_READ, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const vice = people.create("nar-vice");
    const principal = people.create("nar-principal");
    const idOf = async (person: TestPerson, permissions: Permission[]) => {
      await call("GET", base(), person, undefined, permissions);
      return (await prismaClient.user.findFirstOrThrow({ where: { email: person.email }, select: { id: true } })).id;
    };
    const [editorId, viceId, principalId, homeroomId] = [await idOf(editor, EDITOR), await idOf(vice, VICE), await idOf(principal, PRINCIPAL), await idOf(homeroom, WRITER)];
    const as = async (person: TestPerson, permissions: Permission[], command: string, comment = "") => call<unknown>("POST", `${base()}/decision`, person, { command, comment, expected_version: (await read()).version }, permissions);
    const phases = (...groups: string[][]) => ({ phases: groups.map((reviewer_ids) => ({ reviewer_ids })) });
    const approvals = () => prismaClient.classNarrativeApproval.count({ where: { narrative: { class_id: classId, kind: "MONTHLY" } } });
    // Who can be chosen: people of the unit, or who see every unit, who review reports (report.manage, report.review) or sign them off
    // (report.approve); a teacher who only reads and writes them is not offered.
    const candidates = await call<{ id: string; can_review: boolean; can_sign_off: boolean }[]>("GET", `/api/units/${unitId}/review-candidates`, editor, undefined, EDITOR);
    expect(candidates.body.data!.map((row) => row.id)).toEqual(expect.arrayContaining([editorId, viceId, principalId]));
    expect(candidates.body.data!.map((row) => row.id)).not.toContain(homeroomId);
    const flags = (id: string) => candidates.body.data!.find((row) => row.id === id);
    expect([flags(editorId), flags(viceId), flags(principalId)]).toMatchObject([{ can_review: true, can_sign_off: false }, { can_review: true, can_sign_off: false }, { can_review: true, can_sign_off: true }]);
    expect((await call("GET", `/api/units/${unitId}/review-candidates`, homeroom)).status).toBe(403);
    // A chain has phases with reviewers, each person once, and only people who can review.
    expect((await call("PUT", chain, editor, { phases: [] }, EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, editor, phases([]), EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, editor, phases([editorId, editorId], [principalId]), EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, editor, phases([editorId], [editorId]), EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, editor, phases([homeroomId], [principalId]), EDITOR)).status).toBe(400);
    // A review with nobody to sign off is not saved, nor a sign-off by someone who only reviews.
    const lone = await call("PUT", chain, editor, phases([editorId]), EDITOR);
    expect([lone.status, lone.body.errors]).toEqual([400, expect.stringContaining("Principal Sign-off")]);
    expect((await call("PUT", chain, editor, phases([editorId], [viceId]), EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, editor, phases(["00000000-0000-4000-8000-000000000000"], [principalId]), EDITOR)).status).toBe(400);
    expect((await call("PUT", chain, homeroom, phases([editorId], [principalId]))).status).toBe(403);
    const set = await call<{ unit_id: string; phases: { position: number; reviewers: { id: string }[] }[] }>("PUT", chain, editor, phases([editorId, viceId], [principalId]), EDITOR);
    expect(set.status).toBe(200);
    expect(set.body.data!.phases.map((phase) => [phase.position, phase.reviewers.map((row) => row.id).sort()])).toEqual([[0, [editorId, viceId].sort()], [1, [principalId]]]);
    expect((await read()).review).toMatchObject({ phase: 0, phases: [{ position: 0, reviewers: [{ approved: false }, { approved: false }] }, { position: 1, reviewers: [{ approved: false }] }] });
    // Only a reviewer of the phase that holds the narrative may decide.
    expect((await as(principal, PRINCIPAL, "APPROVE")).status).toBe(403);
    expect((await as(homeroom, WRITER, "APPROVE")).status).toBe(403);
    // The photos are the audit before the last phase: the first phase approves the words while a student has no highlight photo.
    // The phase passes only when both reviewers approved, and nobody approves twice.
    expect((await as(editor, EDITOR, "APPROVE")).status).toBe(200);
    expect(await read()).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 0 } });
    // Once a reviewer acted, the writer can no longer pull it back: a change goes through a revision.
    const held = await read();
    expect(held.summary?.can_reopen).toBe(false);
    expect(held.subjects.every((row) => !row.can_reopen)).toBe(true);
    expect((await call("POST", `${base()}/summary/reopen`, homeroom)).status).toBe(409);
    expect((await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!.can_decide).toBe(false);
    expect((await call<ClassNarrativeResponse>("GET", base(), vice, undefined, VICE)).body.data!.can_decide).toBe(true);
    expect((await as(editor, EDITOR, "APPROVE")).status).toBe(409);
    expect((await as(vice, VICE, "APPROVE")).status).toBe(200);
    expect((await read()).review.phase).toBe(1);
    // Those of the earlier phase have no say in the next one.
    expect((await as(editor, EDITOR, "APPROVE")).status).toBe(403);
    expect((await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { status: true } })).status).not.toBe("APPROVED");
    // The last phase sends it back to the writers, to start again from the first phase with no approvals left.
    expect((await as(principal, PRINCIPAL, "REQUEST_REVISION", "Redo.")).status).toBe(200);
    expect(await read()).toMatchObject({ status: "REVISION_REQUESTED", review: { phase: null } });
    expect(await approvals()).toBe(0);
    const trail = await call<{ decision: string; phase: number | null }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data!.slice(0, 3).map((row) => [row.decision, row.phase])).toEqual([["REVISION_REQUESTED", 1], ["APPROVED", 0], ["APPROVED", 0]]);
    // Changing the chain while the narrative is with the editor starts its review again from the first phase.
    await prismaClient.classNarrative.updateMany({ where: { class_id: classId, kind: "MONTHLY" }, data: { status: "EDITOR_REVIEW", review_phase: 0 } });
    expect((await call("PUT", chain, editor, phases([editorId, viceId], [principalId]), EDITOR)).status).toBe(200);
    expect((await as(editor, EDITOR, "APPROVE")).status).toBe(200);
    expect((await call("PUT", chain, editor, phases([editorId], [principalId]), EDITOR)).status).toBe(200);
    expect(await approvals()).toBe(0);
    expect((await read()).review.phase).toBe(0);
    // Phases are kept per kind of document: those of the IEP do not touch those of the class report, and a reviewer of the IEP must read the IEP.
    const iepChain = (...ids: string[][]) => call<{ kind: string; phases: { name: string }[] }>("PUT", chain, editor, { kind: "IEP_MONTHLY", ...phases(...ids) }, EDITOR);
    const allow = (id: string, ...permissions: Permission[]) => prismaClient.user.updateMany({ where: { id }, data: { permissions: { push: permissions } } });
    // The permissions of the class reports are not enough, nor is reading the IEP.
    await allow(viceId, Permission.IEP_READ);
    await allow(principalId, Permission.IEP_READ);
    expect((await iepChain([viceId], [principalId])).status).toBe(400);
    await allow(viceId, Permission.IEP_MANAGE);
    await allow(principalId, Permission.IEP_APPROVE);
    expect((await iepChain([viceId])).status).toBe(400);
    const swapped = await iepChain([principalId], [viceId]);
    expect([swapped.status, (swapped.body as { errors?: string }).errors]).toEqual([400, "A reviewer of this phase does not have the permission it needs: iep.manage to review, iep.approve to sign off"]);
    const saved = await iepChain([viceId], [principalId]);
    expect([saved.status, saved.body.data?.kind, saved.body.data?.phases.map((phase) => phase.name)]).toEqual([200, "IEP_MONTHLY", ["Editor Review", "Principal Sign-off"]]);
    expect(await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: "IEP_MONTHLY" } })).toBe(2);
    expect(await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: "CLASS_REPORT" } })).toBe(2);
    // The same person may review a class report and an IEP report: one phase list per kind.
    const both = await call<{ kind: string }>("PUT", chain, editor, phases([editorId, viceId], [principalId]), EDITOR);
    expect(both.status).toBe(200);
    expect(await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: "IEP_MONTHLY" } })).toBe(2);
    // The Mid Semester and the Semester reports each have their own chain, its phases named by their place: the last one is the sign-off of the
    // principal. Setting them leaves the monthly narrative with the editor where it is.
    const before = await read();
    // Each phase asks for its permission: the sign-off report.approve, the review report.manage or report.review.
    const wrong = await call("PUT", chain, editor, { kind: "CLASS_MID_SEMESTER", phases: [{ reviewer_ids: [viceId] }, { reviewer_ids: [editorId] }] }, EDITOR);
    expect([wrong.status, wrong.body.errors]).toEqual([400, "A reviewer of this phase does not have the permission it needs: report.manage or report.review to review, report.approve to sign off"]);
    const mid = await call<{ kind: string; phases: { name: string | null; reviewers: { id: string }[] }[] }>("PUT", chain, editor, { kind: "CLASS_MID_SEMESTER", phases: [{ reviewer_ids: [viceId] }, { reviewer_ids: [principalId] }] }, EDITOR);
    expect(mid.status).toBe(200);
    expect(mid.body.data!.phases.map((phase) => [phase.name, phase.reviewers.map((row) => row.id)])).toEqual([["Editor Review", [viceId]], ["Principal Sign-off", [principalId]]]);
    const semesterChain = await call<{ phases: { name: string | null }[] }>("PUT", chain, editor, { kind: "CLASS_SEMESTER", phases: [{ reviewer_ids: [editorId] }, { reviewer_ids: [viceId] }, { reviewer_ids: [principalId] }] }, EDITOR);
    expect(semesterChain.body.data!.phases.map((phase) => phase.name)).toEqual(["Review 1", "Review 2", "Principal Sign-off"]);
    expect(await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: "CLASS_MID_SEMESTER" } })).toBe(2);
    // A name is not given by hand.
    expect((await call("PUT", chain, editor, { kind: "CLASS_SEMESTER", phases: [{ name: "Sign", reviewer_ids: [viceId] }] }, EDITOR)).status).toBe(400);
    expect(await read()).toMatchObject({ status: before.status, version: before.version, review: { phase: before.review.phase } });
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: { in: ["CLASS_MID_SEMESTER", "CLASS_SEMESTER"] } } });
    const iepCandidates = await call<{ id: string; can_review: boolean; can_sign_off: boolean }[]>("GET", `/api/units/${unitId}/review-candidates?kind=IEP_MONTHLY`, editor, undefined, EDITOR);
    // Only who holds iep.manage or iep.approve, and each for its own phase.
    expect(iepCandidates.body.data!.filter((row) => [viceId, principalId, editorId].includes(row.id)).map((row) => [row.id, row.can_review, row.can_sign_off]).sort()).toEqual([[viceId, true, false], [principalId, false, true]].sort());
    expect(iepCandidates.body.data!.map((row) => row.id)).not.toContain(homeroomId);
    expect((await call("GET", `/api/units/${unitId}/review-candidates?kind=NOPE`, editor, undefined, EDITOR)).status).toBe(400);
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: "IEP_MONTHLY" } });
    await call("PUT", chain, editor, phases([editorId], [principalId]), EDITOR);
    // A unit with no phases for the report decides nothing on it until they are set: the narrative waits with the editor.
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId } });
    expect((await read()).review).toEqual({ phases: [{ position: 0, name: null, reviewers: [] }], phase: 0, blocked: ReviewBlock.NO_PHASES });
    expect((await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!.can_decide).toBe(false);
    const unset = await as(editor, EDITOR, "APPROVE");
    expect([unset.status, unset.body.errors]).toEqual([409, "No review phases are set for this report type in this unit yet. Ask whoever manages reports to set them in Report Setup"]);
    expect((await as(vice, VICE, "REQUEST_REVISION", "Redo.")).status).toBe(409);
    expect((await read()).status).toBe("EDITOR_REVIEW");
    await setReviewPhases(classId, "MONTHLY", [editor]);
    expect((await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!.can_decide).toBe(true);
  });

  it("waits at the sign-off while nobody is set to sign off, never approved, and goes on by itself once someone is", async () => {
    const SIGNING = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const signing = people.create("nar-signing-late");
    await call("GET", base(), signing, undefined, SIGNING);
    const idOf = async (person: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: person.sub }, select: { id: true } })).id;
    const [editorId, signingId] = [await idOf(editor), await idOf(signing)];
    const unitId = (await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } })).grade.unit_id!;
    const monthly = async () => (await call<{ units: { id: string; chains: { kind: string; missing: string | null; waiting: object[]; classes: string[] }[] }[] }>("GET", "/api/grades", editor, undefined, EDITOR)).body.data!.units.find((unit) => unit.id === unitId)!.chains.find((chain) => chain.kind === "CLASS_REPORT")!;
    // A chain saved with a lone review, from before a sign-off was asked for.
    await setReviewPhases(classId, "MONTHLY", [editor]);
    expect((await read()).review).toMatchObject({ phase: 0, blocked: null, phases: [{ name: "Editor Review" }, { name: "Principal Sign-off", reviewers: [] }] });
    expect(await monthly()).toMatchObject({ missing: ReviewBlock.NO_SIGN_OFF, waiting: [], classes: [] });
    expect((await decide("APPROVE")).status).toBe(200);
    expect(await read()).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 1, blocked: ReviewBlock.NO_SIGN_OFF } });
    expect((await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { status: true } })).status).not.toBe("APPROVED");
    expect(await monthly()).toMatchObject({ waiting: [{ month: MONTH, count: 1 }] });
    const nobody = await call("POST", `${base()}/decision`, signing, { command: "APPROVE", comment: "", expected_version: (await read()).version }, SIGNING);
    expect([nobody.status, nobody.body.errors]).toEqual([409, "Nobody is set to sign off this report type yet. Ask whoever manages reports to set the Principal Sign-off in Report Setup"]);

    // Someone set who can no longer sign off is nobody.
    await setReviewPhases(classId, "MONTHLY", [editor], [homeroom]);
    expect((await read()).review.blocked).toBe(ReviewBlock.NO_SIGN_OFF);
    await setReviewPhases(classId, "MONTHLY", [editor]);

    // Completed with the same review: the approval given stays, and the sign-off has its turn and is told, with nothing asked of the teacher.
    const set = await call("PUT", `/api/units/${unitId}/review-chain`, editor, { phases: [{ reviewer_ids: [editorId] }, { reviewer_ids: [signingId] }] }, EDITOR);
    expect(set.status).toBe(200);
    expect(await read()).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 1, blocked: null } });
    expect((await call<ClassNarrativeResponse>("GET", base(), signing, undefined, SIGNING)).body.data!.can_decide).toBe(true);
    expect(await prismaClient.userNotification.count({ where: { recipient_id: signingId, class_id: classId, kind: UserNotificationKind.CLASS_REPORT_REVIEW_ADVANCED } })).toBe(1);
    expect(await monthly()).toMatchObject({ missing: null, waiting: [] });
    // Whoever only reviews does not sign off.
    expect((await decide("APPROVE")).status).toBe(403);

    // A class with its own phases keeps its place when those of the unit change, and is named while it has no sign-off.
    await prismaClient.classReviewPhase.create({ data: { class_id: classId, kind: "CLASS_REPORT", position: 0, reviewers: { create: [{ user_id: editorId }] } } });
    const own = await read();
    const other = people.create("nar-other-editor");
    await call("GET", base(), other, undefined, EDITOR);
    const otherId = await idOf(other);
    expect((await call("PUT", `/api/units/${unitId}/review-chain`, editor, { phases: [{ reviewer_ids: [otherId] }, { reviewer_ids: [signingId] }] }, EDITOR)).status).toBe(200);
    expect((await read()).version).toBe(own.version);
    expect(await monthly()).toMatchObject({ missing: null, waiting: [], classes: ["Class 1a"] });
    await prismaClient.classReviewPhase.deleteMany({ where: { class_id: classId } });
    // Another reviewer starts the review again from the first phase.
    expect((await call("PUT", `/api/units/${unitId}/review-chain`, editor, { phases: [{ reviewer_ids: [editorId] }, { reviewer_ids: [signingId] }] }, EDITOR)).status).toBe(200);
    expect((await read()).review.phase).toBe(0);
  });

  it("keeps the phases per period: a later version starts from its month, leaves earlier months alone, and can be taken away", async () => {
    const unitId = (await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } })).grade.unit_id!;
    const chain = `/api/units/${unitId}/review-chain`;
    const SIGNING = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const ROLLING = [Permission.REPORT_READ, Permission.REPORT_REVIEW, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const rolling = people.create("nar-rolling");
    await call("GET", base(), rolling, undefined, ROLLING);
    const idOf = async (person: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: person.sub }, select: { id: true } })).id;
    const signing = signer;
    await call("GET", base(), signing, undefined, SIGNING);
    const [editorId, rollingId, signingId] = [await idOf(editor), await idOf(rolling), await idOf(signing)];
    const by = (id: string) => [{ reviewer_ids: [id] }, { reviewer_ids: [signingId] }];
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: "CLASS_REPORT" } });
    await setReviewPhases(classId, "MONTHLY", [editor], [signing]);
    type Chain = { versions: { effective_from: string | null; phases: { reviewers: { id: string }[] }[] }[] };
    const put = (body: object) => call<Chain>("PUT", chain, editor, body, EDITOR);
    const reviewers = async () => (await read()).review.phases.flatMap((phase) => phase.reviewers.map((row) => row.id));
    const before = await read();
    expect(before.status).toBe("EDITOR_REVIEW");

    // From the month after: the narrative of this month keeps its phases and where it stands.
    const later = await put({ effective_from: "2026-11", phases: by(rollingId) });
    expect(later.status).toBe(200);
    expect(later.body.data!.versions.map((version) => [version.effective_from, version.phases.flatMap((phase) => phase.reviewers.map((row) => row.id))])).toEqual([
      [null, [editorId, signingId]],
      ["2026-11", [rollingId, signingId]],
    ]);
    expect((await read()).version).toBe(before.version);
    expect(await reviewers()).toEqual([editorId, signingId]);

    // From this month: the narrative is reviewed by the new phases, from the first one again.
    expect((await put({ effective_from: MONTH, phases: by(rollingId) })).status).toBe(200);
    expect((await read()).version).toBe(before.version + 1);
    expect(await reviewers()).toEqual([rollingId, signingId]);
    expect((await call<ClassNarrativeResponse>("GET", base(), rolling, undefined, ROLLING)).body.data!.can_decide).toBe(true);
    expect((await call<ClassNarrativeResponse>("GET", base(), editor, undefined, EDITOR)).body.data!.can_decide).toBe(false);
    const tracker = await call<{ items: { class: { id: string }; report: { review: { waiting_for_me: boolean } | null } }[] }>("GET", `/api/class-reports/tracker?month=${MONTH}`, rolling, undefined, ROLLING);
    expect(tracker.body.data!.items.find((item) => item.class.id === classId)!.report.review?.waiting_for_me).toBe(true);

    // Taken away, the month goes back to the version before it.
    expect((await put({ effective_from: MONTH, phases: [] })).status).toBe(200);
    expect(await reviewers()).toEqual([editorId, signingId]);
    expect((await read()).version).toBe(before.version + 2);
    expect((await put({ effective_from: MONTH, phases: [] })).status).toBe(404);
    // The first version always has phases.
    expect((await put({ phases: [] })).status).toBe(400);

    // A month, at most a year ahead; none for the IEP; a Mid Semester or Semester chain starts at the start of a semester.
    expect((await put({ effective_from: "2026-13", phases: by(rollingId) })).status).toBe(400);
    const now = new Date();
    const far = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 14, 1)).toISOString().slice(0, 7);
    const tooFar = await put({ effective_from: far, phases: by(rollingId) });
    expect([tooFar.status, tooFar.body.errors]).toEqual([400, "Effective From can be at most 12 months ahead"]);
    expect((await put({ kind: "IEP_MONTHLY", effective_from: "2026-11", phases: [{ reviewer_ids: [editorId] }] })).status).toBe(400);
    const semester = await prismaClient.semester.findFirstOrThrow({ orderBy: { start_date: "asc" }, select: { start_date: true } });
    const startMonth = semester.start_date.toISOString().slice(0, 7);
    const offMonth = new Date(Date.UTC(semester.start_date.getUTCFullYear(), semester.start_date.getUTCMonth() + 2, 1)).toISOString().slice(0, 7);
    const off = await put({ kind: "CLASS_MID_SEMESTER", effective_from: offMonth, phases: by(rollingId) });
    expect([off.status, off.body.errors]).toEqual([400, "Mid Semester and Semester phases start at the start of a semester"]);
    expect((await put({ kind: "CLASS_MID_SEMESTER", effective_from: startMonth, phases: by(rollingId) })).status).toBe(200);

    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: "CLASS_MID_SEMESTER" } });
    expect((await put({ effective_from: "2026-11", phases: [] })).status).toBe(200);
    expect((await read()).review.phase).toBe(0);
  });

  it("when approved is put into every student, except a part written for a student with a reason, and schedules the report", async () => {
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    const budiRow = await prismaClient.studentReport.upsert({ where: { report_id_student_id: { report_id: report.id, student_id: budi } }, create: { report_id: report.id, student_id: budi, version: 0, closing: "Mine." }, update: { closing: "Mine." }, select: { id: true } });
    await prismaClient.classReportCustomEdit.create({ data: { student_report_id: budiRow.id, subject_key: "", field: "closing", reason: "A special closing.", edited_by_id: (await seedAuthorId()) } });
    // A focus kept on a subject before the month had one focus does not reach the report.
    await prismaClient.classNarrativeSubject.updateMany({ where: { subject_id: math, narrative: { class_id: classId, kind: "MONTHLY" } }, data: { focus: "Old focus of Math." } });
    // Reviewed, it reaches no student until it is signed off.
    const passed = await decide("APPROVE");
    expect(passed.status).toBe(200);
    expect(passed.body.data ?? null).toBeNull();
    const HEAD = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
    const done = await call<NarrativeApplyResponse>("POST", `${base()}/decision`, signer, { command: "APPROVE", comment: "", expected_version: (await read()).version }, HEAD);
    expect(done.status).toBe(200);
    expect(done.body.data).toEqual({ written: expect.any(Number), kept: 1, too_long: 0 });
    expect((await prismaClient.classReportSubject.findFirstOrThrow({ where: { report_id: report.id, subject_id: math }, select: { focus: true } })).focus).not.toBe("Old focus of Math.");
    // The objectives the narrative wrote become the ones of the report, with the ids it gave them.
    const objectives = (await prismaClient.classReportSubject.findFirstOrThrow({ where: { report_id: report.id, subject_id: math }, select: { objectives: true } })).objectives as { id: string; text: string }[];
    expect(objectives.map((objective) => objective.text)).toEqual(["One", "Two"]);
    // Each student has the level the narrative gave at each objective.
    const levelsOf = async (studentId: string, subject = math) => (await prismaClient.studentReportSubject.findFirstOrThrow({ where: { subject_id: subject, student_report: { student_id: studentId, report_id: report.id } }, select: { levels: true } })).levels;
    expect(await levelsOf(ana)).toEqual({ [objectives[0]!.id]: 3, [objectives[1]!.id]: 2 });
    expect(await levelsOf(budi)).toEqual({ [objectives[0]!.id]: 1, [objectives[1]!.id]: 1 });
    const anaReport = await student(ana);
    expect(anaReport).toMatchObject({ highlights: "ana shone brightly.", areas_of_growth: "ana is learning to plan.", closing: "Keep going, ana!" });
    expect(anaReport.subjects.find((row) => row.subject.id === math)!.highlight).toBe("");
    const budiReport = await student(budi);
    expect(budiReport).toMatchObject({ highlights: "budi shone steadily.", closing: "Mine." });
    const after = await prismaClient.classReport.findUniqueOrThrow({ where: { id: report.id }, select: { status: true, delivery_state: true, focus_general: true } });
    expect(after).toEqual({ status: "APPROVED", delivery_state: "SCHEDULED", focus_general: "This month the class explored enterprise." });
    // The names of the subject scales are kept as they were when it was approved.
    expect((await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { subject_scales: true } })).subject_scales).toEqual({ BEGINNER: ["Beginner", "Developing", "Achieved"], EXPLORING: ["Exploring", "Emerging", "Thriving"] });
    // The Final Check: every student had a highlight photo before it was approved, so nothing holds the report back.
    expect((await read()).delivery).toMatchObject({ state: "SCHEDULED", photos: { have: 2, total: 2 } });
    const trail = await call<{ decision: string }[]>("GET", `${base()}/reviews`, homeroom);
    expect(trail.body.data![0]!.decision).toBe("APPROVED");
    expect((await decide("APPROVE")).status).toBe(409);
  });

  it("once approved, a part cannot be written for one student nor reset, and the list shows what was kept as read with the narrative", async () => {
    const custom = `${root()}/students/${ana}/custom`;
    const own = { field: "highlights", text: "Ana did something special.", reason: "She led the project." };
    expect((await call("PUT", custom, homeroom, own)).status).toBe(409);
    expect((await call("POST", `${custom}/reset`, editor, { field: "highlights" }, EDITOR)).status).toBe(409);
    const list = await call<{ reason: string }[]>("GET", `${root()}/custom-edits`, editor, undefined, EDITOR);
    expect(list.body.data!.map((row) => row.reason)).toEqual(["A special closing."]);
    const rows = await prismaClient.classReportCustomEdit.findMany({ where: { student_report: { report: { class_id: classId, kind: "MONTHLY" } } }, select: { reviewed_at: true } });
    expect(rows.every((row) => row.reviewed_at !== null)).toBe(true);
    // Nothing holds the report back from the guardians on its day.
    expect(await ClassReportDeliveryService.run("2999-01-01")).toBeGreaterThanOrEqual(0);
  });

  it("returns photos to draft but keeps a subject marked No Learning Objectives complete", async () => {
    const narrative = await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    await prismaClient.classNarrativeSubject.update({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: art } }, data: { done_at: new Date(), learning_objective_status: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE } });
    await prismaClient.classNarrative.update({ where: { id: narrative.id }, data: { photos_done_at: new Date() } });

    const approved = await read(editor);
    const returned = await call<ClassNarrativeResponse>("POST", `${base()}/return`, editor, { reason: "Review the highlights.", expected_version: approved.version }, EDITOR);

    expect(returned.status).toBe(200);
    expect(returned.body.data).toMatchObject({ status: "DRAFT", photos_done: false });
    expect(returned.body.data!.subjects.find((row) => row.subject_id === art)).toMatchObject({ done: true, learning_objective_status: ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE });
    expect(returned.body.data!.subjects.find((row) => row.subject_id === math)).toMatchObject({ done: false, learning_objective_status: ClassNarrativeLearningObjectiveStatus.PENDING });
    expect((await prismaClient.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { photos_done_at: true } })).photos_done_at).toBeNull();
  });

  it("notifies the assigned reviewer and clears the report dot when they open the report", async () => {
    await setReviewPhases(classId, "MONTHLY", [editor]);
    const writerId = (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: homeroom.sub }, select: { id: true } })).id;
    const narrative = await prismaClient.classNarrative.upsert({
      where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: new Date(`${MONTH}-01T00:00:00.000Z`) } },
      create: { class_id: classId, kind: ClassReportKind.MONTHLY, month: new Date(`${MONTH}-01T00:00:00.000Z`), created_by_id: writerId },
      update: {},
      select: { id: true },
    });
    const source = await prismaClient.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: "SUBMITTED", narrative_version: 1, actor_id: writerId }, select: { id: true } });
    const context = { classId, kind: ClassReportKind.MONTHLY, monthKey: new Date(`${MONTH}-01T00:00:00.000Z`) };
    await prismaClient.$transaction((tx) => UserNotificationService.reviewers(tx, context, source.id, UserNotificationKind.CLASS_REPORT_SUBMITTED, 0));
    const reviewer = await call<{ reports: boolean }>("GET", "/api/notifications/report-attention", editor, undefined, EDITOR);
    expect(reviewer.body.data).toEqual({ reports: true });
    const classTabs = await call<Record<string, boolean>>("GET", `/api/notifications/classes/${classId}/attention`, editor, undefined, EDITOR);
    expect(classTabs.body.data).toEqual({ MONTHLY: true, MID_SEMESTER: false, SEMESTER: false });
    const list = await call<{ items: { kind: string; class: { id: string }; report_kind: string; period: string }[]; unread: number }>("GET", "/api/notifications", editor, undefined, EDITOR);
    expect(list.body.data!.items).toContainEqual(expect.objectContaining({ kind: "CLASS_REPORT_SUBMITTED", class: expect.objectContaining({ id: classId }), report_kind: "MONTHLY", period: `${MONTH}-01` }));
    expect(list.body.data!.unread).toBeGreaterThan(0);
    const cleared = await call<{ updated: number }>("POST", "/api/notifications/read-report", editor, { class_id: classId, report_kind: "MONTHLY", period_key: MONTH }, EDITOR);
    expect(cleared.body.data!.updated).toBeGreaterThan(0);
    expect((await call("GET", "/api/notifications/report-attention", editor, undefined, EDITOR)).body.data).toEqual({ reports: false });
    expect((await call("POST", "/api/notifications/read-report", editor, { class_id: classId, report_kind: "MONTHLY", period_key: MONTH, ignored: true }, EDITOR)).status).toBe(400);

    await call("GET", base(), artTeacher);
    const artWriterId = (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: artTeacher.sub }, select: { id: true } })).id;
    await prismaClient.classNarrativeSubject.upsert({
      where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: art } },
      create: { narrative_id: narrative.id, subject_id: art, writer_person_id: artTeacher.sub },
      update: { writer_person_id: artTeacher.sub },
    });
    const revision = await prismaClient.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: "REVISION_REQUESTED", narrative_version: 2, actor_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: editor.sub }, select: { id: true } })).id }, select: { id: true } });
    await prismaClient.$transaction((tx) => UserNotificationService.writers(tx, context, revision.id, UserNotificationKind.CLASS_REPORT_REVISION_REQUESTED, [{ scope: "SUBJECT", subject_id: art }]));
    expect(await prismaClient.userNotification.count({ where: { source_event_id: revision.id, recipient_id: artWriterId } })).toBe(1);
    expect(await prismaClient.userNotification.count({ where: { source_event_id: revision.id, recipient_id: writerId } })).toBe(0);
  });
});

describe("the phases of a narrative without the teachers of its class", () => {
  const chain = { kind: ReviewKind.CLASS_REPORT, fallback: false, phases: [{ position: 0, name: "Review 1", role: ReviewPhaseRole.REVIEW, reviewers: [{ id: "a", name: "A" }, { id: "b", name: "B" }] }, { position: 1, name: "Review 2", role: ReviewPhaseRole.REVIEW, reviewers: [{ id: "c", name: "C" }] }] };

  it("leaves a teacher out of the phase it reviews in, so the phase waits only for the others", () => {
    const without = ReviewChainService.excluding(chain, new Set(["a"]));
    expect(ReviewChainService.may(without, 0, "a", [])).toBe(false);
    expect(ReviewChainService.pending(without, 0, new Set(["b"]))).toBe(0);
  });

  it("lets nobody decide while the unit has no phases for the report", () => {
    expect(ReviewChainService.may({ kind: ReviewKind.CLASS_REPORT, fallback: true, phases: [] }, 0, "m", [Permission.REPORT_MANAGE, Permission.REPORT_APPROVE])).toBe(false);
  });

  it("uses for a period the latest version that starts on or before it", () => {
    const row = (from: string, position: number) => ({ position, effective_from: new Date(`${from}T00:00:00Z`), reviewers: [] });
    const rows = [row("2026-11-01", 0), row("2000-01-01", 1), row("2000-01-01", 0)];
    expect(ReviewChainService.inForce(rows, new Date("2026-10-01T00:00:00Z")).map((entry) => entry.position)).toEqual([0, 1]);
    expect(ReviewChainService.inForce(rows, new Date("2026-11-01T00:00:00Z"))).toHaveLength(1);
    // A semester that starts within the month uses the version of that month.
    expect(ReviewChainService.inForce(rows, new Date("2026-11-14T00:00:00Z"))[0]!.effective_from).toEqual(new Date("2026-11-01T00:00:00Z"));
    expect(ReviewChainService.inForce([row("2026-11-01", 0)], new Date("2026-10-01T00:00:00Z"))).toEqual([]);
  });

  it("leaves a phase whose every reviewer teaches the class to nobody, not even whoever manages or approves reports", () => {
    const without = ReviewChainService.excluding(chain, new Set(["c"]));
    expect(ReviewChainService.may(without, 1, "c", [])).toBe(false);
    expect(ReviewChainService.may(without, 1, "m", [Permission.REPORT_MANAGE, Permission.REPORT_APPROVE])).toBe(false);
    expect(ReviewChainService.blocked(without, 1)).toBe(ReviewBlock.NO_REVIEWER_LEFT);
    expect(ReviewChainService.blocked(without, 0)).toBeNull();
    expect(ReviewChainService.blocked({ kind: ReviewKind.CLASS_REPORT, fallback: true, phases: [] }, 0)).toBe(ReviewBlock.NO_PHASES);
  });

  it("lets a reviewer decide only while holding the permission of the phase, and leaves an empty sign-off to nobody", () => {
    expect(ReviewChainService.may(chain, 0, "a", [Permission.REPORT_READ])).toBe(false);
    expect(ReviewChainService.may(chain, 0, "a", [Permission.REPORT_REVIEW])).toBe(true);
    const signing = { kind: ReviewKind.CLASS_REPORT, fallback: false, phases: [chain.phases[0]!, { position: 1, name: "Principal Sign-off", role: ReviewPhaseRole.SIGN_OFF, reviewers: [{ id: "c", name: "C" }] }] };
    expect(ReviewChainService.may(signing, 1, "c", [Permission.REPORT_MANAGE])).toBe(false);
    expect(ReviewChainService.may(signing, 1, "c", [Permission.REPORT_APPROVE])).toBe(true);
    const empty = ReviewChainService.excluding(signing, new Set(["c"]));
    expect(ReviewChainService.may(empty, 1, "m", [Permission.REPORT_MANAGE])).toBe(false);
    expect(ReviewChainService.may(empty, 1, "p", [Permission.REPORT_APPROVE])).toBe(false);
  });
});
