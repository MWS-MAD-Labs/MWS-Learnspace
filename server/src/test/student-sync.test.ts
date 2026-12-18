import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SyncStatus } from "../constants/sync";
import { Cache } from "../lib/cache";
import { CentralUnavailableError } from "../lib/central-http";
import { redis } from "../lib/redis";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralSpecialEducation, centralStudent, findTestStudents } from "./student-fixtures";

const sync = (dryRun = false) => StudentSyncService.syncStudents({ dryRun });

async function syncWith(students: unknown[]) {
  FakeCentral.students(students);
  return sync();
}

const rosterKey = (classId: string) => cacheKey(CacheKey.ACADEMIC_STUDENTS, classId);

describe("StudentSyncService.syncStudents", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    await ClassSyncService.syncClasses();
  });

  afterEach(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  it("creates students linked to their class and grade", async () => {
    const result = await syncWith([centralStudent("ana"), centralStudent("budi", { current_class_id: centralId("b"), nis: null })]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { students_created: 2, students_without_class: 0 } });
    const students = await findTestStudents();
    expect(students.map((student) => [student.full_name, student.class?.name, student.grade?.name, student.nis])).toEqual([
      ["Student ana", "Class a", "Grade 1", "2400001"],
      ["Student budi", "Class b", "Grade 1", null],
    ]);
  });

  it("keeps a lowercase email and the gender, but not the NISN", async () => {
    await syncWith([centralStudent("contact", { email: "Contact.Me@Millennia21.id", gender: "MALE" })]);

    const [student] = await findTestStudents();
    expect(student).toMatchObject({ email: "contact.me@millennia21.id", gender: "MALE" });
    expect(student).not.toHaveProperty("nisn");
    expect(JSON.stringify(student)).not.toContain("0012345678");
  });

  it("counts a changed email or gender as an update", async () => {
    await syncWith([centralStudent("mail"), centralStudent("sex")]);

    const result = await syncWith([centralStudent("mail", { email: "new@millennia21.id" }), centralStudent("sex", { gender: "MALE" })]);

    expect(result).toMatchObject({ summary: { students_updated: 2 } });
  });

  it("reads every page of a long list", async () => {
    const students = Array.from({ length: 120 }, (_, index) => centralStudent(`p${index}`));

    expect(await syncWith(students)).toMatchObject({ summary: { students_created: 120 } });
    expect(await findTestStudents()).toHaveLength(120);
  });

  it("reports nothing when Central has not changed", async () => {
    await syncWith([centralStudent("same")]);

    expect(await syncWith([centralStudent("same")])).toMatchObject({
      summary: { students_created: 0, students_updated: 0, students_deactivated: 0 },
    });
  });

  it("updates names, NIS and class", async () => {
    await syncWith([centralStudent("move")]);

    const result = await syncWith([
      centralStudent("move", { full_name: "Renamed", nick_name: "Ren", nis: "2400999", current_class_id: centralId("b") }),
    ]);

    expect(result).toMatchObject({ summary: { students_updated: 1 } });
    expect((await findTestStudents())[0]).toMatchObject({ full_name: "Renamed", nick_name: "Ren", nis: "2400999", class: { name: "Class b" } });
  });

  it("deactivates students who left and reactivates them when they return", async () => {
    await syncWith([centralStudent("stay"), centralStudent("left")]);

    expect(await syncWith([centralStudent("stay")])).toMatchObject({ summary: { students_deactivated: 1 } });
    expect((await findTestStudents()).map((student) => [student.nick_name, student.is_active])).toEqual([
      ["left", false],
      ["stay", true],
    ]);

    expect(await syncWith([centralStudent("stay"), centralStudent("left")])).toMatchObject({ summary: { students_updated: 1 } });
    expect((await findTestStudents()).every((student) => student.is_active)).toBe(true);
  });

  it("keeps a student without a class when the class is not synced, and links it later", async () => {
    const student = centralStudent("new-class", { current_class_id: centralId("c"), current_grade_id: centralId("grade-9") });

    expect(await syncWith([student])).toMatchObject({ status: SyncStatus.COMPLETED, summary: { students_created: 1, students_without_class: 1 } });
    expect((await findTestStudents())[0]).toMatchObject({ class_id: null, grade_id: null });

    FakeCentral.classes([centralClass("a"), centralClass("b"), centralClass("c", { grade_id: centralId("grade-9"), grade_name: "Grade 9" })]);
    await ClassSyncService.syncClasses();

    expect(await syncWith([student])).toMatchObject({ summary: { students_updated: 1, students_without_class: 0 } });
    expect((await findTestStudents())[0]).toMatchObject({ class: { name: "Class c" }, grade: { name: "Grade 9" } });
  });

  it("keeps a student without a class when Central has none", async () => {
    expect(await syncWith([centralStudent("unplaced", { current_class_id: null })])).toMatchObject({
      summary: { students_without_class: 1 },
    });
  });

  it("rejects a repeated student and changes nothing", async () => {
    FakeCentral.students([centralStudent("dup"), centralStudent("dup")]);

    await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await findTestStudents()).toEqual([]);
  });

  describe("invalid Central data", () => {
    it.each([
      ["a status other than ACTIVE", { status: "GRADUATED" }],
      ["an empty full name", { full_name: " " }],
      ["a full name over 150 chars", { full_name: "N".repeat(151) }],
      ["a nick name over 50 chars", { nick_name: "N".repeat(51) }],
      ["a NIS over 30 chars", { nis: "1".repeat(31) }],
      ["a missing person id", { person_id: undefined }],
      ["a central id over 64 chars", { id: "x".repeat(65) }],
      ["a missing grade id", { current_grade_id: undefined }],
      ["an invalid email", { email: "not-an-email" }],
      ["an email over 100 chars", { email: `${"a".repeat(90)}@millennia21.id` }],
      ["an unknown gender", { gender: "OTHER" }],
    ])("rejects %s and changes nothing", async (_, overrides) => {
      FakeCentral.students([centralStudent("bad", overrides)]);

      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
      expect(await findTestStudents()).toEqual([]);
    });

    it("rejects a list that changed between pages", async () => {
      FakeCentral.students([centralStudent("moved")], { totalItem: 2 });
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    });
  });

  it.each([500, 401, 403])("fails on %d and changes nothing", async (status) => {
    FakeCentral.studentsRaw({ status, body: { errors: "x" } });

    await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
    expect(await findTestStudents()).toEqual([]);
  });

  it("skips a second run while the first holds the lock", async () => {
    FakeCentral.students([centralStudent("lock")], { delayMs: 200 });

    const [first, second] = await Promise.all([sync(), sync()]);

    expect([first.status, second.status].sort()).toEqual([SyncStatus.COMPLETED, SyncStatus.SKIPPED]);
    expect(await redis.exists(cacheKey(CacheKey.SYNC_LOCK, SyncJob.STUDENTS))).toBe(0);
  });

  it("counts changes without writing on a dry run", async () => {
    FakeCentral.students([centralStudent("dry")]);

    expect(await sync(true)).toMatchObject({ dry_run: true, summary: { students_created: 1 } });
    expect(await findTestStudents()).toEqual([]);
  });

  it("clears every cached class roster after a change", async () => {
    await Cache.set(rosterKey("one"), [], 60);
    await Cache.set(rosterKey("two"), [], 60);

    await syncWith([centralStudent("cache")]);

    expect(await Cache.get(rosterKey("one"))).toBeNull();
    expect(await Cache.get(rosterKey("two"))).toBeNull();
  });
});

