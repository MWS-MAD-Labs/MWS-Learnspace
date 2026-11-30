import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SyncStatus } from "../constants/sync";
import { TeacherRole } from "../generated/prisma/client";
import { Cache } from "../lib/cache";
import { hasChanges } from "../model/academic-sync-model";
import { CentralUnavailableError } from "../lib/central-http";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { CLASSES_LIST_KEY } from "../service/class-service";
import { ClassSyncService } from "../service/class-sync-service";
import { SUBJECTS_LIST_KEY } from "../service/subject-service";
import { centralId } from "./academic-fixtures";
import {
  centralAssignment,
  centralClass,
  deleteAllTestData,
  deleteTestClassData,
  findTestAssignments,
  findTestClasses,
  findTestGrades,
  findTestSubjects,
  findTestUnits,
  memberFor,
  syncTestYear,
  testSubject,
} from "./class-fixtures";
import { FakeCentral } from "./fake-hub";

const sync = (dryRun = false) => ClassSyncService.syncClasses({ dryRun });

async function syncWith(classes: unknown[], assignments: unknown[] = []) {
  FakeCentral.classes(classes);
  FakeCentral.assignments(assignments);
  return sync();
}

describe("ClassSyncService.syncClasses", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
  });

  afterEach(async () => {
    FakeCentral.resetClasses();
    await Promise.all([redis.del(CLASSES_LIST_KEY), redis.del(SUBJECTS_LIST_KEY)]);
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  it("creates units, grades, classes, subjects and assignments", async () => {
    const result = await syncWith(
      [centralClass("a", { additional_grade_ids: [centralId("grade-2")], additional_grade_names: ["Grade 2"] })],
      [centralAssignment("a"), centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null })],
    );

    expect(result).toMatchObject({
      status: SyncStatus.COMPLETED,
      summary: { units_created: 1, grades_created: 2, classes_created: 1, subjects_created: 1, assignments_created: 2 },
    });
    const [klass] = await findTestClasses();
    expect(klass).toMatchObject({ name: "Class a", is_active: true });
    expect(klass!.grade.name).toBe("Grade 1");
    expect(klass!.additional_grades.map((entry) => entry.grade.name)).toEqual(["Grade 2"]);
    expect((await findTestAssignments()).map((row) => [row.role, row.subject?.name ?? null])).toEqual(
      expect.arrayContaining([
        [TeacherRole.SUBJECT_TEACHER, testSubject("Math")],
        [TeacherRole.HOMEROOM, null],
      ]),
    );
  });

  it("reads every page of a long list", async () => {
    const classes = Array.from({ length: 120 }, (_, index) => centralClass(`p${index}`));

    const result = await syncWith(classes, [centralAssignment("p119")]);

    expect(result).toMatchObject({ summary: { classes_created: 120, assignments_created: 1 } });
    expect(await findTestClasses()).toHaveLength(120);
  });

  it("reports nothing when Central has not changed", async () => {
    await syncWith([centralClass("same")], [centralAssignment("same")]);

    const result = await syncWith([centralClass("same")], [centralAssignment("same")]);

    expect(result.status === SyncStatus.COMPLETED && hasChanges(result.summary)).toBe(false);
  });

  it("updates changed classes, grades and units", async () => {
    await syncWith([centralClass("upd")]);

    const result = await syncWith([
      centralClass("upd", {
        class_name: "Renamed",
        grade_name: "Grade One",
        unit_name: "Primary School",
        additional_grade_ids: [centralId("grade-2")],
        additional_grade_names: ["Grade 2"],
      }),
    ]);

    expect(result).toMatchObject({ summary: { classes_updated: 1, grades_updated: 1, units_updated: 1, grades_created: 1 } });
    const [klass] = await findTestClasses();
    expect(klass!.name).toBe("Renamed");
    expect(klass!.grade.name).toBe("Grade One");
    expect((await findTestUnits())[0]!.name).toBe("Primary School");
  });

  it("keeps a grade's unit when it later shows up only as an additional grade", async () => {
    const asAdditional = { additional_grade_ids: [centralId("grade-2")], additional_grade_names: ["Grade 2"] };
    await syncWith([centralClass("mix", asAdditional)]);
    expect((await findTestGrades()).find((grade) => grade.name === "Grade 2")?.unit).toBeNull();

    await syncWith([centralClass("mix", asAdditional), centralClass("g2", { grade_id: centralId("grade-2"), grade_name: "Grade 2" })]);
    await syncWith([centralClass("mix", asAdditional)]);

    expect((await findTestGrades()).find((grade) => grade.name === "Grade 2")?.unit?.name).toBe("Primary");
  });

  it("deactivates classes Central no longer has and reactivates them when they return", async () => {
    await syncWith([centralClass("keep"), centralClass("gone")]);

    const result = await syncWith([centralClass("keep")]);

    expect(result).toMatchObject({ summary: { classes_deactivated: 1 } });
    expect((await findTestClasses()).map((klass) => [klass.name, klass.is_active])).toEqual([
      ["Class gone", false],
      ["Class keep", true],
    ]);

    expect(await syncWith([centralClass("keep"), centralClass("gone")])).toMatchObject({ summary: { classes_updated: 1 } });
    expect((await findTestClasses()).every((klass) => klass.is_active)).toBe(true);
  });

  it("deletes assignments Central no longer has", async () => {
    const other = centralAssignment("del", { workforce_member: memberFor("other@millennia21.id", "other") });
    await syncWith([centralClass("del")], [centralAssignment("del"), other]);

    const result = await syncWith([centralClass("del")], [centralAssignment("del")]);

    expect(result).toMatchObject({ summary: { assignments_deleted: 1, assignments_created: 0 } });
    expect(await findTestAssignments()).toHaveLength(1);
  });

  it("rejects a repeated assignment and changes nothing", async () => {
    FakeCentral.classes([centralClass("dup")]);
    FakeCentral.assignments([centralAssignment("dup"), centralAssignment("dup")]);

    await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await findTestClasses()).toEqual([]);
  });

  it("follows Central when it renames a subject that has an id: the subject and its assignments stay", async () => {
    const id = centralId("subject-rename");
    const named = (name: string) => ({ subject: name, subject_id: id, subject_name: name });
    await syncWith([centralClass("ren")], [centralAssignment("ren", named(testSubject("Math")))]);
    const [before] = await findTestAssignments();

    const result = await syncWith([centralClass("ren")], [centralAssignment("ren", named(testSubject("Mathematics")))]);

    expect(result).toMatchObject({ summary: { subjects_created: 0, subjects_updated: 1, assignments_created: 0, assignments_deleted: 0 } });
    const [after] = await findTestAssignments();
    expect(after!.id).toBe(before!.id);
    expect(after!.subject).toMatchObject({ id: before!.subject_id, name: testSubject("Mathematics"), central_id: id });
  });

  it("follows the pillar Central places a subject under, keeps it when Central says nothing, and clears it when Central takes it away", async () => {
    const id = centralId("subject-pillar");
    const named = (extra: Record<string, unknown>) => ({ subject: testSubject("Dance"), subject_id: id, subject_name: testSubject("Dance"), ...extra });
    await syncWith([centralClass("pil")], [centralAssignment("pil", named({ subject_pillar: "PASSION" }))]);
    expect((await findTestSubjects())[0]!.pillar).toBe("PASSION");

    // An older Central sends no pillar: what is known stays.
    await syncWith([centralClass("pil")], [centralAssignment("pil", named({}))]);
    expect((await findTestSubjects())[0]!.pillar).toBe("PASSION");

    const moved = await syncWith([centralClass("pil")], [centralAssignment("pil", named({ subject_pillar: "ARTISTIC_ABILITY" }))]);
    expect(moved).toMatchObject({ summary: { subjects_updated: 1, assignments_created: 0 } });
    expect((await findTestSubjects())[0]!.pillar).toBe("ARTISTIC_ABILITY");

    await syncWith([centralClass("pil")], [centralAssignment("pil", named({ subject_pillar: null }))]);
    expect((await findTestSubjects())[0]!.pillar).toBeNull();
  });

  it("gives an id to the subject of the same name that had none, instead of making it twice", async () => {
    const name = testSubject("Geography");
    await syncWith([centralClass("adopt")], [centralAssignment("adopt", { subject: name })]);
    const [before] = await findTestAssignments();

    const result = await syncWith([centralClass("adopt")], [centralAssignment("adopt", { subject: name, subject_id: centralId("subject-adopt"), subject_name: name })]);

    expect(result).toMatchObject({ summary: { subjects_created: 0, subjects_updated: 1, assignments_created: 0 } });
    expect(await findTestSubjects()).toHaveLength(1);
    expect((await findTestAssignments())[0]!.subject_id).toBe(before!.subject_id);
  });

  it("merges the subject a rename lands on when another one without an id has that name", async () => {
    const id = centralId("subject-clash");
    const lone = await prismaClient.subject.create({ data: { name_key: testSubject("Science").toLowerCase(), name: testSubject("Science"), synced_at: new Date() } });
    await syncWith([centralClass("clash")], [centralAssignment("clash", { subject: testSubject("Sci"), subject_id: id, subject_name: testSubject("Sci") })]);

    await syncWith([centralClass("clash")], [centralAssignment("clash", { subject: testSubject("Science"), subject_id: id, subject_name: testSubject("Science") })]);

    const subjects = await findTestSubjects();
    expect(subjects.map((subject) => subject.name)).toEqual([testSubject("Science")]);
    expect(subjects[0]!.id).not.toBe(lone.id);
    expect(subjects[0]!.central_id).toBe(id);
  });

  it("keeps subjects that differ only in case as one assignment", async () => {
    const name = testSubject("Physics");
    const result = await syncWith(
      [centralClass("case")],
      [centralAssignment("case", { subject: name }), centralAssignment("case", { subject: name.toUpperCase() })],
    );

    expect(result).toMatchObject({ summary: { subjects_created: 1, assignments_created: 1 } });
    expect(await findTestAssignments()).toHaveLength(1);
  });

  it("matches subjects without case or extra spaces and keeps them", async () => {
    const name = testSubject("Social Science");
    const spaced = `  ${name.toUpperCase().replace(" ", "   ")}  `;
    await syncWith(
      [centralClass("subj")],
      [centralAssignment("subj", { subject: name }), centralAssignment("subj", { subject: spaced, role: TeacherRole.HOMEROOM })],
    );
    expect((await findTestSubjects()).map((subject) => subject.name)).toEqual([name]);

    await syncWith([centralClass("subj")]);

    expect(await findTestSubjects()).toHaveLength(1);
  });

  it("updates a teacher's person, email and name without recreating the assignment", async () => {
    await syncWith([centralClass("who")], [centralAssignment("who")]);
    const [before] = await findTestAssignments();
    const changed = { ...memberFor("renamed@millennia21.id", "teacher", centralId("new-person")), full_name: "Renamed Teacher" };

    const result = await syncWith([centralClass("who")], [centralAssignment("who", { workforce_member: changed })]);

    expect(result).toMatchObject({ summary: { assignments_updated: 1, assignments_created: 0, assignments_deleted: 0 } });
    const [after] = await findTestAssignments();
    expect(after).toMatchObject({
      id: before!.id,
      member_person_id: centralId("new-person"),
      member_email: "renamed@millennia21.id",
      member_name: "Renamed Teacher",
    });
  });

  it("keeps the job position of a teacher from Central, changes it when Central does, and has none from an older Central", async () => {
    await syncWith([centralClass("job")], [centralAssignment("job", { workforce_member: memberFor("job@millennia21.id", "teacher", centralId("job-person"), "Teacher Bahasa Indonesia") })]);
    const [first] = await findTestAssignments();
    expect(first!.member_job_position).toBe("Teacher Bahasa Indonesia");

    const moved = await syncWith([centralClass("job")], [centralAssignment("job", { workforce_member: memberFor("job@millennia21.id", "teacher", centralId("job-person"), "Homeroom Teacher") })]);
    expect(moved).toMatchObject({ summary: { assignments_updated: 1, assignments_created: 0 } });
    expect((await findTestAssignments())[0]).toMatchObject({ id: first!.id, member_job_position: "Homeroom Teacher" });

    const { job_position: _left, ...older } = memberFor("job@millennia21.id", "teacher", centralId("job-person"));
    await syncWith([centralClass("job")], [centralAssignment("job", { workforce_member: older as ReturnType<typeof memberFor> })]);
    expect((await findTestAssignments())[0]!.member_job_position).toBeNull();
  });

  it("lowercases teacher emails", async () => {
    await syncWith([centralClass("mail")], [centralAssignment("mail", { workforce_member: memberFor("Teacher.Upper@Millennia21.id") })]);

    expect((await findTestAssignments())[0]!.member_email).toBe("teacher.upper@millennia21.id");
  });

  it("fails when the academic year has not been synced", async () => {
    FakeCentral.classes([centralClass("no-year", { academic_year_id: centralId("missing-year") })]);

    await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await findTestClasses()).toEqual([]);
  });

  describe("invalid Central data", () => {
    it.each([
      ["a class name over 30 chars", [centralClass("bad", { class_name: "C".repeat(31) })], []],
      ["an empty grade name", [centralClass("bad", { grade_name: " " })], []],
      ["a unit name over 100 chars", [centralClass("bad", { unit_name: "U".repeat(101) })], []],
      ["a unit id without a name", [centralClass("bad", { unit_name: null })], []],
      ["additional grades without names", [centralClass("bad", { additional_grade_ids: [centralId("g9")] })], []],
      ["more than 20 additional grades", [centralClass("bad", { additional_grade_ids: Array(21).fill("g"), additional_grade_names: Array(21).fill("G") })], []],
      ["a central id over 64 chars", [centralClass("bad", { grade_id: "x".repeat(65) })], []],
      ["a duplicate class id", [centralClass("bad"), centralClass("bad")], []],
      ["a grade with two names", [centralClass("bad-1"), centralClass("bad-2", { grade_name: "Grade X" })], []],
      ["a grade in two units", [centralClass("bad-1"), centralClass("bad-2", { unit_id: centralId("other"), unit_name: "Other" })], []],
      ["a unit with two names", [centralClass("bad-1"), centralClass("bad-2", { grade_id: centralId("g2"), unit_name: "Other" })], []],
      ["an unknown role", [centralClass("bad")], [centralAssignment("bad", { role: "PRINCIPAL" })]],
      ["an unknown member type", [centralClass("bad")], [centralAssignment("bad", { workforce_member: { ...memberFor("a@b.id"), type: "GUEST" } })]],
      ["a missing person id", [centralClass("bad")], [centralAssignment("bad", { workforce_member: { ...memberFor("a@b.id"), person_id: undefined } })]],
      ["a person id over 64 chars", [centralClass("bad")], [centralAssignment("bad", { workforce_member: memberFor("a@b.id", "m", "p".repeat(65)) })]],
      ["an invalid email", [centralClass("bad")], [centralAssignment("bad", { workforce_member: memberFor("not-an-email") })]],
      ["a subject over 100 chars", [centralClass("bad")], [centralAssignment("bad", { subject: "S".repeat(101) })]],
      ["a member name over 150 chars", [centralClass("bad")], [centralAssignment("bad", { workforce_member: { ...memberFor("a@b.id"), full_name: "N".repeat(151) } })]],
      ["an assignment in an unknown class", [centralClass("bad")], [centralAssignment("elsewhere")]],
    ])("rejects %s and changes nothing", async (_, classes, assignments) => {
      FakeCentral.classes(classes);
      FakeCentral.assignments(assignments);

      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
      expect(await findTestClasses()).toEqual([]);
    });

    it("rejects more than 50 pages", async () => {
      FakeCentral.classesRaw({ status: 200, body: { data: [], paging: { total_page: 51, total_item: 5100 } } });
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    });

    it("rejects a page without paging", async () => {
      FakeCentral.classesRaw({ status: 200, body: { success: true, data: [] } });
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    });

    it("rejects a list that changed between pages", async () => {
      FakeCentral.classes([centralClass("moved")], { totalItem: 2 });
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
      expect(await findTestClasses()).toEqual([]);
    });
  });

  describe("Central problems", () => {
    it.each([500, 401, 403])("fails on %d and changes nothing", async (status) => {
      FakeCentral.classes([centralClass("down")]);
      FakeCentral.assignmentsRaw({ status, body: { errors: "x" } });

      await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
      expect(await findTestClasses()).toEqual([]);
    });
  });

  it("skips a second run while the first holds the lock", async () => {
    FakeCentral.classes([centralClass("lock")], { delayMs: 200 });

    const [first, second] = await Promise.all([sync(), sync()]);

    expect([first.status, second.status].sort()).toEqual([SyncStatus.COMPLETED, SyncStatus.SKIPPED]);
    expect(await redis.exists(cacheKey(CacheKey.SYNC_LOCK, SyncJob.CLASSES))).toBe(0);
  });

  it("counts changes without writing on a dry run", async () => {
    FakeCentral.classes([centralClass("dry")]);
    FakeCentral.assignments([centralAssignment("dry")]);

    const result = await sync(true);

    expect(result).toMatchObject({ dry_run: true, summary: { classes_created: 1, assignments_created: 1 } });
    expect(await findTestClasses()).toEqual([]);
    expect(await findTestSubjects()).toEqual([]);
  });

  it("clears the cached lists after a change", async () => {
    await Cache.set(CLASSES_LIST_KEY, [], 60);
    await Cache.set(SUBJECTS_LIST_KEY, [], 60);

    await syncWith([centralClass("cache")], [centralAssignment("cache")]);

    expect(await Cache.get(CLASSES_LIST_KEY)).toBeNull();
    expect(await Cache.get(SUBJECTS_LIST_KEY)).toBeNull();
  });

  it("takes the subjects of a grade from Central, makes the ones new to it, takes away the ones no longer named, and leaves a grade Central names nothing for", async () => {
    const row = (subject: string, pillar: string | null = null) => ({ grade_id: centralId("grade-1"), grade_name: "Grade 1", subject_id: centralId(`subject-${subject}`), subject_name: testSubject(subject), subject_pillar: pillar });
    const grade = async () => (await findTestGrades()).find((item) => item.name === "Grade 1")!;
    const subjectsOf = async () => (await prismaClient.gradeSubject.findMany({ where: { grade_id: (await grade()).id }, select: { subject: { select: { name: true, pillar: true } } } })).map((entry) => entry.subject);
    FakeCentral.classes([centralClass("a")]);
    FakeCentral.assignments([centralAssignment("a")]);

    // Central names no subject for the grade: nothing is taken from it, even a subject chosen here.
    await sync();
    const math = await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } });
    await prismaClient.gradeSubject.create({ data: { grade_id: (await grade()).id, subject_id: math.id } });
    await sync();
    expect(await subjectsOf()).toHaveLength(1);

    FakeCentral.gradeSubjects([row("Art", "ARTISTIC_ABILITY"), row("Music")]);
    await sync();
    expect((await subjectsOf()).map((item) => [item.name, item.pillar]).sort()).toEqual([[testSubject("Art"), "ARTISTIC_ABILITY"], [testSubject("Music"), null]]);

    FakeCentral.gradeSubjects([row("Music")]);
    await sync();
    expect((await subjectsOf()).map((item) => item.name)).toEqual([testSubject("Music")]);

    // A Central that cannot give the list leaves the grade as it is and does not fail the sync.
    FakeCentral.gradeSubjectsRaw({ status: 500, body: { errors: "down" } });
    expect((await sync()).status).toBe(SyncStatus.COMPLETED);
    expect(await subjectsOf()).toHaveLength(1);
  });
});
