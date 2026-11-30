import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SyncStatus } from "../constants/sync";
import { redis } from "../lib/redis";
import { CentralUnavailableError } from "../lib/central-http";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralGuardian, centralStudent } from "./student-fixtures";
import { prismaClient } from "../lib/prisma";
import { TEST_RUN_ID } from "./test-utils";

const sync = (dryRun = false) => GuardianSyncService.syncGuardians({ dryRun });
const syncWith = (guardians: unknown[]) => {
  FakeCentral.guardians(guardians);
  return sync();
};
const found = () =>
  prismaClient.guardian.findMany({ where: { central_id: { startsWith: TEST_RUN_ID } }, include: { student: true }, orderBy: { central_id: "asc" } });

describe("GuardianSyncService.syncGuardians", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi")]);
    await StudentSyncService.syncStudents();
  });

  afterEach(async () => {
    FakeCentral.resetGuardians();
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await redis.del(cacheKey(CacheKey.SYNC_LOCK, SyncJob.GUARDIANS));
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  it("copies each guardian of a student Learnspace holds, with the student they belong to", async () => {
    const result = await syncWith([
      centralGuardian("ana", "mother", { full_name: "Siti Ibu", type: "MOTHER", is_primary: true }),
      centralGuardian("ana", "uncle", { full_name: "Budi Wali", type: "GUARDIAN" }),
    ]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { guardians_created: 2, guardians_updated: 0, guardians_deactivated: 0 } });
    expect((await found()).map((row) => [row.full_name, row.relationship, row.is_primary, row.is_active, row.student.nick_name])).toEqual([
      ["Siti Ibu", "MOTHER", true, true, "ana"],
      ["Budi Wali", "GUARDIAN", false, true, "ana"],
    ]);
  });

  it("keeps the email in lowercase, and gives a parent of two children one row for each", async () => {
    await syncWith([centralGuardian("ana", "shared", { email: "Shared@Parents.Example.com" }), centralGuardian("budi", "shared", { email: "Shared@Parents.Example.com" })]);

    const rows = await found();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.email)).toEqual(["shared@parents.example.com", "shared@parents.example.com"]);
    expect(new Set(rows.map((row) => row.student_id)).size).toBe(2);
  });

  it("keeps the phone of a parent, cuts it to what is kept, counts a change of it, and leaves it empty when Central gives none", async () => {
    await syncWith([centralGuardian("ana", "mother", { phone: " 0812-111 " }), centralGuardian("ana", "father", { type: "FATHER" }), centralGuardian("ana", "long", { phone: "9".repeat(80), type: "GUARDIAN" })]);

    expect(Object.fromEntries((await found()).map((row) => [row.full_name, row.phone]))).toEqual({ "Guardian mother": "0812-111", "Guardian father": null, "Guardian long": "9".repeat(50) });

    const result = await syncWith([centralGuardian("ana", "mother", { phone: "0812-222" }), centralGuardian("ana", "father", { type: "FATHER" }), centralGuardian("ana", "long", { phone: "9".repeat(80), type: "GUARDIAN" })]);

    expect(result).toMatchObject({ summary: { guardians_created: 0, guardians_updated: 1 } });
    expect((await found()).find((row) => row.full_name === "Guardian mother")).toMatchObject({ phone: "0812-222" });
  });

  it("updates a guardian whose details changed, and counts it", async () => {
    await syncWith([centralGuardian("ana", "mother")]);

    const result = await syncWith([centralGuardian("ana", "mother", { full_name: "Siti Ibu Baru", is_primary: true })]);

    expect(result).toMatchObject({ summary: { guardians_created: 0, guardians_updated: 1 } });
    expect((await found())[0]).toMatchObject({ full_name: "Siti Ibu Baru", is_primary: true });
  });

  it("changes nothing when nothing changed", async () => {
    await syncWith([centralGuardian("ana", "mother")]);
    const before = (await found())[0]!.updated_at;

    const result = await syncWith([centralGuardian("ana", "mother")]);

    expect(result).toMatchObject({ summary: { guardians_created: 0, guardians_updated: 0, guardians_deactivated: 0 } });
    expect((await found())[0]!.updated_at).toEqual(before);
  });

  it("deactivates a guardian that left Central, keeps the row, and reactivates it when it comes back", async () => {
    await syncWith([centralGuardian("ana", "mother"), centralGuardian("ana", "father", { type: "FATHER" })]);

    const gone = await syncWith([centralGuardian("ana", "mother")]);
    expect(gone).toMatchObject({ summary: { guardians_deactivated: 1 } });
    expect((await found()).map((row) => [row.full_name, row.is_active])).toEqual([["Guardian father", false], ["Guardian mother", true]]);

    const back = await syncWith([centralGuardian("ana", "mother"), centralGuardian("ana", "father", { type: "FATHER" })]);
    expect(back).toMatchObject({ summary: { guardians_created: 0, guardians_updated: 1, guardians_deactivated: 0 } });
    expect((await found()).every((row) => row.is_active)).toBe(true);
  });

  it("skips a guardian of a student Learnspace does not hold, and says how many", async () => {
    const result = await syncWith([centralGuardian("ana", "mother"), centralGuardian("ghost", "mother")]);

    expect(result).toMatchObject({ summary: { guardians_created: 1, guardians_without_student: 1 } });
    expect(await found()).toHaveLength(1);
  });

  it("skips an email nobody can sign in with instead of failing the sync, and says how many", async () => {
    const result = await syncWith([
      centralGuardian("ana", "mother"),
      centralGuardian("ana", "bad", { email: "not an email" }),
      centralGuardian("ana", "long", { email: `${"x".repeat(100)}@parents.example.com` }),
    ]);

    expect(result).toMatchObject({ summary: { guardians_created: 1, guardians_invalid_email: 2 } });
    expect((await found()).map((row) => row.full_name)).toEqual(["Guardian mother"]);
  });

  it("cuts a name longer than Learnspace keeps", async () => {
    await syncWith([centralGuardian("ana", "mother", { full_name: "N".repeat(400) })]);
    expect((await found())[0]!.full_name).toHaveLength(150);
  });

  it("refuses a list that repeats a guardian, and writes nothing", async () => {
    const one = centralGuardian("ana", "mother");
    await expect(syncWith([one, one])).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await found()).toEqual([]);
  });

  it("refuses an item that is not a guardian, such as a relationship Central does not have", async () => {
    await expect(syncWith([centralGuardian("ana", "mother", { type: "UNCLE" })])).rejects.toBeInstanceOf(AcademicSyncValidationError);
    await expect(syncWith([centralGuardian("ana", "mother", { full_name: "  " })])).rejects.toBeInstanceOf(AcademicSyncValidationError);
  });

  it("counts a dry run without writing", async () => {
    FakeCentral.guardians([centralGuardian("ana", "mother")]);

    const result = await sync(true);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, dry_run: true, summary: { guardians_created: 1 } });
    expect(await found()).toEqual([]);
  });

  it("skips the run while another holds the lock", async () => {
    await redis.set(cacheKey(CacheKey.SYNC_LOCK, SyncJob.GUARDIANS), "other", "EX", 60);
    FakeCentral.guardians([centralGuardian("ana", "mother")]);

    expect(await sync()).toEqual({ status: SyncStatus.SKIPPED });
    expect(await found()).toEqual([]);
  });

  it("fails and writes nothing when Central cannot be reached or answers badly", async () => {
    await syncWith([centralGuardian("ana", "mother")]);
    FakeCentral.guardiansRaw({ status: 503, body: { errors: "down" } });

    await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
    expect(await found()).toHaveLength(1);
  });

  it("refuses a list that changed while it was read", async () => {
    FakeCentral.guardians([centralGuardian("ana", "mother")], { totalItem: 5 });
    await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
  });

  it("reads more than fifty pages of guardians", async () => {
    const students = [centralStudent("ana")];
    FakeCentral.students(students);
    const many = Array.from({ length: 5100 }, (_, index) => centralGuardian("ana", `p${index}`));

    const result = await syncWith(many);

    expect(result).toMatchObject({ summary: { guardians_created: 5100 } });
  });
});