describe("StudentSyncService special needs", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
  });

  afterEach(() => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  const flags = async () => (await findTestStudents()).map((student) => [
    student.full_name,
    student.special_needs,
    student.special_need_types,
    student.learning_support_summary,
    student.classroom_accommodations,
  ]);

  it("marks the students on Central's Special Education roster, with their summary", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["LEARNING", "SENSORY"], learning_support_summary: " Needs visual cues ", accommodations: " Quiet seat " })]);
    await syncWith([centralStudent("ana"), centralStudent("budi")]);

    expect(await flags()).toEqual([
      ["Student ana", true, ["LEARNING", "SENSORY"], "Needs visual cues", "Quiet seat"],
      ["Student budi", false, [], null, null],
    ]);
  });

  it("keeps the birth date, address, phone and the principal and SE coordinator that Central sends for the IEP, and leaves them when Central does not send them", async () => {
    const profile = { birth_date: "2012-03-14T00:00:00.000Z", address: " Jl. Merpati No. 12 ", phone: "0811111", team: { principal: { person_id: centralId("principal"), full_name: "Mahrukh Bashir" }, se_head: null } };
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["OTHER"], ...profile })]);
    await syncWith([centralStudent("ana")]);

    const stored = async () => {
      const student = (await findTestStudents())[0]!;
      return [student.birth_date?.toISOString().slice(0, 10), student.address, student.phone, student.iep_principal_name, student.iep_se_head_name];
    };
    expect(await stored()).toEqual(["2012-03-14", "Jl. Merpati No. 12", "0811111", "Mahrukh Bashir", null]);

    // An older Central sends none of them: what was stored stays.
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["OTHER"] })]);
    await syncWith([centralStudent("ana")]);
    expect(await stored()).toEqual(["2012-03-14", "Jl. Merpati No. 12", "0811111", "Mahrukh Bashir", null]);

    // A Central that sends them empty clears them.
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["OTHER"], birth_date: "2012-03-14T00:00:00.000Z", address: null, phone: null, team: { principal: null, se_head: null } })]);
    await syncWith([centralStudent("ana")]);
    expect(await stored()).toEqual(["2012-03-14", null, null, null, null]);
  });

  it("clears the flag when Central drops the student from the roster, and counts it as an update", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["OTHER"] })]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.specialEducation([]);
    const result = await syncWith([centralStudent("ana")]);

    expect(result).toMatchObject({ summary: { students_updated: 1 } });
    expect(await flags()).toEqual([["Student ana", false, [], null, null]]);
  });

  it("keeps the stored flags when the roster cannot be read", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["COMMUNICATION"], learning_support_summary: "Cues", accommodations: "Extra response time" })]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.specialEducationRaw({ status: 404, body: { errors: "Not found" } });
    const result = await syncWith([centralStudent("ana")]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { students_updated: 0 } });
    expect(await flags()).toEqual([["Student ana", true, ["COMMUNICATION"], "Cues", "Extra response time"]]);
  });

  it("keeps stored context when Central sends text over the contract limits", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana", { learning_support_summary: "Cues", accommodations: "Quiet seat" })]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.specialEducation([centralSpecialEducation("ana", { learning_support_summary: "x".repeat(501), accommodations: "y".repeat(1001) })]);
    await syncWith([centralStudent("ana")]);

    expect((await flags())[0]).toEqual(["Student ana", true, ["LEARNING"], "Cues", "Quiet seat"]);
  });

  it("keeps stored context when Central repeats a Need Type", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["SENSORY"], learning_support_summary: "Cues" })]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["SENSORY", "SENSORY"] })]);
    await syncWith([centralStudent("ana")]);

    expect((await flags())[0]).toEqual(["Student ana", true, ["SENSORY"], "Cues", null]);
  });
});

