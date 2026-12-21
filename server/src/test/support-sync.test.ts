import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SyncStatus } from "../constants/sync";
import { Cache } from "../lib/cache";
import { CentralUnavailableError } from "../lib/central-http";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport, findTestSupports } from "./student-fixtures";

const sync = (dryRun = false) => SupportSyncService.syncSupports({ dryRun });

async function syncWith(supports: unknown[]) {
  FakeCentral.supports(supports);
  return sync();
}

describe("SupportSyncService.syncSupports", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi")]);
    FakeCentral.specialEducation([centralSpecialEducation("ana"), centralSpecialEducation("budi")]);
    await StudentSyncService.syncStudents();
  });

  afterEach(async () => {
    FakeCentral.resetSupports();
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetClasses();
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  it("creates support rows linked to the student", async () => {
    const result = await syncWith([centralSupport("ana"), centralSupport("budi")]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { supports_created: 2, supports_without_student: 0 } });
    const supports = await findTestSupports();
    expect(supports.map((support) => [support.student.nick_name, support.member_name, support.member_person_id])).toEqual([
      ["ana", "Teacher se-teacher", centralId("se-teacher-person")],
      ["budi", "Teacher se-teacher", centralId("se-teacher-person")],
    ]);
  });

  it("reports nothing when Central has not changed", async () => {
    await syncWith([centralSupport("ana")]);

    expect(await syncWith([centralSupport("ana")])).toMatchObject({
      summary: { supports_created: 0, supports_updated: 0, supports_deleted: 0 },
    });
  });

  it("updates the teacher's name, email and person without recreating the row", async () => {
    await syncWith([centralSupport("ana")]);
    const [before] = await findTestSupports();
    const changed = centralSupport("ana", "se-teacher", {
      workforce_member: { ...centralSupport("ana").workforce_member, full_name: "Renamed", email: "New@Millennia21.id", person_id: centralId("new-person") },
    });

    expect(await syncWith([changed])).toMatchObject({ summary: { supports_updated: 1, supports_created: 0 } });
    expect((await findTestSupports())[0]).toMatchObject({
      id: before!.id,
      member_name: "Renamed",
      member_email: "new@millennia21.id",
      member_person_id: centralId("new-person"),
    });
  });

  it("deletes support Central no longer has", async () => {
    await syncWith([centralSupport("ana"), centralSupport("budi")]);

    expect(await syncWith([centralSupport("ana")])).toMatchObject({ summary: { supports_deleted: 1 } });
    expect(await findTestSupports()).toHaveLength(1);
  });

  it("skips support for a student Learnspace does not hold", async () => {
    const result = await syncWith([centralSupport("ana"), centralSupport("registered-only")]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { supports_created: 1, supports_without_student: 1 } });
  });

  it("rejects a repeated assignment and changes nothing", async () => {
    FakeCentral.supports([centralSupport("ana"), centralSupport("ana")]);

    await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await findTestSupports()).toEqual([]);
  });

  it("rejects two active SE Teachers for one student and keeps existing data", async () => {
    await syncWith([centralSupport("ana")]);
    const before = await findTestSupports();
    FakeCentral.supports([centralSupport("ana", "teacher-one"), centralSupport("ana", "teacher-two")]);

    await expect(sync()).rejects.toThrow("more than one active SE Teacher");
    expect(await findTestSupports()).toEqual(before);
  });

  it("rejects an assignment for a student outside the Special Education roster", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana")]);
    await StudentSyncService.syncStudents();

    await expect(syncWith([centralSupport("budi")])).rejects.toThrow("without Special Needs eligibility");
    expect(await findTestSupports()).toEqual([]);
  });

  it("skips an assignment Central still lists for a student who is no longer active, and syncs the rest", async () => {
    FakeCentral.specialEducation([centralSpecialEducation("ana")]);
    await StudentSyncService.syncStudents();
    await prismaClient.student.updateMany({ where: { central_id: centralSupport("budi").student_id }, data: { is_active: false } });

    await syncWith([centralSupport("ana"), centralSupport("budi")]);
    expect(await findTestSupports()).toHaveLength(1);
  });

  describe("invalid Central data", () => {
    const member = centralSupport("ana").workforce_member;
    it.each([
      ["an unknown role", { role: "COUNSELOR" }],
      ["an unknown member type", { workforce_member: { ...member, type: "GUEST" } }],
      ["a missing person id", { workforce_member: { ...member, person_id: undefined } }],
      ["an invalid email", { workforce_member: { ...member, email: "nope" } }],
      ["a name over 150 chars", { workforce_member: { ...member, full_name: "N".repeat(151) } }],
      ["a student id over 64 chars", { student_id: "x".repeat(65) }],
    ])("rejects %s and changes nothing", async (_, overrides) => {
      FakeCentral.supports([centralSupport("ana", "se-teacher", overrides)]);

      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
      expect(await findTestSupports()).toEqual([]);
    });
  });

  it("names the endpoint, the field and how many items are affected", async () => {
    const withoutPerson = (label: string) => {
      const support = centralSupport(label);
      return { ...support, workforce_member: { ...support.workforce_member, person_id: undefined } };
    };
    FakeCentral.supports([withoutPerson("ana"), withoutPerson("budi"), withoutPerson("cici")]);

    const error = await sync().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AcademicSyncValidationError);
    expect((error as Error).message).toBe(
      "Central /student-support-assignments page 1: data.*.workforce_member.person_id: Invalid input: expected string, received undefined (3 items)",
    );
  });

  it.each([500, 401, 403])("fails on %d and changes nothing", async (status) => {
    FakeCentral.supportsRaw({ status, body: { errors: "x" } });

    await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
    expect(await findTestSupports()).toEqual([]);
  });

  it("skips a second run while the first holds the lock", async () => {
    FakeCentral.supports([centralSupport("ana")], { delayMs: 200 });

    const [first, second] = await Promise.all([sync(), sync()]);

    expect([first.status, second.status].sort()).toEqual([SyncStatus.COMPLETED, SyncStatus.SKIPPED]);
    expect(await redis.exists(cacheKey(CacheKey.SYNC_LOCK, SyncJob.SUPPORTS))).toBe(0);
  });

  it("counts changes without writing on a dry run", async () => {
    FakeCentral.supports([centralSupport("ana")]);

    expect(await sync(true)).toMatchObject({ dry_run: true, summary: { supports_created: 1 } });
    expect(await findTestSupports()).toEqual([]);
  });

  it("clears cached class rosters after a change", async () => {
    const key = cacheKey(CacheKey.ACADEMIC_STUDENTS, "any-class");
    await Cache.set(key, [], 60);

    await syncWith([centralSupport("ana")]);

    expect(await Cache.get(key)).toBeNull();
  });
});
