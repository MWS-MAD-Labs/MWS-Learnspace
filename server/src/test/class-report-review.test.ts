import { seedFocus, seedHighlight } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportDecision, ClassReportStatus } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("review-homeroom");
const supporting = people.create("review-supporting");
const mathTeacher = people.create("review-math");
const coordinator = people.create("review-coordinator");
const principal = people.create("review-principal");
const MONTH = "2026-11";
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const COORDINATOR = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];

async function call<T>(method: "GET" | "PUT" | "POST", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

let classId = "";
let ana = "";
let mathId = "";
let objectives: string[] = [];
const base = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
const report = async (person = homeroom, permissions: Permission[] = WRITER) => (await call<ClassReportResponse>("GET", base(), await signIn(person, permissions))).body.data!;
const submit = async (person: TestPerson, version: number, permissions: Permission[] = WRITER) => call<ClassReportResponse>("POST", `${base()}/submit`, await signIn(person, permissions), { expected_version: version });
const decide = async (stage: "coordinator" | "director", person: TestPerson, permissions: Permission[], body: unknown) => call<ClassReportResponse>("POST", `${base()}/${stage}-decision`, await signIn(person, permissions), body);
const writeHomeroom = async () => call("PUT", `${base()}/students/${ana}`, await signIn(homeroom), { expected_version: 0, areas_of_growth: "a", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "Well done" });

describe("the review of the monthly report of a class", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "review-homeroom", homeroom.sub) }),
      centralAssignment("1a", { role: TeacherRole.SUPPORTING_HOMEROOM, subject: null, workforce_member: memberFor(supporting.email, "review-supporting", supporting.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "review-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" })]);
    await StudentSyncService.syncStudents();
    ana = (await findTestStudents())[0]!.id;
    const created = await report();
    const math = created.subjects[0]!;
    mathId = math.subject.id;
    const cookie = await signIn(mathTeacher);
    const saved = await call<ClassReportResponse>("PUT", `${base()}/subjects/${mathId}`, cookie, { expected_version: math.version, focus: "", objectives: [{ text: "One" }, { text: "Two" }] });
    await seedFocus(classId, mathId, "Circles");
    objectives = saved.body.data!.subjects[0]!.objectives.map((objective) => objective.id);
    await call("PUT", `${base()}/students/${ana}/subjects/${mathId}`, cookie, { expected_version: 0, highlight: "", levels: { [objectives[0]!]: 3, [objectives[1]!]: 2 } });
    await seedHighlight(ana, mathId, "Good");
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("cannot be sent while a student is not done in every subject and the homeroom parts, and says how many are not", async () => {
    const before = await report();
    expect(before).toMatchObject({ status: ClassReportStatus.DRAFT, can_send: true, can_submit: false, not_ready_students: 1, reviews: [] });

    const res = await submit(homeroom, before.version);

    expect(res.status).toBe(409);
  });

  it("is sent only by the homeroom teacher of the class, not by the supporting one, a subject teacher, or a reviewer", async () => {
    expect((await writeHomeroom()).status).toBe(200);
    const ready = await report();
    expect(ready).toMatchObject({ can_submit: true, not_ready_students: 0 });
    expect((await report(mathTeacher)).can_submit).toBe(false);
    expect((await report(mathTeacher)).can_send).toBe(false);
    expect((await report(supporting)).can_submit).toBe(false);

    expect((await submit(mathTeacher, ready.version)).status).toBe(403);
    expect((await submit(supporting, ready.version)).status).toBe(403);
    expect((await submit(coordinator, ready.version, COORDINATOR)).status).toBe(403);
  });

  it("locks what was written once it is sent, and puts it before the coordinator with a line in the trail", async () => {
    const ready = await report();

    const sent = await submit(homeroom, ready.version);

    expect(sent.status).toBe(200);
    expect(sent.body.data).toMatchObject({ status: ClassReportStatus.COORDINATOR_REVIEW, version: ready.version + 1, can_submit: false });
    expect(sent.body.data!.reviews.map((row) => row.decision)).toEqual([ClassReportDecision.SUBMITTED]);
    const section = (await report()).subjects[0]!;
    expect(section.can_write).toBe(false);
    expect((await call("PUT", `${base()}/subjects/${mathId}`, await signIn(mathTeacher), { expected_version: section.version, focus: "x", objectives: [] })).status).toBe(409);
    expect((await call("PUT", `${base()}/students/${ana}`, await signIn(homeroom), { expected_version: 1, areas_of_growth: "x", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "" })).status).toBe(409);
    expect((await submit(homeroom, ready.version + 1)).status).toBe(409);
  });

  it("is reviewed at each stage only by who holds that stage's permission, and only while it waits there", async () => {
    const waiting = await report(coordinator, COORDINATOR);
    expect(waiting.can_review).toBe(true);
    expect((await report(principal, PRINCIPAL)).can_review).toBe(false);

    expect((await decide("coordinator", principal, PRINCIPAL, { command: "APPROVE", expected_version: waiting.version })).status).toBe(403);
    expect((await decide("director", coordinator, COORDINATOR, { command: "APPROVE", expected_version: waiting.version })).status).toBe(403);
    expect((await decide("coordinator", homeroom, WRITER, { command: "APPROVE", expected_version: waiting.version })).status).toBe(403);
    // The principal holds the permission, but the report is not at the principal's stage yet.
    expect((await decide("director", principal, PRINCIPAL, { command: "APPROVE", expected_version: waiting.version })).status).toBe(409);
  });

  it("is sent back with a reason, which opens it again for writing and sending", async () => {
    const waiting = await report(coordinator, COORDINATOR);
    expect((await decide("coordinator", coordinator, COORDINATOR, { command: "REQUEST_REVISION", comment: "  ", expected_version: waiting.version })).status).toBe(400);
    expect((await decide("coordinator", coordinator, COORDINATOR, { command: "REQUEST_REVISION", comment: "Too short.", expected_version: waiting.version - 1 })).status).toBe(409);

    const back = await decide("coordinator", coordinator, COORDINATOR, { command: "REQUEST_REVISION", comment: "Add more to Areas of Growth.", expected_version: waiting.version });

    expect(back.body.data).toMatchObject({ status: ClassReportStatus.REVISION_REQUESTED, can_review: false });
    expect(back.body.data!.reviews[0]).toMatchObject({ decision: ClassReportDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add more to Areas of Growth." });
    const open = await report();
    expect(open.subjects[0]!.can_write).toBe(false);
    expect((await report(mathTeacher)).subjects[0]!.can_write).toBe(true);
    expect((await call("PUT", `${base()}/students/${ana}`, await signIn(homeroom), { expected_version: 1, areas_of_growth: "More.", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "Well done" })).status).toBe(200);
    expect((await submit(homeroom, open.version)).status).toBe(200);
  });

  it("goes from the coordinator to the principal, and is approved when the principal approves, with the whole trail kept newest first", async () => {
    const waiting = await report(coordinator, COORDINATOR);
    const second = await decide("coordinator", coordinator, COORDINATOR, { command: "APPROVE", expected_version: waiting.version });
    expect(second.body.data).toMatchObject({ status: ClassReportStatus.DIRECTOR_REVIEW });
    expect((await report(principal, PRINCIPAL)).can_review).toBe(true);
    expect((await report(coordinator, COORDINATOR)).can_review).toBe(false);

    const done = await decide("director", principal, PRINCIPAL, { command: "APPROVE", expected_version: second.body.data!.version });

    expect(done.body.data).toMatchObject({ status: ClassReportStatus.APPROVED, can_review: false });
    expect(done.body.data!.reviews.map((row) => row.decision)).toEqual([
      ClassReportDecision.DIRECTOR_APPROVED,
      ClassReportDecision.COORDINATOR_APPROVED,
      ClassReportDecision.SUBMITTED,
      ClassReportDecision.COORDINATOR_REVISION_REQUESTED,
      ClassReportDecision.SUBMITTED,
    ]);
    expect(done.body.data!.reviews[0]!.actor_name).toBeTruthy();
    expect((await prismaClient.classReportReview.count({ where: { report: { class_id: classId } } }))).toBe(5);
  });

  it("is not changed after it is approved, and an approval is not decided twice", async () => {
    const approved = await report();
    expect((await call("PUT", `${base()}/students/${ana}`, await signIn(homeroom), { expected_version: 2, areas_of_growth: "x", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "" })).status).toBe(409);
    expect((await decide("director", principal, PRINCIPAL, { command: "APPROVE", expected_version: approved.version })).status).toBe(409);
  });
});
