import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("unit-scale-homeroom");
const manager = people.create("unit-scale-manager");
// Manages the reports, but of no unit.
const outside = people.create("unit-scale-outside");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MANAGER = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];

async function put(url: string, person: TestPerson, permissions: Permission[], body: unknown) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  const res = await web.request(url, { method: "PUT", headers: { cookie: await hubCookie(person), "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: { updated: number }; errors?: string } };
}

let primary = "";
let gradeOne = "";
let gradeTwo = "";
let otherGrade = "";
let math = "";
let art = "";
const scaleOf = async (gradeId: string, subjectId: string) => (await prismaClient.gradeSubject.findUniqueOrThrow({ where: { grade_id_subject_id: { grade_id: gradeId, subject_id: subjectId } }, select: { scale: true } })).scale;

describe("the scale of the subjects of every grade of a unit at once", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("1a"),
      centralClass("2a", { grade_id: centralId("grade-2"), grade_name: "Grade 2" }),
      centralClass("7a", { grade_id: centralId("grade-7"), grade_name: "Grade 7", unit_id: centralId("secondary"), unit_name: "Secondary" }),
    ]);
    const teacher = memberFor(homeroom.email, "unit-scale-homeroom", homeroom.sub);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: teacher }),
      centralAssignment("1a", { subject: testSubject("Math"), subject_id: centralId("unit-math"), subject_name: testSubject("Math"), workforce_member: teacher }),
      centralAssignment("1a", { subject: testSubject("Art"), subject_id: centralId("unit-art"), subject_name: testSubject("Art"), workforce_member: teacher }),
    ]);
    await ClassSyncService.syncClasses();
    const classes = await findTestClasses();
    const gradeOf = async (name: string) => prismaClient.grade.findUniqueOrThrow({ where: { id: classes.find((row) => row.name === name)!.grade_id }, select: { id: true, unit_id: true } });
    const one = await gradeOf("Class 1a");
    gradeOne = one.id;
    primary = one.unit_id!;
    gradeTwo = (await gradeOf("Class 2a")).id;
    otherGrade = (await gradeOf("Class 7a")).id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;
    art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") } })).id;
    await prismaClient.gradeSubject.deleteMany({ where: { grade_id: { in: [gradeOne, gradeTwo, otherGrade] } } });
    await prismaClient.gradeSubject.createMany({
      data: [
        { grade_id: gradeOne, subject_id: math, scale: "EXPLORING" },
        { grade_id: gradeOne, subject_id: art, scale: "EXPLORING" },
        { grade_id: gradeTwo, subject_id: math, scale: "EXPLORING" },
        { grade_id: otherGrade, subject_id: math, scale: "EXPLORING" },
      ],
    });
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const url = () => `/api/units/${primary}/subject-scales`;

  it("sets the scale of a subject in every grade of the unit that has it, and no other grade", async () => {
    const res = await put(url(), manager, MANAGER, { subjects: [{ subject_id: math, scale: "BEGINNER" }] });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ updated: 2 });
    expect(await scaleOf(gradeOne, math)).toBe("BEGINNER");
    expect(await scaleOf(gradeTwo, math)).toBe("BEGINNER");
    expect(await scaleOf(otherGrade, math)).toBe("EXPLORING");
    expect(await scaleOf(gradeOne, art)).toBe("EXPLORING");
    // Which subjects a grade has does not change.
    expect(await prismaClient.gradeSubject.count({ where: { grade_id: gradeTwo } })).toBe(1);
  });

  it("refuses a subject no grade of the unit has, a body that is not its own, and who does not manage the reports", async () => {
    const name = testSubject("Unit Stranger");
    const stranger = (await prismaClient.subject.upsert({ where: { name_key: name.toLowerCase() }, create: { name, name_key: name.toLowerCase(), synced_at: new Date() }, update: {} })).id;
    expect((await put(url(), manager, MANAGER, { subjects: [{ subject_id: stranger, scale: "BEGINNER" }] })).status).toBe(400);
    expect((await put(url(), manager, MANAGER, { subjects: [] })).status).toBe(400);
    expect((await put(url(), manager, MANAGER, { subjects: [{ subject_id: math, scale: "BEGINNER" }], extra: 1 })).status).toBe(400);
    expect((await put(url(), manager, MANAGER, { subjects: [{ subject_id: math, scale: "HIGH" }] })).status).toBe(400);
    expect((await put(url(), homeroom, WRITER, { subjects: [{ subject_id: math, scale: "EXPLORING" }] })).status).toBe(403);
    expect((await put(url(), outside, [Permission.REPORT_READ, Permission.REPORT_MANAGE], { subjects: [{ subject_id: math, scale: "EXPLORING" }] })).status).toBe(403);
    expect(await scaleOf(gradeOne, math)).toBe("BEGINNER");
    await prismaClient.subject.delete({ where: { id: stranger } });
  });
});
