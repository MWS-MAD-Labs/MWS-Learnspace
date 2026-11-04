import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, classAttendanceHistoryPath, classAttendancePath, classAttendanceRecapPath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validSemester } from "./academic-fixtures.ts";
import { ANA_ID, SCHOOL_DAY, WEEK_DAYS, attendanceRecap, recapStudent } from "./attendance-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { fetchAcademicYears } = await import("#lib/api/academic-api.ts");
const { fetchAttendanceHistory, fetchAttendanceRecap, saveAttendance } = await import("#lib/api/attendance-api.ts");

const HISTORY_PATH = classAttendanceHistoryPath(CLASS_ID, SCHOOL_DAY, ANA_ID);
const RECAP_PATH = classAttendanceRecapPath(CLASS_ID, WEEK_DAYS[0]!, WEEK_DAYS[4]!);
const values = (status: AttendanceStatus) => ({ status, minutes_late: null, notes: null });
const entry = { changed_at: "2026-10-30T01:00:00.000Z", changed_by: "teacher@millennia21.id", changed_by_name: null, previous: null, current: values(AttendanceStatus.PRESENT), reason: null };

describe("attendance paths", () => {
  it("put the query after the endpoint", () => {
    expect(classAttendancePath(CLASS_ID, SCHOOL_DAY)).toBe(`/api/classes/${CLASS_ID}/attendance?date=${SCHOOL_DAY}`);
    expect(HISTORY_PATH).toBe(`/api/classes/${CLASS_ID}/attendance/history?date=${SCHOOL_DAY}&student_id=${ANA_ID}`);
    expect(RECAP_PATH).toBe(`/api/classes/${CLASS_ID}/attendance/recap?from=2026-10-26&to=2026-10-30`);
  });
});

describe("attendance history, recap and academic years", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the history of a record", async () => {
    mockApi({ [HISTORY_PATH]: [ok([entry])] });
    expect(await fetchAttendanceHistory(CLASS_ID, SCHOOL_DAY, ANA_ID)).toEqual({ status: LoadStatus.OK, data: [entry] });
  });

  it.each([
    ["an unknown status", { ...entry, current: values("HOLIDAY" as AttendanceStatus) }],
    ["a reason over the limit", { ...entry, reason: "R".repeat(LIMITS.CORRECTION_REASON_MAX + 1) }],
    ["notes over the limit", { ...entry, current: { ...values(AttendanceStatus.SICK), notes: "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1) } }],
  ])("treats a history with %s as unavailable", async (_, bad) => {
    mockApi({ [HISTORY_PATH]: [ok([bad])] });
    expect(await fetchAttendanceHistory(CLASS_ID, SCHOOL_DAY, ANA_ID)).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [404, LoadStatus.NOT_FOUND],
    [503, LoadStatus.UNAVAILABLE],
  ])("maps a %d history to %s", async (status, expected) => {
    mockApi({ [HISTORY_PATH]: [{ status, body: { errors: "x" } }] });
    expect(await fetchAttendanceHistory(CLASS_ID, SCHOOL_DAY, ANA_ID)).toEqual({ status: expected });
  });

  it("loads a recap", async () => {
    mockApi({ [RECAP_PATH]: [ok(attendanceRecap())] });
    expect(await fetchAttendanceRecap(CLASS_ID, WEEK_DAYS[0]!, WEEK_DAYS[4]!)).toEqual({ status: LoadStatus.OK, data: attendanceRecap() });
  });

  it.each([
    ["a rate over 100", attendanceRecap([recapStudent({ attendance_rate: 101 })])],
    ["a negative total", attendanceRecap([recapStudent({ totals: { ...recapStudent().totals, LATE: -1 } })])],
    ["an unknown day status", { ...attendanceRecap(), students: [{ ...recapStudent(), days: ["HOLIDAY"] }] }],
    ["more school days than the response allows", attendanceRecap([], { school_days: Array.from({ length: LIMITS.RECAP_RESPONSE_DAYS_MAX + 1 }, () => "2026-10-26") })],
  ])("treats a recap with %s as unavailable", async (_, bad) => {
    mockApi({ [RECAP_PATH]: [ok(bad)] });
    expect(await fetchAttendanceRecap(CLASS_ID, WEEK_DAYS[0]!, WEEK_DAYS[4]!)).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  it("loads the academic years with their semesters and mid semester dates", async () => {
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear(), validAcademicYear({ is_active: false, semesters: [validSemester({ half_end_date: null })] })])] });

    const result = await fetchAcademicYears();

    expect(result).toMatchObject({ status: LoadStatus.OK, data: [{ semesters: [{ half_end_date: "2026-09-30" }, {}] }, { semesters: [{ half_end_date: null }] }] });
  });

  it.each([
    ["a semester name over the limit", validAcademicYear({ semesters: [validSemester({ name: "S".repeat(LIMITS.SEMESTER_NAME_MAX + 1) })] })],
    ["a year name over the limit", validAcademicYear({ name: "Y".repeat(LIMITS.ACADEMIC_YEAR_NAME_MAX + 1) })],
  ])("treats academic years with %s as unavailable", async (_, bad) => {
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([bad])] });
    expect(await fetchAcademicYears()).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  it("sends the reason of a correction with the save", async () => {
    const fetch = mockApi({ [classAttendancePath(CLASS_ID)]: [ok({ date: SCHOOL_DAY, version: "1-2", saved_count: 1 })] });
    const body = { date: SCHOOL_DAY, expected_version: "1-1", reason: "Parent called", records: [{ student_id: ANA_ID, status: AttendanceStatus.SICK, notes: "Flu" }] };

    await saveAttendance(CLASS_ID, body);

    const [, init] = fetch.mock.calls[0]! as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual(body);
  });
});
