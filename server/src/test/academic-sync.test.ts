import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SyncStatus } from "../constants/sync";
import { Cache } from "../lib/cache";
import { redis } from "../lib/redis";
import { AcademicSyncService, AcademicSyncValidationError } from "../service/academic-sync-service";
import { ACADEMIC_YEARS_LIST_KEY } from "../service/academic-year-service";
import { CentralUnavailableError } from "../lib/central-http";
import { centralSemester, centralYear, deleteTestYears, findTestYears } from "./academic-fixtures";
import { FakeCentral } from "./fake-hub";
import { CentralAcademicYearStatus } from "../validation/central-academic-validation";

const sync = (dryRun = false) => AcademicSyncService.syncAcademicYears({ dryRun });

describe("AcademicSyncService.syncAcademicYears", () => {
  beforeEach(async () => {
    await deleteTestYears();
  });

  afterEach(async () => {
    FakeCentral.resetAcademicYears();
    await redis.del(ACADEMIC_YEARS_LIST_KEY);
  });

  afterAll(async () => {
    await deleteTestYears();
  });

  it("creates the active year with its semesters", async () => {
    FakeCentral.academicYears([centralYear("create")]);

    const result = await sync();

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { years_created: 1, semesters_created: 2 } });
    const [year] = await findTestYears();
    expect(year).toMatchObject({ name: "2026/2027", is_active: true });
    expect(year!.semesters.map((semester) => semester.position)).toEqual([1, 2]);
  });

  it("accepts Central's academic history beyond five years", async () => {
    const years = Array.from({ length: 6 }, (_, index) => {
      const start = 2021 + index;
      return centralYear(`history-${index}`, { academic_year: `${start}/${start + 1}` });
    });
    FakeCentral.academicYears(years);

    const result = await sync(true);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, dry_run: true, summary: { years_created: 6 } });
    expect(await findTestYears()).toEqual([]);
  });

  it("updates changed names and dates", async () => {
    FakeCentral.academicYears([centralYear("update")]);
    await sync();
    FakeCentral.academicYears([
      centralYear("update", {
        end_date: "2027-06-30",
        semesters: [centralSemester("update-s1", 1, { name: "Term 1" }), centralSemester("update-s2", 2)],
      }),
    ]);

    const result = await sync();

    expect(result).toMatchObject({ summary: { years_updated: 1, semesters_updated: 1, semesters_created: 0 } });
    const [year] = await findTestYears();
    expect(year!.end_date?.toISOString().slice(0, 10)).toBe("2027-06-30");
    expect(year!.semesters[0]!.name).toBe("Term 1");
  });

  it("reports nothing when Central has not changed", async () => {
    FakeCentral.academicYears([centralYear("same")]);
    await sync();

    const result = await sync();

    expect(result).toMatchObject({ summary: { years_created: 0, years_updated: 0, semesters_updated: 0 } });
  });

  it("keeps the old year inactive when the active year changes", async () => {
    FakeCentral.academicYears([centralYear("old")]);
    await sync();
    FakeCentral.academicYears([centralYear("new", { academic_year: "2027/2028", start_date: "2027-07-12", end_date: null, status: CentralAcademicYearStatus.ACTIVE, semesters: [] })]);

    const result = await sync();

    expect(result).toMatchObject({ summary: { years_created: 1 } });
    const years = await findTestYears();
    expect(years.map((year) => [year.name, year.is_active])).toEqual([
      ["2027/2028", true],
      ["2026/2027", false],
    ]);
  });

  it("keeps the mid semester end date and updates it", async () => {
    FakeCentral.academicYears([centralYear("half")]);
    await sync();
    expect((await findTestYears())[0]!.semesters.map((semester) => semester.half_end_date?.toISOString().slice(0, 10))).toEqual([
      "2026-09-30",
      "2027-03-31",
    ]);

    FakeCentral.academicYears([
      centralYear("half", { semesters: [centralSemester("half-s1", 1, { half_end_date: "2026-10-02" }), centralSemester("half-s2", 2)] }),
    ]);

    expect(await sync()).toMatchObject({ summary: { semesters_updated: 1 } });
  });

  it("stores no mid semester end when Central does not send one", async () => {
    FakeCentral.academicYears([centralYear("no-half", { semesters: [centralSemester("no-half-s1", 1, { half_end_date: undefined })] })]);

    expect((await sync()).status).toBe(SyncStatus.COMPLETED);
    expect((await findTestYears())[0]!.semesters[0]!.half_end_date).toBeNull();
  });

  it("deletes semesters Central no longer has", async () => {
    FakeCentral.academicYears([centralYear("drop")]);
    await sync();
    FakeCentral.academicYears([centralYear("drop", { semesters: [centralSemester("drop-s1", 1)] })]);

    const result = await sync();

    expect(result).toMatchObject({ summary: { semesters_deleted: 1 } });
    expect((await findTestYears())[0]!.semesters).toHaveLength(1);
  });

  it("swaps semester positions without a conflict", async () => {
    FakeCentral.academicYears([centralYear("swap")]);
    await sync();
    FakeCentral.academicYears([
      centralYear("swap", {
        semesters: [
          centralSemester("swap-s1", 2, { start_date: "2027-01-04", end_date: "2027-06-25" }),
          centralSemester("swap-s2", 1, { start_date: "2026-07-13", end_date: "2026-12-18" }),
        ],
      }),
    ]);

    expect(await sync()).toMatchObject({ summary: { semesters_updated: 2 } });
    const semesters = (await findTestYears())[0]!.semesters;
    expect(semesters.map((semester) => semester.central_id.endsWith("swap-s2"))).toEqual([true, false]);
  });

  describe("invalid Central data", () => {
    it.each([
      ["a badly formed name", { academic_year: "2026-2027" }],
      ["years that are not consecutive", { academic_year: "2026/2028" }],
      ["a name over 20 chars", { academic_year: `${"2026/2027".padEnd(21, "x")}` }],
      ["an end before the start", { end_date: "2026-01-01" }],
      ["an impossible date", { start_date: "2026-02-30" }],
      ["a missing start date", { start_date: undefined }],
      ["a semester position over 10", { semesters: [centralSemester("bad-pos", 11)] }],
      ["a semester position of 0", { semesters: [centralSemester("bad-zero", 0)] }],
      ["an empty semester name", { semesters: [centralSemester("bad-name", 1, { name: " " })] }],
      ["a semester name over 50 chars", { semesters: [centralSemester("bad-long", 1, { name: "S".repeat(51) })] }],
      ["a semester ending before it starts", { semesters: [centralSemester("bad-end", 1, { end_date: "2026-01-01" })] }],
      ["two semesters in one position", { semesters: [centralSemester("dup-a", 1), centralSemester("dup-b", 1)] }],
      ["a mid semester end before the semester", { semesters: [centralSemester("half-early", 1, { half_end_date: "2026-01-01" })] }],
      ["a mid semester end on the last day", { semesters: [centralSemester("half-last", 1, { half_end_date: "2026-12-18" })] }],
      ["a badly formed mid semester end", { semesters: [centralSemester("half-bad", 1, { half_end_date: "30-09-2026" })] }],
      ["a central id over 64 chars", { academic_year_id: "x".repeat(65) }],
    ])("rejects %s and changes nothing", async (_, overrides) => {
      FakeCentral.academicYears([centralYear("invalid", overrides)]);

      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
      expect(await findTestYears()).toEqual([]);
    });

    it("rejects a duplicate semester id across years", async () => {
      FakeCentral.academicYears([
        centralYear("dup-1", { semesters: [centralSemester("same-id", 1)] }),
        centralYear("dup-2", { semesters: [centralSemester("same-id", 1)] }),
      ]);
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    });

    it("names the endpoint and the field in the error", async () => {
      FakeCentral.academicYears([centralYear("named", { academic_year: "2026-2027" })]);

      await expect(sync()).rejects.toThrow(
        "Central /academic-years: data.*.academic_year: Academic year must be YYYY/YYYY with consecutive years",
      );
    });

    it("rejects a body without data", async () => {
      FakeCentral.academicYearsRaw({ status: 200, body: { success: true } });
      await expect(sync()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    });
  });

  describe("Central problems", () => {
    it.each([500, 401, 403])("fails on %d and changes nothing", async (status) => {
      FakeCentral.academicYearsRaw({ status, body: { errors: "x" } });

      await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
      expect(await findTestYears()).toEqual([]);
    });

    it("fails on a non-JSON answer", async () => {
      FakeCentral.academicYearsRaw({ status: 200, body: "<html>" });
      await expect(sync()).rejects.toBeInstanceOf(CentralUnavailableError);
    });
  });

  it("skips a second run while the first holds the lock", async () => {
    FakeCentral.academicYears([centralYear("lock")], 200);

    const [first, second] = await Promise.all([sync(), sync()]);

    expect([first.status, second.status].sort()).toEqual([SyncStatus.COMPLETED, SyncStatus.SKIPPED]);
    expect(await redis.exists(cacheKey(CacheKey.SYNC_LOCK, SyncJob.ACADEMIC_YEARS))).toBe(0);
  });

  it("releases the lock after a failure", async () => {
    FakeCentral.academicYearsRaw({ status: 500 });
    await expect(sync()).rejects.toThrow();

    FakeCentral.academicYears([centralYear("after-fail")]);
    expect((await sync()).status).toBe(SyncStatus.COMPLETED);
  });

  it("counts changes without writing on a dry run", async () => {
    FakeCentral.academicYears([centralYear("dry")]);

    const result = await sync(true);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, dry_run: true, summary: { years_created: 1, semesters_created: 2 } });
    expect(await findTestYears()).toEqual([]);
  });

  it("clears the cached list after a change", async () => {
    await Cache.set(ACADEMIC_YEARS_LIST_KEY, [], 60);
    FakeCentral.academicYears([centralYear("cache")]);

    await sync();

    expect(await Cache.get(ACADEMIC_YEARS_LIST_KEY)).toBeNull();
  });
});
