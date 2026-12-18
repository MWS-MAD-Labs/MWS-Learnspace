import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassNarrativeErrorMessage, NarrativeDoneProblem } from "../constants/class-narrative";
import { religionLabel, subjectForStudent } from "../constants/religion";
import { Religion, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ReportOverviewResponse, StudentReportResponse } from "../model/class-report-model";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { doneProblems, monthlyCounts } from "../service/class-narrative-done";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { approveNarrative, seedLevels } from "./narrative-seed";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("faith-homeroom");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MONTH = "2026-10";

async function call<T>(method: "GET" | "POST" | "PUT", url: string, person: TestPerson, body?: unknown) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...WRITER] });
  const res = await web.request(url, { method, headers: { cookie: await hubCookie(person), ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let ana = "";
let budi = "";
let cici = "";
let religion = "";
let math = "";
const root = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
const base = () => `${root()}/narrative`;
const subjectOf = async (subjectId: string) => (await call<ClassNarrativeResponse>("GET", base(), homeroom)).body.data!.subjects.find((row) => row.subject_id === subjectId)!;
const save = async (subjectId: string, objectives: unknown[]) => call<ClassNarrativeResponse>("PUT", `${base()}/subjects/${subjectId}`, homeroom, { expected_version: (await subjectOf(subjectId)).version, focus: "", objectives });
const done = (subjectId: string) => call<ClassNarrativeResponse>("POST", `${base()}/subjects/${subjectId}/done`, homeroom);
const setFaith = (id: string, value: Religion | null, other: string | null = null) => prismaClient.student.update({ where: { id }, data: { religion: value, religion_other: other } });

describe("what a subject written per religion needs before it is done", () => {
  const students = [
    { id: "a", religion: Religion.ISLAM },
    { id: "b", religion: Religion.CATHOLICISM },
  ];

  it("counts only the students of the religion of an objective, and asks for an objective of every religion of the class", () => {
    const counts = monthlyCounts([{ id: "o1", religion: Religion.ISLAM }], { o1: { a: 2 } }, students, true);
    expect(counts).toEqual({ objectives: 1, unleveled: 0, religion_missing: 0, religions_uncovered: 1 });
    expect(doneProblems({ monthly: true, focus: "", parts: [], groups: [], scale: 3, students: 2, named: 0, ...counts })).toEqual([NarrativeDoneProblem.RELIGION_NO_OBJECTIVES]);
  });

  it("asks for the religion of every student, and leaves other subjects as they were", () => {
    const counts = monthlyCounts([{ id: "o1", religion: Religion.ISLAM }], { o1: { a: 2 } }, [...students.slice(0, 1), { id: "c", religion: null }], true);
    expect(doneProblems({ monthly: true, focus: "", parts: [], groups: [], scale: 3, students: 2, named: 0, ...counts })).toEqual([NarrativeDoneProblem.RELIGION_MISSING]);
    expect(monthlyCounts([{ id: "o1" }], { o1: { a: 2 } }, students, false)).toEqual({ objectives: 1, unleveled: 1, religion_missing: 0, religions_uncovered: 0 });
  });

  it("takes an objective for All Religions as one for every student: no religion and no student is left without one", () => {
    const generic = [{ id: "o1", religion: Religion.ISLAM }, { id: "o2" }];
    const counts = monthlyCounts(generic, { o1: { a: 2 }, o2: { a: 1 } }, [...students, { id: "c", religion: null }], true);
    expect(counts).toEqual({ objectives: 2, unleveled: 2, religion_missing: 0, religions_uncovered: 0 });
    expect(doneProblems({ monthly: true, focus: "", parts: [], groups: [], scale: 3, students: 3, named: 0, ...counts })).toEqual([NarrativeDoneProblem.LEVELS_MISSING]);
  });

  it("names a subject after the religion of the student, with its objectives only", () => {
    const objectives = [{ id: "1", text: "Surah Al-'Ashr", religion: Religion.ISLAM }, { id: "2", text: "The Lord's Prayer", religion: Religion.CATHOLICISM }];
    expect(subjectForStudent("Religion", objectives, { religion: Religion.ISLAM, religion_other: null })).toEqual({ name: "Islamic", objectives: objectives.slice(0, 1) });
    expect(subjectForStudent("Religion", objectives, { religion: null, religion_other: null })).toEqual({ name: "Religion", objectives: [] });
    const withGeneric = [...objectives, { id: "4", text: "Shows respect during prayer time" }];
    expect(subjectForStudent("Religion", withGeneric, { religion: Religion.CATHOLICISM, religion_other: null }).objectives.map((row) => row.id)).toEqual(["2", "4"]);
    expect(subjectForStudent("Religion", withGeneric, { religion: null, religion_other: null })).toEqual({ name: "Religion", objectives: withGeneric.slice(2) });
    expect(subjectForStudent("Math", [{ id: "3", text: "Counting" }], { religion: Religion.ISLAM, religion_other: null }).name).toBe("Math");
    expect([religionLabel(Religion.PROTESTANTISM, null), religionLabel(Religion.OTHER, " Kejawen "), religionLabel(Religion.OTHER, null)]).toEqual(["Christian", "Kejawen", "Religion"]);
  });
});

describe("a monthly subject written per religion", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    const placed = (name: string) => ({ subject: testSubject(name), subject_id: centralId(`faith-${name}`), subject_name: testSubject(name), subject_pillar: "INTELLECT" });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "faith-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Religion"), workforce_member: memberFor(homeroom.email, "faith-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Math"), workforce_member: memberFor(homeroom.email, "faith-homeroom", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students(["ana", "budi", "cici"].map((key) => centralStudent(key, { current_class_id: centralId("1a"), full_name: `${key} Faith` })));
    await StudentSyncService.syncStudents();
    const rows = await findTestStudents();
    const idOf = (key: string) => rows.find((row) => row.full_name === `${key} Faith`)!.id;
    [ana, budi, cici] = [idOf("ana"), idOf("budi"), idOf("cici")];
    await setFaith(ana, Religion.ISLAM);
    await setFaith(budi, Religion.CATHOLICISM);
    await setFaith(cici, Religion.OTHER, "Kejawen");
    religion = (await prismaClient.subject.update({ where: { name_key: testSubject("Religion").toLowerCase() }, data: { by_religion: true }, select: { id: true } })).id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
    await call("GET", root(), homeroom);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    FakeCentral.resetStudents();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("says which subject is per religion, and gives the religion of each student with the students of the report", async () => {
    expect((await subjectOf(religion)).by_religion).toBe(true);
    expect((await subjectOf(math)).by_religion).toBe(false);
    const overview = (await call<ReportOverviewResponse>("GET", `${root()}/overview`, homeroom)).body.data!;
    expect(overview.students.map((row) => [row.full_name, row.religion, row.religion_other])).toEqual([
      ["ana Faith", Religion.ISLAM, null],
      ["budi Faith", Religion.CATHOLICISM, null],
      ["cici Faith", Religion.OTHER, "Kejawen"],
    ]);
  });

  it("takes an objective for All Religions, wants no religion on an objective of another subject, a level only for the students of that religion, and twelve objectives at most for each religion", async () => {
    const refused = async (subjectId: string, objectives: unknown[], message: string) => {
      const res = await save(subjectId, objectives);
      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(message);
    };
    expect((await save(religion, [{ text: "Respects prayer time", levels: { [ana]: 2, [budi]: 3 } }])).status).toBe(200);
    await refused(math, [{ text: "Counting", religion: Religion.ISLAM, levels: {} }], ClassNarrativeErrorMessage.OBJECTIVE_RELIGION_NOT_HERE);
    await refused(religion, [{ text: "Prayer", religion: Religion.ISLAM, levels: { [budi]: 2 } }], ClassNarrativeErrorMessage.LEVEL_OTHER_RELIGION);
    await refused(religion, Array.from({ length: 13 }, (_, at) => ({ text: `O${at}`, religion: Religion.ISLAM, levels: {} })), ClassNarrativeErrorMessage.OBJECTIVES_OF_RELIGION_MAX);
    const many = [Religion.ISLAM, Religion.CATHOLICISM].flatMap((faith) => Array.from({ length: 12 }, (_, at) => ({ text: `O${at}`, religion: faith, levels: {} })));
    expect((await save(religion, many)).status).toBe(200);
  });

  it("is done only once every religion of the class has an objective, each student levelled at those of their religion", async () => {
    const islam = { text: "Explains Surah Al-'Ashr", religion: Religion.ISLAM, levels: { [ana]: 3 } };
    const catholic = { text: "Prays the Our Father", religion: Religion.CATHOLICISM, levels: { [budi]: 2 } };
    expect((await save(religion, [islam, catholic])).status).toBe(200);
    // Kejawen has no objective yet.
    expect((await done(religion)).status).toBe(409);
    expect((await save(religion, [islam, catholic, { text: "Respects nature", religion: Religion.OTHER, levels: {} }])).status).toBe(200);
    // Cici has no level at the objective of her religion.
    expect((await done(religion)).status).toBe(409);
    expect((await save(religion, [islam, catholic, { text: "Respects nature", religion: Religion.OTHER, levels: { [cici]: 1 } }])).status).toBe(200);
    // A student whose religion Central does not give holds the subject back.
    await setFaith(cici, null);
    expect((await done(religion)).status).toBe(409);
    await setFaith(cici, Religion.OTHER, "Kejawen");
    expect((await done(religion)).status).toBe(200);
    const kept = await subjectOf(religion);
    expect(kept.objectives.map((row) => row.religion)).toEqual([Religion.ISLAM, Religion.CATHOLICISM, Religion.OTHER]);
  });

  it("gives each student the subject under the name of their religion, with its objectives only", async () => {
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    const objectives = (await subjectOf(religion)).objectives;
    // As approving the narrative copies them.
    await prismaClient.classReportSubject.updateMany({ where: { report_id: report.id, subject_id: religion }, data: { objectives } });
    await approveNarrative(classId, MONTH);
    await seedLevels(classId, MONTH, ana, religion, { [objectives[0]!.id]: 3 });
    const shown = async (studentId: string) => {
      const sheet = (await call<StudentReportResponse>("GET", `${root()}/students/${studentId}`, homeroom)).body.data!;
      const row = sheet.subjects.find((entry) => entry.subject.id === religion)!;
      return [row.subject.name, row.objectives.map((objective) => objective.text)];
    };
    expect(await shown(ana)).toEqual(["Islamic", ["Explains Surah Al-'Ashr"]]);
    expect(await shown(budi)).toEqual(["Catholic", ["Prays the Our Father"]]);
    expect(await shown(cici)).toEqual(["Kejawen", ["Respects nature"]]);
    const sheet = await call<{ subjects: { subject: { id: string; name: string }; objectives: unknown[] }[] }>("GET", `${root()}/students/${ana}/sheet`, homeroom);
    expect(sheet.status).toBe(200);
    expect(sheet.body.data!.subjects.find((entry) => entry.subject.id === religion)).toMatchObject({ subject: { name: "Islamic" }, objectives: [{ text: "Explains Surah Al-'Ashr" }] });
  });
});
