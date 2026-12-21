import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { redis } from "../lib/redis";
import type { AcademicYearResponse } from "../model/academic-year-model";
import { AcademicSyncService } from "../service/academic-sync-service";
import { ACADEMIC_YEARS_LIST_KEY } from "../service/academic-year-service";
import { centralId, centralYear, deleteTestYears, findTestYears } from "./academic-fixtures";
import { CentralAcademicYearStatus } from "../validation/central-academic-validation";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker } from "./test-utils";

const people = createPersonTracker();

async function getYears(cookie?: string) {
  const res = await web.request("/api/academic-years", { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: AcademicYearResponse[]; errors?: string } };
}

async function signedInCookie() {
  const person = people.create("academic-reader");
  FakeCentral.grant(person.sub);
  return hubCookie(person);
}

// Other rows in the database are ignored; only this run's years are checked.
async function ownYears(years: AcademicYearResponse[] = []) {
  const ownIds = new Set((await findTestYears()).map((year) => year.id));
  return years.filter((year) => ownIds.has(year.id));
}

describe("GET /api/academic-years", () => {
  beforeAll(async () => {
    await deleteTestYears();
    FakeCentral.academicYears([centralYear("old")]);
    await AcademicSyncService.syncAcademicYears();
    FakeCentral.academicYears([centralYear("current", { academic_year: "2027/2028", start_date: "2027-07-12", end_date: null, status: CentralAcademicYearStatus.ACTIVE })]);
    await AcademicSyncService.syncAcademicYears();
  });

  afterEach(async () => {
    await redis.del(ACADEMIC_YEARS_LIST_KEY);
  });

  afterAll(async () => {
    FakeCentral.resetAcademicYears();
    await deleteTestYears();
    await people.cleanup();
  });

  it("returns 401 without a Hub cookie", async () => {
    expect(await getYears()).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
  });

  it("returns 403 without learnspace access", async () => {
    const person = people.create("academic-denied");
    FakeCentral.grant(person.sub, { permissions: [] });

    expect((await getYears(await hubCookie(person))).status).toBe(403);
  });

  it("lists the active year first with semesters in order", async () => {
    const res = await getYears(await signedInCookie());
    const years = await ownYears(res.body.data);

    expect(res.status).toBe(200);
    expect(years.map((year) => [year.name, year.is_active])).toEqual([
      ["2027/2028", true],
      ["2026/2027", false],
    ]);
    expect(years[0]).toMatchObject({ start_date: "2027-07-12", end_date: null });
    expect(years[0]!.semesters.map((semester) => semester.position)).toEqual([1, 2]);
    expect(years[0]!.semesters[0]).toMatchObject({ start_date: "2026-07-13", end_date: "2026-12-18", half_end_date: "2026-09-30" });
  });

  it("serves the cached list until a sync changes it", async () => {
    const cookie = await signedInCookie();
    await getYears(cookie);
    expect(await redis.exists(ACADEMIC_YEARS_LIST_KEY)).toBe(1);

    FakeCentral.academicYears([
      centralYear("current", { academic_year: "2027/2028", start_date: "2027-07-12", end_date: "2028-06-30", status: CentralAcademicYearStatus.ACTIVE }),
    ]);
    await AcademicSyncService.syncAcademicYears();

    const years = await ownYears((await getYears(cookie)).body.data);
    expect(years.find((year) => year.name === "2027/2028")?.end_date).toBe("2028-06-30");
  });

  it("does not expose Central ids", async () => {
    const res = await getYears(await signedInCookie());
    expect(JSON.stringify(res.body)).not.toContain(centralId("current"));
  });
});
