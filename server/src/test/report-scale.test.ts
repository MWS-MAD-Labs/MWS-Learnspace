import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassNarrativeResponse } from "../model/class-narrative-model";
import type { GradeSetupResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("scale-homeroom");
const manager = people.create("scale-manager");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MANAGER = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];

async function call<T>(method: "GET" | "PUT", url: string, person: TestPerson, permissions: Permission[], body?: unknown) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  const res = await web.request(url, { method, headers: { cookie: await hubCookie(person), ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let unitId = "";
let semester = "";
let math = "";

describe("the levels of the narrative of a unit", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "scale-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), subject_id: centralId("scale-math"), subject_name: testSubject("Math"), subject_pillar: "INTELLECT", workforce_member: memberFor(homeroom.email, "scale-homeroom", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    const klass = (await findTestClasses()).find((row) => row.name === "Class 1a")!;
    classId = klass.id;
    unitId = (await prismaClient.grade.findUniqueOrThrow({ where: { id: klass.grade_id }, select: { unit_id: true } })).unit_id!;
    semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const scaleUrl = () => `/api/units/${unitId}/report-scale`;
  const narrative = () => `/api/classes/${classId}/mid-semester-reports/${semester}/narrative`;
  const saveMath = (level: number) =>
    call<ClassNarrativeResponse>("PUT", `${narrative()}/subjects/${math}`, homeroom, WRITER, { expected_version: 0, focus: "Focus.", groups: [{ level, is_rest: true, student_ids: [], texts: { accomplishments: "#N counts." } }] });

  it("has the default three for every kind until the unit names its own", async () => {
    const setup = await call<GradeSetupResponse>("GET", "/api/grades", manager, MANAGER);
    expect(setup.body.data!.units.find((row) => row.id === unitId)!.scales).toEqual([
      { kind: "MONTHLY", levels: ["Exploring", "Emerging", "Thriving"] },
      { kind: "MID_SEMESTER", levels: ["Exploring", "Emerging", "Thriving"] },
      { kind: "SEMESTER", levels: ["Exploring", "Emerging", "Thriving"] },
    ]);
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, homeroom, WRITER);
    expect((await call<ClassNarrativeResponse>("GET", narrative(), homeroom, WRITER)).body.data!.scale).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect((await saveMath(4)).status).toBe(400);
  });

  it("takes three to six names, each its own, only from who manages the reports", async () => {
    const four = ["Exploring", "Emerging", "Thriving", "Bridging Over"];
    expect((await call("PUT", scaleUrl(), homeroom, WRITER, { kind: "MID_SEMESTER", levels: four })).status).toBe(403);
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: ["A", "B"] })).status).toBe(400);
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: [...four, "E", "F", "G"] })).status).toBe(400);
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: ["A", "a", "B"] })).status).toBe(400);
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: ["A", "B", "x".repeat(41)] })).status).toBe(400);
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "WEEKLY", levels: four })).status).toBe(400);
    const res = await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: four.map((name) => ` ${name} `) });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ kind: "MID_SEMESTER", levels: four });
    const setup = await call<GradeSetupResponse>("GET", "/api/grades", manager, MANAGER);
    expect(setup.body.data!.units.find((row) => row.id === unitId)!.scales.map((row) => row.levels.length)).toEqual([3, 4, 3]);
  });

  it("lets the narrative of that kind write at the fourth level", async () => {
    expect((await call<ClassNarrativeResponse>("GET", narrative(), homeroom, WRITER)).body.data!.scale).toEqual(["Exploring", "Emerging", "Thriving", "Bridging Over"]);
    const saved = await saveMath(4);
    expect(saved.status).toBe(200);
    expect(saved.body.data!.subjects.find((row) => row.subject_id === math)!.groups).toMatchObject([{ level: 4, is_rest: true }]);
  });

  it("takes six levels, and takes none away while a narrative being written still has students at it", async () => {
    const six = ["One", "Two", "Three", "Four", "Five", "Six"];
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: six })).status).toBe(200);
    expect((await call<ClassNarrativeResponse>("GET", narrative(), homeroom, WRITER)).body.data!.scale).toEqual(six);
    const refused = await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: ["One", "Two", "Three"] });
    expect(refused.status).toBe(409);
    expect(refused.body.errors).toContain("Class 1a");
    // Down to the level still used is fine.
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: six.slice(0, 4) })).status).toBe(200);
  });

  it("keeps the names an approved narrative was approved with, and lets the unit take away the levels only it used", async () => {
    const kept = ["Exploring", "Emerging", "Thriving", "Bridging Over"];
    await prismaClient.classNarrative.updateMany({ where: { class_id: classId, kind: "MID_SEMESTER" }, data: { scale: kept } });
    expect((await call("PUT", scaleUrl(), manager, MANAGER, { kind: "MID_SEMESTER", levels: ["A", "B", "C"] })).status).toBe(200);
    expect((await call<ClassNarrativeResponse>("GET", narrative(), homeroom, WRITER)).body.data!.scale).toEqual(kept);
  });
});
