import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportStatus, ReportSubjectSource } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("section-homeroom");
const mathTeacher = people.create("section-math");
const artTeacher = people.create("section-art");
// A second teacher of mathematics who may read the reports and not write them.
const watcher = people.create("section-watcher");
const MONTH = "2026-11";
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];

async function call<T>(method: "GET" | "PUT", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

const classId = async () => (await findTestClasses()).find((klass) => klass.name === "Class 1a")!.id;
const subjectId = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;
const report = async (cookie: string, month = MONTH) => call<ClassReportResponse>("GET", `/api/classes/${await classId()}/monthly-reports/${month}`, cookie);
const save = async (cookie: string, subject: string, body: unknown, month = MONTH) => call<ClassReportResponse>("PUT", `/api/classes/${await classId()}/monthly-reports/${month}/subjects/${await subjectId(subject)}`, cookie, body);
const ofSubject = (data: ClassReportResponse, name: string) => data.subjects.find((section) => section.subject.name === testSubject(name))!;

describe("the sections of the monthly report of a class", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "section-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "section-math", mathTeacher.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(watcher.email, "section-watcher", watcher.sub) }),
      centralAssignment("1a", { subject: testSubject("Art"), workforce_member: memberFor(artTeacher.email, "section-art", artTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is made once for a class and a month with a section for each subject of the class, and read again as it is", async () => {
    const first = await report(await signIn(homeroom));

    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ month: MONTH, status: ClassReportStatus.DRAFT, version: 1 });
    expect(first.body.data!.subjects.map((section) => [section.subject.name, section.source, section.focus, section.objectives, section.version])).toEqual([
      [testSubject("Art"), ReportSubjectSource.SUBJECT_TEACHER, "", [], 1],
      [testSubject("Math"), ReportSubjectSource.SUBJECT_TEACHER, "", [], 1],
    ]);
    const again = await report(await signIn(homeroom));
    expect(again.body.data!.id).toBe(first.body.data!.id);
    expect(await prismaClient.classReport.count({ where: { class_id: await classId() } })).toBe(1);
  });

  it("tells the pillar of each subject, the same subject as in the Mid Semester report, and lists them by pillar before name, the ones under none last", async () => {
    const cookie = await signIn(homeroom);
    expect((await report(cookie)).body.data!.subjects.map((section) => section.subject.pillar)).toEqual([null, null]);
    await prismaClient.subject.update({ where: { id: await subjectId("Math") }, data: { pillar: "ARTISTIC_ABILITY" } });
    await prismaClient.subject.update({ where: { id: await subjectId("Art") }, data: { pillar: "INTELLECT" } });

    const res = (await report(cookie)).body.data!;
    expect(res.subjects.map((section) => [section.subject.name, section.subject.pillar])).toEqual([[testSubject("Math"), "ARTISTIC_ABILITY"], [testSubject("Art"), "INTELLECT"]]);
    const overview = await call<{ subjects: { name: string; pillar: string | null }[] }>("GET", `/api/classes/${await classId()}/monthly-reports/${MONTH}/overview`, cookie);
    expect(overview.body.data!.subjects.map((subject) => [subject.name, subject.pillar])).toEqual([[testSubject("Math"), "ARTISTIC_ABILITY"], [testSubject("Art"), "INTELLECT"]]);

    await prismaClient.subject.updateMany({ where: { name: { in: [testSubject("Math"), testSubject("Art")] } }, data: { pillar: null } });
  });

  it("names the assigned writer but has no direct report subject writer", async () => {
    const own = await report(await signIn(mathTeacher));
    expect(ofSubject(own.body.data!, "Math").can_write).toBe(true);
    expect(ofSubject(own.body.data!, "Art").can_write).toBe(false);
    expect((await save(await signIn(mathTeacher), "Math", { expected_version: 1, focus: "x", objectives: [] })).status).toBe(404);
  });

  it("refuses a month that is not written as YYYY-MM", async () => {
    const cookie = await signIn(mathTeacher);
    expect((await report(cookie, "2026-13")).status).toBe(400);
    expect((await report(cookie, "26-11")).status).toBe(400);
  });

  it("adds a section for a subject that came into the class after the report was made", async () => {
    const manager = await signIn(people.create("section-manager"), [...WRITER, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
    const english = await prismaClient.subject.create({ data: { name_key: testSubject("English").toLowerCase(), name: testSubject("English"), synced_at: new Date() } });
    const grade = (await findTestClasses()).find((klass) => klass.name === "Class 1a")!.grade_id;
    expect((await call("PUT", `/api/grades/${grade}/subjects`, manager, { subjects: [{ subject_id: english.id, scale: "EXPLORING" }] })).status).toBe(200);

    const data = (await report(await signIn(homeroom))).body.data!;

    expect(data.subjects.map((section) => section.subject.name)).toContain(testSubject("English"));
    expect(ofSubject(data, "English")).toMatchObject({ scale: "EXPLORING", source: ReportSubjectSource.HOMEROOM, can_write: true });
  });

  it("is seen only by who may see the class", async () => {
    expect((await report(await signIn(people.create("section-outsider")))).status).toBe(403);
    expect((await report(await signIn(people.create("section-no-permission"), []))).status).toBe(403);
  });
});
