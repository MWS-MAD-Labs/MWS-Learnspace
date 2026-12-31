import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse, NarrativeApplyResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { FinalCheckKey } from "../service/report-final-check-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { seedReportPhotos } from "./narrative-seed";
import { createPersonTracker, setReviewPhases, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("nar-homeroom");
const artTeacher = people.create("nar-art");
const editor = people.create("nar-editor");
const head = people.create("nar-head");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];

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
let dance = "";
let semester = "";
let art = "";



const HEAD = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const EDITOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION];
const FIVE = ["accomplishments", "areas_of_growth", "classroom_support", "parental_support", "closing"];
const completed = (groups: unknown[]) => {
  const list = (groups as { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[]).map((row) => ({ ...row, texts: { ...Object.fromEntries(FIVE.map((part) => [part, "x"])), ...row.texts } }));
  if (list.length === 0 || list.some((row) => row.is_rest)) return list;
  const level = [1, 2, 3].find((candidate) => !list.some((row) => row.level === candidate));
  return level === undefined ? list : [...list, { level, is_rest: true, student_ids: [], texts: Object.fromEntries(FIVE.map((part) => [part, "x"])) }];
};
const group = (level: number, student_ids: string[], texts: object, is_rest = false) => ({ level, is_rest, student_ids, texts });

describe.each([
  ["MID_SEMESTER", "mid-semester-reports"],
  ["SEMESTER", "semester-reports"],
])("the narrative of the %s report", (kind, segment) => {
  const base = () => `/api/classes/${classId}/${segment}/${semester}`;
  const save = (person: TestPerson, subject: string, expected_version: number, groups: unknown[]) => call<ClassNarrativeResponse>("PUT", `${base()}/narrative/subjects/${subject}`, person, { expected_version, focus: "Focus.", groups: completed(groups) });
  const textsOf = async (studentId: string, subjectId: string) =>
    (await prismaClient.studentReportSubject.findFirstOrThrow({ where: { subject_id: subjectId, student_report: { student_id: studentId, report: { class_id: classId, kind: kind as "MID_SEMESTER" | "SEMESTER" } } }, select: { texts: true } })).texts as Record<string, string>;

  beforeAll(async () => {
    if (!classId) {
      await deleteAllTestData();
      await syncTestYear();
      FakeCentral.classes([centralClass("1a")]);
      const placed = (name: string, pillar: string) => ({ subject: testSubject(name), subject_id: centralId(`nar-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
      FakeCentral.assignments([
        centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "nar-homeroom", homeroom.sub) }),
        centralAssignment("1a", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(homeroom.email, "nar-homeroom", homeroom.sub) }),
        centralAssignment("1a", { ...placed("Art", "ARTISTIC_ABILITY"), workforce_member: memberFor(artTeacher.email, "nar-art", artTeacher.sub) }),
        centralAssignment("1a", { ...placed("Dance", "PASSION"), workforce_member: memberFor(artTeacher.email, "nar-art", artTeacher.sub) }),
      ]);
      await ClassSyncService.syncClasses();
      classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
      FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
      await StudentSyncService.syncStudents();
      const students = await findTestStudents();
      ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
      budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
      semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
      math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
      art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") } })).id;
      dance = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Dance") } })).id;
    }
    await call("GET", base(), homeroom);
    // The editor reviews the narratives of the report.
    await call("GET", base(), editor, undefined, EDITOR);
    await setReviewPhases(classId, kind as "MID_SEMESTER" | "SEMESTER", [editor]);
  });

  afterAll(async () => {
    if (kind !== "SEMESTER") return;
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is written for every Central subject regardless of pillar, with the five texts and no goals for next month", async () => {
    const own = [group(3, [ana], { accomplishments: "{nick_name} shines.", areas_of_growth: "#N grows in {class}.", closing: "Bye, #N!" }), group(2, [], { accomplishments: "#N tries.", classroom_support: "We help #N." }, true)];
    expect((await save(homeroom, math, 0, [group(3, [ana], { goals_next_month: "x" })])).status).toBe(400);
    expect((await save(artTeacher, math, 0, own)).status).toBe(403);
    expect((await save(artTeacher, dance, 0, own)).status).toBe(200);
    expect((await save(homeroom, math, 0, own)).status).toBe(200);
    const read = await call<ClassNarrativeResponse>("GET", `${base()}/narrative`, artTeacher);
    // A teacher sees every activity assigned to them, independent of pillar.
    expect(read.body.data!.subjects.map((row) => row.subject_id).sort()).toEqual([art, dance].sort());
    expect(read.body.data).toMatchObject({ sees_all: false, summary: null });
    expect(read.body.data!.subjects.find((row) => row.subject_id === art)!.can_write).toBe(true);
    expect((await save(artTeacher, art, 0, [group(3, [budi], { accomplishments: "#N paints." })])).status).toBe(200);
  });

  it("is written for one student with a reason while the narrative is written, and goes back to the narrative", async () => {
    const custom = `${base()}/students/${ana}/custom`;
    const own = { field: "areas_of_growth", subject_id: math, text: "Ana leads the garden.", reason: "She started the garden." };
    expect((await call("PUT", custom, homeroom, { ...own, subject_id: undefined })).status).toBe(400);
    expect((await call("PUT", custom, homeroom, { ...own, field: "goals_next_month" })).status).toBe(400);
    expect((await call("PUT", custom, artTeacher, own)).status).toBe(403);
    expect((await call("PUT", custom, homeroom, own)).status).toBe(200);
    expect((await textsOf(ana, math)).areas_of_growth).toBe("Ana leads the garden.");
    const pending = await call<{ id: string; subject_name: string | null }[]>("GET", `${base()}/custom-edits`, editor, undefined, EDITOR);
    expect(pending.body.data).toMatchObject([{ subject_name: testSubject("Math"), text: "Ana leads the garden." }]);
    const back = await call("POST", `${custom}/reset`, editor, { field: "areas_of_growth", subject_id: math }, EDITOR);
    expect(back.status).toBe(200);
    expect((await textsOf(ana, math)).areas_of_growth).toContain("ana grows in");
  });
  it("goes to the editor when every activity is written, and is put into the report of each student when approved", async () => {
    const markDone = (person: TestPerson, subject: string) => call("POST", `${base()}/narrative/subjects/${subject}/done`, person);
    expect((await markDone(artTeacher, math)).status).toBe(403);
    expect((await markDone(homeroom, math)).status).toBe(200);
    expect((await markDone(artTeacher, art)).status).toBe(200);
    // Passion is required too, so the narrative stays with the writers until Dance is done.
    expect((await call("POST", `${base()}/narrative/decision`, editor, { command: "APPROVE", expected_version: 2 }, EDITOR)).status).toBe(409);
    const narrativeOf = async (person: TestPerson, permissions: Permission[] = WRITER) => (await call<ClassNarrativeResponse>("GET", `${base()}/narrative`, person, undefined, permissions)).body.data!;
    // The photos are confirmed before the narrative can go: a formal and a signature photo of every student.
    expect((await call("POST", `${base()}/narrative/photos/done`, homeroom)).status).toBe(409);
    await seedReportPhotos(classId, kind as "MID_SEMESTER" | "SEMESTER");
    expect((await call("POST", `${base()}/narrative/photos/done`, homeroom)).status).toBe(200);
    expect((await narrativeOf(homeroom)).status).toBe("DRAFT");
    const danceVersion = async () => (await narrativeOf(artTeacher)).subjects.find((row) => row.subject_id === dance)!.version;
    const danceWith = (closing: string) => [group(3, [ana], { accomplishments: "{nick_name} shines.", closing }), group(2, [], { closing }, true)];
    // A word between braces that nothing fills holds the subject back.
    expect((await save(artTeacher, dance, await danceVersion(), danceWith("Dear {fater}."))).status).toBe(200);
    const misspelt = await markDone(artTeacher, dance);
    expect(misspelt.status).toBe(409);
    expect(misspelt.body.errors).toContain("Insert Word list");
    expect((await save(artTeacher, dance, await danceVersion(), danceWith("Dear {mother}."))).status).toBe(200);
    // The closing of Ana is written for her alone, so only Budi, with no mother on file, misses the word.
    expect((await call("PUT", `${base()}/students/${ana}/custom`, artTeacher, { field: "closing", subject_id: dance, text: "Dear family.", reason: "No mother on file." })).status).toBe(200);
    expect((await markDone(artTeacher, dance)).status).toBe(200);
    const gapped = await narrativeOf(editor, EDITOR);
    expect(gapped.token_gaps).toEqual([{ student_id: budi, student_name: "Budi Santoso", section: testSubject("Dance"), token: "{mother}" }]);
    // Only the one who decides sees them.
    expect((await narrativeOf(artTeacher)).token_gaps).toEqual([]);
    const refused = await call("POST", `${base()}/narrative/decision`, editor, { command: "APPROVE", expected_version: gapped.version }, EDITOR);
    expect(refused.status).toBe(409);
    expect(refused.body.errors).toContain("nothing for a word");
    // Sent back, the writer puts a word every student has.
    expect((await call("POST", `${base()}/narrative/decision`, editor, { command: "REQUEST_REVISION", comment: "Budi has no mother on file.", expected_version: gapped.version, targets: [{ scope: "SUBJECT", subject_id: dance }] }, EDITOR)).status).toBe(200);
    expect((await save(artTeacher, dance, await danceVersion(), danceWith("Dear family of #N."))).status).toBe(200);
    const request = (await call<{ id: string }[]>("GET", `${base()}/narrative/reviews`, artTeacher)).body.data![0]!;
    expect((await call("POST", `${base()}/narrative/revision-items/${request.id}/0`, artTeacher, { status: "RESOLVED" })).status).toBe(200);
    expect((await markDone(artTeacher, dance)).status).toBe(200);
    const waiting = await narrativeOf(editor, EDITOR);
    expect(waiting.token_gaps).toEqual([]);
    expect(waiting.delivery?.checks?.map((check) => [check.key, check.have])).toEqual([[FinalCheckKey.FORMAL, 2], [FinalCheckKey.SIGNATURE, 2]]);
    // The Mid Semester and Semester reports go by their own chain: the editor, then the sign-off of the principal. The monthly chain names someone else.
    const unitId = (await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } })).grade.unit_id!;
    await call("GET", `${base()}/narrative`, head, undefined, HEAD);
    const idOf = async (person: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { email: person.email }, select: { id: true } })).id;
    const [editorId, headId, other] = [await idOf(editor), await idOf(head), await idOf(homeroom)];
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: { in: ["CLASS_REPORT", "CLASS_MID_SEMESTER", "CLASS_SEMESTER"] } } });
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: "CLASS_REPORT", position: 0, reviewers: { create: [{ user_id: other }] } } });
    // Each report has its own chain: the other one names someone else and has no say here.
    const own = kind === "MID_SEMESTER" ? "CLASS_MID_SEMESTER" : "CLASS_SEMESTER";
    const otherKind = kind === "MID_SEMESTER" ? "CLASS_SEMESTER" : "CLASS_MID_SEMESTER";
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: otherKind, position: 0, reviewers: { create: [{ user_id: other }] } } });
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: own, position: 0, reviewers: { create: [{ user_id: editorId }] } } });
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: own, position: 1, reviewers: { create: [{ user_id: headId }] } } });
    const edited = await call("POST", `${base()}/narrative/decision`, editor, { command: "APPROVE", expected_version: waiting.version }, EDITOR);
    expect(edited.status).toBe(200);
    const signing = await narrativeOf(head, HEAD);
    expect(signing.review.phase).toBe(1);
    expect(signing.review.phases.map((phase) => phase.name)).toEqual(["Editor Review", "Principal Sign-off"]);
    const done = await call<NarrativeApplyResponse>("POST", `${base()}/narrative/decision`, head, { command: "APPROVE", expected_version: signing.version }, HEAD);
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: { in: ["CLASS_REPORT", "CLASS_MID_SEMESTER", "CLASS_SEMESTER"] } } });
    await setReviewPhases(classId, kind as "MID_SEMESTER" | "SEMESTER", [editor], [head]);
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ kept: 1, too_long: 0 });
    expect(await textsOf(ana, math)).toMatchObject({ accomplishments: "ana shines.", closing: "Bye, ana!", classroom_support: "x" });
    expect((await textsOf(ana, math)).areas_of_growth).toContain("ana grows in");
    expect(await textsOf(budi, math)).toMatchObject({ accomplishments: "budi tries.", classroom_support: "We help budi.", closing: "x" });
    expect(await textsOf(budi, art)).toMatchObject({ accomplishments: "budi paints." });
    expect(await textsOf(ana, dance)).toMatchObject({ accomplishments: "ana shines." });
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: kind as "MID_SEMESTER" | "SEMESTER" }, select: { status: true, delivery_state: true, reviews: { select: { decision: true } } } });
    expect(report).toMatchObject({ status: "APPROVED", delivery_state: "SCHEDULED" });
    expect(report.reviews.map((row) => row.decision)).toContain("DIRECTOR_APPROVED");
    // Once approved, no part is written for one student any more.
    expect((await call("PUT", `${base()}/students/${ana}/custom`, homeroom, { field: "areas_of_growth", subject_id: math, text: "Late.", reason: "Late." })).status).toBe(409);
  });

  it("goes back to draft from a reviewer with a reason, every part open again, the report a draft, and what the guardians have stays until it is sent again", async () => {
    const narrativeOf = async (person: TestPerson, permissions: Permission[] = WRITER) => (await call<ClassNarrativeResponse>("GET", `${base()}/narrative`, person, undefined, permissions)).body.data!;
    const reportRow = () => prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: kind as "MID_SEMESTER" | "SEMESTER" }, select: { id: true, status: true, version: true, delivery_state: true, send_on: true, reviews: { select: { decision: true, comment: true } } } });
    for (const student of [ana, budi]) await prismaClient.guardian.create({ data: { central_id: `nar-${kind}-${student}`, student_id: student, full_name: "Wali Murid", email: `wali.${kind.toLowerCase()}.${student.slice(0, 8)}@parents.example.com`, relationship: "GUARDIAN", synced_at: new Date() } });
    const sent = await call("PUT", `${base()}/delivery`, editor, { action: "SEND_NOW", expected_version: (await reportRow()).version }, EDITOR);
    expect(sent.status).toBe(200);
    const published = await prismaClient.classReportPublication.findMany({ where: { report_id: (await reportRow()).id, status: "PUBLISHED" }, select: { id: true } });
    expect(published).toHaveLength(2);

    const approved = await narrativeOf(editor, EDITOR);
    expect(approved).toMatchObject({ status: "APPROVED", can_return: true });
    expect((await narrativeOf(artTeacher)).can_return).toBe(false);
    const back = (person: TestPerson, body: unknown, permissions: Permission[] = EDITOR) => call<ClassNarrativeResponse>("POST", `${base()}/narrative/return`, person, body, permissions);
    expect((await back(artTeacher, { reason: "Redo.", expected_version: approved.version }, WRITER)).status).toBe(403);
    expect((await back(editor, { reason: "  ", expected_version: approved.version })).status).toBe(400);
    expect((await back(editor, { reason: "Redo.", expected_version: approved.version - 1 })).status).toBe(409);
    const returned = await back(editor, { reason: "Dance needs the new photos.", expected_version: approved.version });
    expect(returned.status).toBe(200);
    // Back to draft, the photos are to be confirmed again.
    expect(returned.body.data).toMatchObject({ status: "DRAFT", can_return: false, photos_done: false });
    expect(returned.body.data!.subjects.every((row) => !row.done)).toBe(true);
    expect((await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classId, kind: kind as "MID_SEMESTER" | "SEMESTER" }, select: { scale: true } })).scale).toBeNull();
    const report = await reportRow();
    expect(report).toMatchObject({ status: "DRAFT", delivery_state: null, send_on: null });
    expect(report.reviews).toContainEqual({ decision: "DIRECTOR_REVISION_REQUESTED", comment: "Dance needs the new photos." });
    const trail = (await call<{ decision: string; comment: string }[]>("GET", `${base()}/narrative/reviews`, editor, undefined, EDITOR)).body.data!;
    expect(trail[0]).toMatchObject({ decision: "RETURNED_TO_DRAFT", comment: "Dance needs the new photos." });
    expect((await back(editor, { reason: "Again.", expected_version: returned.body.data!.version })).status).toBe(409);
    // The guardians keep what they were sent.
    expect(await prismaClient.classReportPublication.count({ where: { id: { in: published.map((row) => row.id) }, status: "PUBLISHED" } })).toBe(2);

    // Done again, approved and sent again: the new words take the place of the old.
    const markDone = (person: TestPerson, subject: string) => call("POST", `${base()}/narrative/subjects/${subject}/done`, person);
    expect((await markDone(homeroom, math)).status).toBe(200);
    expect((await markDone(artTeacher, art)).status).toBe(200);
    expect((await markDone(artTeacher, dance)).status).toBe(200);
    expect((await narrativeOf(homeroom)).status).toBe("DRAFT");
    expect((await call("POST", `${base()}/narrative/photos/done`, homeroom)).status).toBe(200);
    // Approved again from the tracker, as several are approved together.
    const again = { version: (await narrativeOf(editor, EDITOR)).version };
    const batch = await call<{ class_id: string; kind: string; key: string; approved: boolean; error: string | null }[]>("POST", "/api/class-reports/narratives/approve", editor, { items: [{ class_id: classId, kind, key: semester, expected_version: again.version }] }, EDITOR);
    expect(batch.body.data).toEqual([{ class_id: classId, kind, key: semester, approved: true, error: null }]);
    expect((await call("POST", `${base()}/narrative/decision`, head, { command: "APPROVE", expected_version: again.version + 1 }, HEAD)).status).toBe(200);
    expect((await call("PUT", `${base()}/delivery`, editor, { action: "SEND_NOW", expected_version: (await reportRow()).version }, EDITOR)).status).toBe(200);
    expect(await prismaClient.classReportPublication.count({ where: { id: { in: published.map((row) => row.id) }, status: "SUPERSEDED" } })).toBe(2);
    expect(await prismaClient.classReportPublication.count({ where: { report_id: report.id, status: "PUBLISHED" } })).toBe(2);
  });

});
