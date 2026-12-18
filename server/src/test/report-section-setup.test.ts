import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { TeacherRole } from "../generated/prisma/client";
import { env } from "../lib/env";
import { prismaClient } from "../lib/prisma";
import type { GradeSetupResponse, GradeSubjectsResponse, ReportSectionResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("section-homeroom");
const manager = people.create("section-manager");
const unitless = people.create("section-unitless");

async function call<T>(method: "GET" | "PUT" | "POST" | "DELETE", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { origin: env.APP_BASE_URL }), ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}
const signIn = (person: TestPerson, permissions: Permission[] = []) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
const row = (name: string, pillar: string | null = "INTELLECT") => ({ grade_id: centralId("grade-1"), grade_name: "Grade 1", subject_id: centralId(`section-${name}`), subject_name: testSubject(name), subject_pillar: pillar, subject_homeroom_held: false });
const subjectId = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;
const gradeId = async () => (await findTestClasses()).find((klass) => klass.name === "Class 1a")!.grade_id;
const asManager = () => signIn(manager, [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
const section = (name: string, subjectIds: string[] = [], scale = "EXPLORING", byReligion = false) => ({ name, scale, by_religion: byReligion, subject_ids: subjectIds });

describe("the sections of the Monthly report of a grade", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "section-homeroom", homeroom.sub) })]);
    FakeCentral.gradeSubjects([row("Gardening", "NATURALISTIC_ABILITY"), row("Cooking", "PRACTICAL_SKILLS"), row("Work Habits")]);
    await ClassSyncService.syncClasses();
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const create = async (body: unknown, cookie?: string) => call<ReportSectionResponse[]>("POST", `/api/grades/${await gradeId()}/report-sections`, cookie ?? (await asManager()), body);
  const setupGrade = async () => {
    const id = await gradeId();
    return (await call<GradeSetupResponse>("GET", "/api/grades", await asManager())).body.data!.grades.find((grade) => grade.id === id)!;
  };

  it("makes a section that covers subjects of the grade, and one that covers none, in the order they were made", async () => {
    const gsc = await create(section("GSC", [await subjectId("Gardening"), await subjectId("Cooking")], "BEGINNER"));
    expect(gsc.status).toBe(201);
    const area = await create(section("I. Social-Emotional Development"));

    expect(area.body.data!.map((row) => [row.name, row.scale, row.position, row.subjects.map((subject) => subject.name)])).toEqual([
      ["GSC", "BEGINNER", 0, [testSubject("Cooking"), testSubject("Gardening")]],
      ["I. Social-Emotional Development", "EXPLORING", 1, []],
    ]);
    expect(area.body.data![0]!.subjects.find((subject) => subject.name === testSubject("Gardening"))!.pillar).toBe("NATURALISTIC_ABILITY");
  });

  it("shows the sections in the setup of the grade, and keeps their subjects out of the subjects of the grade and the list of every subject", async () => {
    const grade = await setupGrade();
    expect(grade.sections.map((row) => row.name)).toEqual(["GSC", "I. Social-Emotional Development"]);
    expect(grade.subjects.map((subject) => subject.name).sort()).toEqual([testSubject("Cooking"), testSubject("Gardening"), testSubject("Work Habits")]);
    const all = (await call<GradeSetupResponse>("GET", "/api/grades", await asManager())).body.data!.subjects.map((subject) => subject.name);
    expect(all).not.toContain("GSC");
    const ofGrade = await call<GradeSubjectsResponse>("GET", `/api/grades/${await gradeId()}/subjects`, await asManager());
    expect(ofGrade.body.data!.subjects.map((subject) => subject.name)).not.toContain("GSC");
  });

  it("refuses a name another section of the grade has, whatever its case, and a subject that is not of the grade", async () => {
    const taken = await create(section("  gsc "));
    expect(taken.status).toBe(409);
    expect(taken.body.errors).toBe(ClassReportErrorMessage.SECTION_NAME_TAKEN);
    const stranger = await prismaClient.subject.create({ data: { name_key: testSubject("Stranger").toLowerCase(), name: testSubject("Stranger"), synced_at: new Date() } });
    const outside = await create(section("Other", [stranger.id]));
    expect(outside.status).toBe(400);
    expect(outside.body.errors).toBe(ClassReportErrorMessage.SECTION_SUBJECT_NOT_IN_GRADE);
    // The subject of another section is not one of the grade either.
    const own = (await setupGrade()).sections[0]!.subject_id;
    expect((await create(section("Nested", [own]))).status).toBe(400);
  });

  it("checks what is sent: a name, a scale, each subject once, nothing else", async () => {
    const math = await subjectId("Gardening");
    expect((await create(section(""))).status).toBe(400);
    expect((await create(section("x".repeat(LIMITS.REPORT_SECTION_NAME_MAX + 1)))).status).toBe(400);
    expect((await create({ ...section("A"), scale: "HIGH" })).status).toBe(400);
    expect((await create(section("A", [math, math]))).status).toBe(400);
    expect((await create({ ...section("A"), extra: 1 })).status).toBe(400);
  });

  it("lets only who manages the reports of the unit set the sections", async () => {
    expect((await create(section("Homeroom Made"), await signIn(homeroom))).status).toBe(403);
    expect((await create(section("Unitless Made"), await signIn(unitless, [Permission.REPORT_READ, Permission.REPORT_MANAGE]))).status).toBe(403);
    const gsc = (await setupGrade()).sections[0]!;
    expect((await call("DELETE", `/api/report-sections/${gsc.id}`, await signIn(homeroom))).status).toBe(403);
    expect((await call("PUT", `/api/report-sections/${crypto.randomUUID()}`, await asManager(), section("Gone"))).status).toBe(404);
    expect((await call("POST", `/api/grades/${crypto.randomUUID()}/report-sections`, await asManager(), section("Gone"))).status).toBe(404);
  });

  it("changes a section: its name, scale, religion and the subjects it covers", async () => {
    const gsc = (await setupGrade()).sections[0]!;
    const res = await call<ReportSectionResponse[]>("PUT", `/api/report-sections/${gsc.id}`, await asManager(), section("Gardening, Sustainability & Cooking", [await subjectId("Gardening")], "EXPLORING", true));

    expect(res.status).toBe(200);
    expect(res.body.data![0]).toMatchObject({ id: gsc.id, subject_id: gsc.subject_id, name: "Gardening, Sustainability & Cooking", scale: "EXPLORING", by_religion: true, subjects: [{ name: testSubject("Gardening") }] });
    // Keeping its own name is no clash.
    expect((await call("PUT", `/api/report-sections/${gsc.id}`, await asManager(), section("GSC", [await subjectId("Gardening")]))).status).toBe(200);
  });

  it("orders the sections of the grade, listing each once", async () => {
    const [first, second] = (await setupGrade()).sections;
    const url = `/api/grades/${await gradeId()}/report-sections/order`;
    expect((await call("PUT", url, await asManager(), { ids: [second!.id] })).status).toBe(400);
    expect((await call("PUT", url, await asManager(), { ids: [second!.id, second!.id] })).status).toBe(400);
    const res = await call<ReportSectionResponse[]>("PUT", url, await asManager(), { ids: [second!.id, first!.id] });
    expect(res.body.data!.map((row) => row.id)).toEqual([second!.id, first!.id]);
  });

  it("keeps the sections when Central lists the subjects of the grade again", async () => {
    FakeCentral.gradeSubjects([row("Gardening", "NATURALISTIC_ABILITY"), row("Work Habits")]);
    await ClassSyncService.syncClasses();

    const grade = await setupGrade();
    expect(grade.sections.map((row) => row.name)).toEqual(["I. Social-Emotional Development", "GSC"]);
    expect(grade.subjects.map((subject) => subject.name).sort()).toEqual([testSubject("Gardening"), testSubject("Work Habits")]);
  });

  it("takes a section out of the grade and keeps its subject, so the reports written with it stay", async () => {
    const area = (await setupGrade()).sections[0]!;
    const res = await call<ReportSectionResponse[]>("DELETE", `/api/report-sections/${area.id}`, await asManager());

    expect(res.body.data!.map((row) => row.name)).toEqual(["GSC"]);
    expect(await prismaClient.subject.findUnique({ where: { id: area.subject_id }, select: { own: true } })).toEqual({ own: true });
    expect(await prismaClient.gradeSubject.count({ where: { subject_id: area.subject_id } })).toBe(0);
    await prismaClient.subject.delete({ where: { id: area.subject_id } });
  });
});
