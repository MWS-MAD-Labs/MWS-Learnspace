import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { attendanceAuditPath, attendanceOverviewPath, classAttendancePath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { SCHOOL_DAY, WEEK_DAYS, attendanceAudit, attendanceDay, attendanceOverview, auditItem, overviewClass, record } from "./attendance-fixtures.ts";
import { mockLocation, refreshCalls } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { fetchAttendanceAudit, fetchAttendanceDay, fetchAttendanceOverview, saveAttendance } = await import("#lib/api/attendance-api.ts");

const DAY_PATH = classAttendancePath(CLASS_ID, SCHOOL_DAY);
const SAVE_PATH = classAttendancePath(CLASS_ID);
const body = { date: SCHOOL_DAY, expected_version: "0", records: [{ student_id: record().student.id, status: AttendanceStatus.PRESENT, notes: null }] };

describe("attendance api", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds paths with the date in the query", () => {
    expect(DAY_PATH).toBe(`/api/classes/${CLASS_ID}/attendance?date=${SCHOOL_DAY}`);
    expect(SAVE_PATH).toBe(`/api/classes/${CLASS_ID}/attendance`);
  });

  it("loads a day", async () => {
    mockApi({ [DAY_PATH]: [ok(attendanceDay())] });
    expect(await fetchAttendanceDay(CLASS_ID, SCHOOL_DAY)).toEqual({ status: LoadStatus.OK, data: attendanceDay() });
  });

  it.each([
    ["notes over the limit", attendanceDay([record({ notes: "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1) })])],
    ["minutes over the limit", attendanceDay([record({ minutes_late: LIMITS.MINUTES_LATE_MAX + 1 })])],
    ["an unknown status", { ...attendanceDay(), records: [{ ...record(), status: "HOLIDAY" }] }],
    ["a missing can_edit", { ...attendanceDay(), records: [{ ...record(), can_edit: undefined }] }],
  ])("treats a day with %s as unavailable", async (_, day) => {
    mockApi({ [DAY_PATH]: [ok(day)] });
    expect(await fetchAttendanceDay(CLASS_ID, SCHOOL_DAY)).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [404, LoadStatus.NOT_FOUND],
    [400, LoadStatus.UNAVAILABLE],
    [503, LoadStatus.UNAVAILABLE],
  ])("maps a %d day to %s", async (status, expected) => {
    mockApi({ [DAY_PATH]: [{ status, body: { errors: "x" } }] });
    expect(await fetchAttendanceDay(CLASS_ID, SCHOOL_DAY)).toEqual({ status: expected });
  });

  it("saves with PUT and returns the new version", async () => {
    const fetch = mockApi({ [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "1-2", saved_count: 1 })] });

    expect(await saveAttendance(CLASS_ID, body)).toEqual({ status: LoadStatus.OK, version: "1-2" });
    const [, init] = fetch.mock.calls[0]! as unknown as [string, RequestInit];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  it.each([
    [409, { errors: "x" }, { status: LoadStatus.CONFLICT }],
    [400, { errors: "Attendance is only for Monday to Friday" }, { status: LoadStatus.INVALID, message: "Attendance is only for Monday to Friday" }],
    [400, {}, { status: LoadStatus.UNAVAILABLE }],
    [403, { errors: "x" }, { status: LoadStatus.FORBIDDEN }],
    [500, { errors: "x" }, { status: LoadStatus.UNAVAILABLE }],
  ])("maps a %d save to its result", async (status, reply, expected) => {
    mockApi({ [SAVE_PATH]: [{ status, body: reply }] });
    expect(await saveAttendance(CLASS_ID, body)).toEqual(expected);
  });

  it("renews an expired token once and retries the save", async () => {
    const fetch = mockApi({ [SAVE_PATH]: [{ status: 401 }, ok({ date: SCHOOL_DAY, version: "1-2", saved_count: 1 })], "/auth/refresh": [{ status: 200 }] });

    expect(await saveAttendance(CLASS_ID, body)).toEqual({ status: LoadStatus.OK, version: "1-2" });
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it("sends the browser to sign in when the Hub refuses to renew", async () => {
    mockApi({ [SAVE_PATH]: [{ status: 401 }], "/auth/refresh": [{ status: 401 }] });
    const assign = mockLocation("/classes", "");

    expect(await saveAttendance(CLASS_ID, body)).toEqual({ status: LoadStatus.REDIRECTING });
    expect(assign).toHaveBeenCalledOnce();
  });

  describe("overview", () => {
    const OVERVIEW_PATH = attendanceOverviewPath(WEEK_DAYS[0]!, WEEK_DAYS[4]!);

    it("builds the path with the date in the query", () => {
      expect(OVERVIEW_PATH).toBe(`/api/attendance/overview?from=${WEEK_DAYS[0]}&to=${WEEK_DAYS[4]}`);
    });

    it("returns the overview", async () => {
      mockApi({ [OVERVIEW_PATH]: [ok(attendanceOverview())] });

      const result = await fetchAttendanceOverview(WEEK_DAYS[0]!, WEEK_DAYS[4]!);

      expect(result).toMatchObject({ status: LoadStatus.OK, data: { classes: [{ class: { name: "Class 1A" } }] } });
    });

    it.each([
      ["a class name over the limit", () => attendanceOverview([overviewClass({ class: { id: CLASS_ID, name: "N".repeat(LIMITS.CLASS_NAME_MAX + 1), grade_name: "G" } })])],
      ["a negative count", () => attendanceOverview([overviewClass({ student_count: -1 })])],
      ["a rate over 100", () => attendanceOverview([overviewClass({ attendance_rate: 100.1 })])],
    ])("treats %s as unavailable", async (_, data) => {
      mockApi({ [OVERVIEW_PATH]: [ok(data())] });

      expect((await fetchAttendanceOverview(WEEK_DAYS[0]!, WEEK_DAYS[4]!)).status).toBe(LoadStatus.UNAVAILABLE);
    });

    it("maps access errors", async () => {
      mockApi({ [OVERVIEW_PATH]: [{ status: 403, body: { errors: "Access denied" } }] });

      expect((await fetchAttendanceOverview(WEEK_DAYS[0]!, WEEK_DAYS[4]!)).status).toBe(LoadStatus.FORBIDDEN);
    });
  });

  describe("audit", () => {
    const PARAMS = { from: "2026-10-26", to: "2026-10-30", page: "1", size: "10" } as const;
    const AUDIT_PATH = attendanceAuditPath(PARAMS);

    it("builds the path and leaves out filters that are empty", () => {
      expect(AUDIT_PATH).toBe("/api/attendance/audit?from=2026-10-26&to=2026-10-30&page=1&size=10");
      expect(attendanceAuditPath({ ...PARAMS, class_id: "", changed_by: undefined, kind: "CORRECTED" })).toBe(
        "/api/attendance/audit?from=2026-10-26&to=2026-10-30&page=1&size=10&kind=CORRECTED",
      );
    });

    it("encodes a user filter", () => {
      expect(attendanceAuditPath({ ...PARAMS, changed_by: "a&b=c d" })).toContain("changed_by=a%26b%3Dc+d");
    });

    it("returns the log", async () => {
      mockApi({ [AUDIT_PATH]: [ok(attendanceAudit())] });

      expect(await fetchAttendanceAudit(PARAMS)).toMatchObject({ status: LoadStatus.OK, data: { items: [{ student: { full_name: "Ana" } }], paging: { total: 1 } } });
    });

    it.each([
      ["an unknown kind", () => attendanceAudit([auditItem({ kind: "DELETED" as never })])],
      ["a status that does not exist", () => attendanceAudit([auditItem({ current: { status: "GONE" as never, minutes_late: null, notes: null } })])],
      ["notes over the limit", () => attendanceAudit([auditItem({ current: { status: AttendanceStatus.SICK, minutes_late: null, notes: "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1) } })])],
      ["a reason over the limit", () => attendanceAudit([auditItem({ reason: "R".repeat(LIMITS.CORRECTION_REASON_MAX + 1) })])],
      ["more entries than a page may hold", () => attendanceAudit(Array.from({ length: LIMITS.AUDIT_PAGE_SIZE_MAX + 1 }, () => auditItem()))],
      ["a negative total", () => attendanceAudit([auditItem()], { total: -1 })],
      ["a page size over the limit", () => attendanceAudit([auditItem()], { size: LIMITS.AUDIT_PAGE_SIZE_MAX + 1 })],
    ])("treats %s as unavailable", async (_, data) => {
      mockApi({ [AUDIT_PATH]: [ok(data())] });

      expect((await fetchAttendanceAudit(PARAMS)).status).toBe(LoadStatus.UNAVAILABLE);
    });

    it("maps access errors", async () => {
      mockApi({ [AUDIT_PATH]: [{ status: 403, body: { errors: "Access denied" } }] });

      expect((await fetchAttendanceAudit(PARAMS)).status).toBe(LoadStatus.FORBIDDEN);
    });
  });
});
