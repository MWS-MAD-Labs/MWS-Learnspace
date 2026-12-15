import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import type { ClassReportResponse, ClassReportSheetResponse, GradeSetupResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("subject-scale-homeroom");
const manager = people.create("subject-scale-manager");
const outsider = people.create("subject-scale-outside");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MANAGER = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const MONTH = "2026-09";
const DEFAULT = ["Beginner", "Developing", "Achieved"];

async function call<T>(method: "GET" | "PUT", url: string, person: TestPerson, permissions: Permission[], body?: unknown) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  const res = await web.request(url, { method, headers: { cookie: await hubCookie(person), ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let unitId = "";
let ana = "";
let math = "";

describe("the levels of a subject scale in a unit", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "subject-scale-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), subject_id: centralId("subject-scale-math"), subject_name: testSubject("Math"), subject_pillar: "INTELLECT", workforce_member: memberFor(homeroom.email, "subject-scale-homeroom", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    const klass = (await findTestClasses()).find((row) => row.name === "Class 1a")!;
    classId = klass.id;
    unitId = (await prismaClient.grade.findUniqueOrThrow({ where: { id: klass.grade_id }, select: { unit_id: true } })).unit_id!;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" })]);
    await StudentSyncService.syncStudents();
    ana = (await findTestStudents()).find((row) => row.full_name === "Ana Lestari")!.id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
    await call("GET", root(), homeroom, WRITER);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    FakeCentral.resetStudents();
    await deleteAllTestData();
    await people.cleanup();
  });

  const url = () => `/api/units/${unitId}/scale-levels`;
  const root = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
  const narrative = () => `${root()}/narrative`;
  const read = async () => (await call<ClassNarrativeResponse>("GET", narrative(), homeroom, WRITER)).body.data!;
  const saveMath = async (level: number) =>
    call<ClassNarrativeResponse>("PUT", `${narrative()}/subjects/${math}`, homeroom, WRITER, { expected_version: (await read()).subjects.find((row) => row.subject_id === math)!.version, focus: "", objectives: [{ text: "Count", levels: { [ana]: level } }] });

  it("has the default names of each scale until the unit names its own, and says them beside the scale of a subject", async () => {
    const setup = await call<GradeSetupResponse>("GET", "/api/grades", manager, MANAGER);
    expect(setup.body.data!.units.find((row) => row.id === unitId)!.subject_scales).toEqual([
      { scale: "BEGINNER", levels: DEFAULT },
      { scale: "EXPLORING", levels: ["Exploring", "Emerging", "Thriving"] },
    ]);
    const report = await call<ClassReportResponse>("GET", root(), homeroom, WRITER);
    expect(report.body.data!.subjects.find((row) => row.subject.id === math)).toMatchObject({ scale: "BEGINNER", level_names: DEFAULT });
    expect((await read()).subjects.find((row) => row.subject_id === math)).toMatchObject({ scale: "BEGINNER", level_names: DEFAULT });
    expect((await saveMath(4)).status).toBe(400);
  });

  it("takes three to six names, each its own, only from who manages the reports of the unit", async () => {
    const five = ["Starting", "Beginner", "Developing", "Achieved", "Mastered"];
    expect((await call("PUT", url(), homeroom, WRITER, { scale: "BEGINNER", levels: five })).status).toBe(403);
    expect((await call("PUT", url(), outsider, [Permission.REPORT_READ, Permission.REPORT_MANAGE], { scale: "BEGINNER", levels: five })).status).toBe(403);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: ["A", "B"] })).status).toBe(400);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: [...five, "F", "G"] })).status).toBe(400);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: ["A", "a", "B"] })).status).toBe(400);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "NOPE", levels: five })).status).toBe(400);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: five, extra: 1 })).status).toBe(400);
    const res = await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: five.map((name) => ` ${name} `) });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ scale: "BEGINNER", levels: five });
    const setup = await call<GradeSetupResponse>("GET", "/api/grades", manager, MANAGER);
    expect(setup.body.data!.units.find((row) => row.id === unitId)!.subject_scales.map((row) => row.levels.length)).toEqual([5, 3]);
  });

  it("lets an objective be marked at the new levels, and no further", async () => {
    expect((await read()).subjects.find((row) => row.subject_id === math)!.level_names).toHaveLength(5);
    expect((await saveMath(6)).status).toBe(400);
    expect((await saveMath(5)).status).toBe(200);
  });

  it("takes no level away while a narrative being written still gives it at an objective", async () => {
    const refused = await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: DEFAULT });
    expect(refused.status).toBe(409);
    expect(refused.body.errors).toContain("Class 1a");
    // Renaming, or taking away only levels nobody was given, is fine.
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: ["S", "B", "D", "A", "M"] })).status).toBe(200);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "EXPLORING", levels: ["Exploring", "Emerging", "Thriving", "Soaring"] })).status).toBe(200);
    expect((await call("PUT", url(), manager, MANAGER, { scale: "EXPLORING", levels: ["Exploring", "Emerging", "Thriving"] })).status).toBe(200);
  });

  it("keeps the names an approved narrative was approved with, in the narrative, the report and the sheet", async () => {
    const kept = { BEGINNER: ["S", "B", "D", "A", "M"], EXPLORING: ["Exploring", "Emerging", "Thriving"] };
    await prismaClient.classNarrative.updateMany({ where: { class_id: classId, kind: "MONTHLY" }, data: { subject_scales: kept } });
    expect((await call("PUT", url(), manager, MANAGER, { scale: "BEGINNER", levels: DEFAULT })).status).toBe(200);
    expect((await read()).subjects.find((row) => row.subject_id === math)!.level_names).toEqual(kept.BEGINNER);
    const report = await call<ClassReportResponse>("GET", root(), homeroom, WRITER);
    expect(report.body.data!.subjects.find((row) => row.subject.id === math)!.level_names).toEqual(kept.BEGINNER);
    const sheet = await call<ClassReportSheetResponse>("GET", `${root()}/students/${ana}/sheet`, homeroom, WRITER);
    expect(sheet.status).toBe(200);
    expect(sheet.body.data!.subjects.find((row) => row.subject.id === math)!.level_names).toEqual(kept.BEGINNER);
  });
});