describe("StudentSyncService religion", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
  });

  afterEach(() => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  const religions = async () => (await findTestStudents()).map((student) => [student.full_name, student.religion, student.religion_other]);
  const religion = (key: string, value: string, other: string | null = null) => ({ student_id: centralId(key), religion: value, religion_other: other });

  it("keeps the religion Central lists from its own list, the name of an Other one, and none for a student it leaves out", async () => {
    FakeCentral.religions([religion("ana", "ISLAM"), religion("budi", "OTHER", `  ${"K".repeat(60)} `), religion("cici", "CATHOLICISM", "left over")]);
    await syncWith([centralStudent("ana"), centralStudent("budi"), centralStudent("cici"), centralStudent("dedi")]);

    expect(await religions()).toEqual([
      ["Student ana", "ISLAM", null],
      ["Student budi", "OTHER", "K".repeat(50)],
      ["Student cici", "CATHOLICISM", null],
      ["Student dedi", null, null],
    ]);
  });

  it("counts a changed religion as an update", async () => {
    FakeCentral.religions([religion("ana", "ISLAM")]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.religions([religion("ana", "PROTESTANTISM")]);

    expect(await syncWith([centralStudent("ana")])).toMatchObject({ summary: { students_updated: 1 } });
    expect(await religions()).toEqual([["Student ana", "PROTESTANTISM", null]]);
  });

  it("keeps the stored religion when Central refuses the list, as without the scope", async () => {
    FakeCentral.religions([religion("ana", "HINDUISM")]);
    await syncWith([centralStudent("ana")]);
    FakeCentral.religionsRaw({ status: 403, body: { errors: "Missing scope: students:religion:read" } });

    expect(await syncWith([centralStudent("ana")])).toMatchObject({ status: SyncStatus.COMPLETED, summary: { students_updated: 0 } });
    expect(await religions()).toEqual([["Student ana", "HINDUISM", null]]);
  });
});
