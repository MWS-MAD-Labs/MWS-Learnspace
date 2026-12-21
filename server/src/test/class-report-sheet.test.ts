import { seedFocus, seedHomeroom, seedLevels, seedNarrativeSubject, seedObjectives, approveNarrative } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportStatus } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportResponse, ClassReportSheetResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { classReportDocument, classReportFileName } from "../utils/class-report-pdf";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("sheet-homeroom");
const mathTeacher = people.create("sheet-math");
const artTeacher = people.create("sheet-art");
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

let classId = "";
let ana = "";
const base = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
const sheetUrl = (id: string) => `${base()}/students/${id}/sheet`;

describe("the sheet and the PDF of a student for the month", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "sheet-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "sheet-math", mathTeacher.sub) }),
      centralAssignment("1a", { subject: testSubject("Art"), workforce_member: memberFor(artTeacher.email, "sheet-art", artTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    const klass = (await findTestClasses()).find((row) => row.name === "Class 1a")!;
    classId = klass.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" })]);
    await StudentSyncService.syncStudents();
    ana = (await findTestStudents())[0]!.id;
    // Mathematics is marked on the first scale and Art on the second.
    const manager = await signIn(people.create("sheet-manager"), [...WRITER, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
    const subject = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;
    await call("PUT", `/api/grades/${klass.grade_id}/subjects`, manager, { subjects: [{ subject_id: await subject("Math"), scale: "EXPLORING" }, { subject_id: await subject("Art"), scale: "BEGINNER" }] });

    const report = await call<ClassReportResponse>("GET", base(), await signIn(homeroom));
    for (const [person, name, focus, texts] of [
      [mathTeacher, "Math", "Circles and volume.", ["Identify parts of a circle", "Find volumes"]],
      [artTeacher, "Art", "Surrealism.", ["Identify surrealism art"]],
    ] as const) {
      void person;
      const section = report.body.data!.subjects.find((row) => row.subject.name === testSubject(name))!;
      const ids = await seedObjectives(classId, section.subject.id, [...texts], MONTH);
      await approveNarrative(classId, MONTH);
      await seedFocus(classId, section.subject.id, focus);
      const objectives = ids.map((id) => ({ id }));
      await seedLevels(classId, MONTH, ana, section.subject.id, Object.fromEntries(objectives.map((objective, index) => [objective.id, index === 0 ? 3 : 2])));
      // The sheet reads the objectives and levels from the narrative.
      await seedNarrativeSubject(classId, MONTH, section.subject.id, ids.map((id, index) => ({ id, text: texts[index]! })), Object.fromEntries(ids.map((id, index) => [id, { [ana]: index === 0 ? 3 : 2 }])));
    }
    await seedHomeroom(classId, MONTH, ana, { highlights: "Ana did well this month.", areas_of_growth: "Reads more.", goals_next_month: "Goals.", classroom_support: "Support.", parental_support: "Home.", closing: "Your progress is clear, Ana!" });
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("is made of the report: the focus of each subject, the level of the student at each objective, and the parts of the homeroom teacher", async () => {
    const res = await call<ClassReportSheetResponse>("GET", sheetUrl(ana), await signIn(homeroom));

    expect(res.status).toBe(200);
    const sheet = res.body.data!;
    expect(sheet).toMatchObject({ month: MONTH, status: ClassReportStatus.DRAFT, class: { name: "Class 1a" }, student: { full_name: "Ana Lestari" }, highlights: "Ana did well this month.", areas_of_growth: "Reads more.", closing: "Your progress is clear, Ana!" });
    const math = sheet.subjects.find((row) => row.subject.name === testSubject("Math"))!;
    expect(math).toMatchObject({ scale: "EXPLORING", focus: "Circles and volume." });
    expect(Object.values(math.levels).sort()).toEqual([2, 3]);
  });

  it("is read, never made: a month with no report is not found, and a student who is not in the class too", async () => {
    const cookie = await signIn(homeroom);
    expect((await call("GET", `/api/classes/${classId}/monthly-reports/2026-02/students/${ana}/sheet`, cookie)).status).toBe(404);
    expect((await call("GET", sheetUrl(crypto.randomUUID()), cookie)).status).toBe(404);
    expect(await prismaClient.classReport.count({ where: { class_id: classId } })).toBe(1);
  });

  it("is for who reads the reports and may see the class", async () => {
    expect((await call("GET", sheetUrl(ana), await signIn(people.create("sheet-outsider")))).status).toBe(403);
    expect((await call("GET", sheetUrl(ana), await signIn(people.create("sheet-no-permission"), []))).status).toBe(403);
  });

  it("has the Kop at the head of the first page, the words of the teachers, and a table for each scale with the level marked", async () => {
    const sheet = (await call<ClassReportSheetResponse>("GET", sheetUrl(ana), await signIn(homeroom))).body.data!;

    // The profile of the student is on the sheet, as on the cover of the Mid Semester report.
    expect(sheet.profile).toEqual({ birth_date: null, father: null, mother: null, father_phone: null, mother_phone: null, address: null });

    const document = classReportDocument(sheet);
    const text = JSON.stringify(document);

    expect(text).toContain("Ana Lestari");
    expect(text).toContain("Circles and volume.");
    expect(text).toContain("Ana did well this month.");
    expect(text).toContain("Draft");
    // The Kop is at the head of the first page only: in the content, and no header repeats it.
    expect(document.header).toBeUndefined();
    expect(JSON.stringify((document.content as unknown[]).slice(0, 2))).toContain("MILLENNIA WORLD SCHOOL");
    expect(JSON.stringify(document.content).match(/MILLENNIA WORLD SCHOOL/g)).toHaveLength(1);
    // The name of a subject stands alone, bold, and its words are the paragraph after it.
    expect(text).toContain(`"text":"${testSubject("Math")}","bold":true`);
    expect(text).not.toContain(`"text":"${testSubject("Math")}  "`);
    const tables = JSON.stringify(document.content).match(/"headerRows":1/g) ?? [];
    // The focus and the highlight of the subjects in one table, then a table of objectives for each scale.
    expect(tables).toHaveLength(3);
    // The profile is left out, as on the page: the student is in the Kop, and no note of the family is at the foot.
    expect(text).not.toContain("STUDENT PROFILE");
    expect(text).not.toContain("Confidential");
    // The objectives follow the words on the same page when there is room; only the photos start a page of their own.
    expect(JSON.stringify(document.content)).not.toContain('"pageBreak":"before"');
    expect(text).toContain('"text":"Learning Focus"');
    // The names of the levels of both scales head their tables, and the level reached is marked with a cross.
    for (const name of ["Exploring", "Emerging", "Thriving", "Beginner", "Developing", "Achieved"]) expect(text).toContain(name);
    // The level reached is a drawn tick, not a letter.
    expect(text).toContain('"canvas":[{"type":"polyline"');
    expect(text).not.toContain('"text":"X"');
  });

  it("reads the learning focus as one text when the month has a general focus: the general paragraph, then each subject, with no table", async () => {
    const sheet = (await call<ClassReportSheetResponse>("GET", sheetUrl(ana), await signIn(homeroom))).body.data!;
    const one = { ...sheet, focus_general: "This month the class explored enterprise." };
    const content = JSON.stringify(classReportDocument(one).content);
    expect(content).toContain("This month the class explored enterprise.");
    expect(content.indexOf("This month the class explored enterprise.")).toBeLessThan(content.indexOf("Circles and volume."));
    // Only the tables of objectives are left.
    expect(content.match(/"headerRows":1/g) ?? []).toHaveLength(2);
    // Without a general focus the month keeps the table of subjects.
    expect(JSON.stringify(classReportDocument({ ...sheet, focus_general: "  " }).content).match(/"headerRows":1/g) ?? []).toHaveLength(3);
  });

  it("is a PDF to keep, with a file name of plain letters, never cached", async () => {
    const res = await web.request(`${sheetUrl(ana)}/pdf`, { headers: { cookie: await signIn(homeroom) } });

    expect(res.status).toBe(200);
    expect(new TextDecoder().decode((await res.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("content-disposition")).toContain('filename="Ana Lestari - Monthly Report 2026-11.pdf"');
    expect(classReportFileName({ student: { full_name: "Ána / Lestari" } as ClassReportSheetResponse["student"], month: MONTH })).toBe("na Lestari - Monthly Report 2026-11.pdf");
  });
});
