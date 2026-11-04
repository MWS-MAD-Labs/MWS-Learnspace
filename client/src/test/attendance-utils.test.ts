import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { AttendanceText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  attendanceDateProblem,
  changedRecords,
  draftRowErrors,
  isOpenRow,
  mergeDraftAfterReload,
  parseMinutes,
  reasonError,
  statusBreakdown,
  submitSummary,
  summarize,
  toDraft,
  withDefaults,
} from "#lib/utils/attendance.ts";
import { ANA_ID, ZED_ID, record, recorded, zed } from "./attendance-fixtures.ts";

const other = () => zed({ student: { id: "x", nis: null, full_name: "X", nick_name: "X" }, can_edit: false });

describe("isOpenRow", () => {
  it("is open only while editable and not yet submitted", () => {
    expect(isOpenRow(record())).toBe(true);
    expect(isOpenRow(record({ can_edit: false }))).toBe(false);
    expect(isOpenRow(recorded(AttendanceStatus.PRESENT, { can_edit: true }))).toBe(false);
  });
});

describe("changedRecords", () => {
  it("sends only open rows that have a status", () => {
    const records = [record(), zed(), other()];
    const draft = toDraft(records);
    draft[ZED_ID] = { status: AttendanceStatus.LATE, minutes_late: 10, notes: "  bus  " };
    draft.x = { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" };

    expect(changedRecords(records, draft)).toEqual([{ student_id: ZED_ID, status: AttendanceStatus.LATE, minutes_late: 10, notes: "bus" }]);
  });

  it("never sends a submitted row, even for a manager who may correct it", () => {
    const records = [recorded(AttendanceStatus.PRESENT, { can_edit: true })];
    const draft = toDraft(records);
    draft[ANA_ID] = { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" };

    expect(changedRecords(records, draft)).toEqual([]);
  });

  it("leaves minutes out for statuses other than LATE and sends empty notes as null", () => {
    const draft = toDraft([record()]);
    draft[ANA_ID] = { status: AttendanceStatus.PRESENT, minutes_late: 5, notes: "" };

    expect(changedRecords([record()], draft)).toEqual([{ student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: null }]);
  });
});

describe("mergeDraftAfterReload", () => {
  it("keeps picks on open rows and takes server data for locked ones", () => {
    const previous = toDraft([record(), zed(), other()]);
    previous[ANA_ID] = { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" };
    previous.x = { status: AttendanceStatus.LATE, minutes_late: 5, notes: "bus" };
    const records = [record(), zed(), other()];

    const draft = mergeDraftAfterReload(records, previous);

    expect(draft[ANA_ID]).toEqual({ status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" });
    expect(draft[ZED_ID]).toEqual({ status: null, minutes_late: null, notes: "" });
    expect(draft.x).toEqual({ status: null, minutes_late: null, notes: "" });
  });

  it("uses the server row once someone else submitted it", () => {
    const previous = toDraft([record()]);
    previous[ANA_ID] = { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" };

    const draft = mergeDraftAfterReload([recorded(AttendanceStatus.PRESENT)], previous);

    expect(draft[ANA_ID]!.status).toBe(AttendanceStatus.PRESENT);
  });
});

describe("draftRowErrors", () => {
  const row = (status: AttendanceStatus | null, minutes: number | null = null, notes = "") => ({ status, minutes_late: minutes, notes });

  it.each([
    [row(AttendanceStatus.LATE, LIMITS.MINUTES_LATE_MIN - 1, "bus"), { minutes: AttendanceText.MINUTES_RANGE }],
    [row(AttendanceStatus.LATE, LIMITS.MINUTES_LATE_MAX + 1, "bus"), { minutes: AttendanceText.MINUTES_RANGE }],
    [row(AttendanceStatus.LATE, 1.5, "bus"), { minutes: AttendanceText.MINUTES_RANGE }],
    [row(AttendanceStatus.PRESENT, null, "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1)), { notes: AttendanceText.NOTES_TOO_LONG }],
  ])("flags %o", (value, expected) => {
    expect(draftRowErrors(value)).toEqual(expected);
  });

  it.each([AttendanceStatus.LATE, AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE])("needs notes for %s", (status) => {
    expect(draftRowErrors(row(status, null, "   "))).toEqual({ notes: AttendanceText.NOTES_REQUIRED });
    expect(draftRowErrors(row(status, null, "Reason"))).toEqual({});
  });

  it.each([AttendanceStatus.PRESENT, AttendanceStatus.UNEXCUSED_ABSENCE])("does not need notes for %s", (status) => {
    expect(draftRowErrors(row(status))).toEqual({});
  });

  it.each([null, LIMITS.MINUTES_LATE_MIN, LIMITS.MINUTES_LATE_MAX])("accepts %s minutes late", (minutes) => {
    expect(draftRowErrors(row(AttendanceStatus.LATE, minutes, "bus"))).toEqual({});
  });
});

describe("reasonError", () => {
  it.each([
    ["", AttendanceText.REASON_REQUIRED],
    ["   ", AttendanceText.REASON_REQUIRED],
    ["R".repeat(LIMITS.CORRECTION_REASON_MAX + 1), AttendanceText.REASON_TOO_LONG],
  ])("rejects %j", (reason, message) => {
    expect(reasonError(reason)).toBe(message);
  });

  it("accepts a reason up to the limit", () => {
    expect(reasonError("R".repeat(LIMITS.CORRECTION_REASON_MAX))).toBeNull();
  });
});

describe("attendanceDateProblem and holidays", () => {
  const bounds = {
    today: "2026-11-02",
    yearStart: "2026-07-01",
    holidayName: (date: string) => (date === "2026-10-29" ? "Idul Fitri" : null),
  };

  it("names the holiday a day falls in", () => {
    expect(attendanceDateProblem("2026-10-29", bounds)).toBe(`${AttendanceText.HOLIDAY}: Idul Fitri`);
  });

  it("leaves another school day alone", () => {
    expect(attendanceDateProblem("2026-10-30", bounds)).toBeNull();
  });

  it("says the weekend, the future, and the year first, since those are not about the calendar", () => {
    const always = { ...bounds, holidayName: () => "Idul Fitri" };

    expect(attendanceDateProblem("2026-10-31", always)).toBe(AttendanceText.WEEKEND);
    expect(attendanceDateProblem("2026-11-03", always)).toBe(AttendanceText.FUTURE_DATE);
    expect(attendanceDateProblem("2026-06-30", always)).toBe(AttendanceText.BEFORE_YEAR);
  });
});

describe("attendanceDateProblem", () => {
  const bounds = { today: "2026-11-02", yearStart: "2026-07-01" };

  it.each([
    ["30-10-2026", AttendanceText.INVALID_DATE],
    ["2026-02-30", AttendanceText.INVALID_DATE],
    ["2026-10-31", AttendanceText.WEEKEND],
    ["2026-11-03", AttendanceText.FUTURE_DATE],
    ["2026-06-30", AttendanceText.BEFORE_YEAR],
    ["2002-01-07", AttendanceText.BEFORE_YEAR],
  ])("refuses %s", (date, message) => {
    expect(attendanceDateProblem(date, bounds)).toBe(message);
  });

  it.each(["2026-07-01", "2026-10-30", "2026-11-02"])("accepts %s", (date) => {
    expect(attendanceDateProblem(date, bounds)).toBeNull();
  });
});

describe("submitSummary, summarize and parseMinutes", () => {
  it("says how many students and that the attendance locks", () => {
    expect(submitSummary(1)).toBe("Submit attendance for 1 student? Submitted attendance can not be changed.");
    expect(submitSummary(7)).toBe("Submit attendance for 7 students? Submitted attendance can not be changed.");
  });

  it("counts each status and the rows not recorded", () => {
    const summary = summarize([AttendanceStatus.PRESENT, AttendanceStatus.PRESENT, AttendanceStatus.LATE, null]);
    expect(summary.counts[AttendanceStatus.PRESENT]).toBe(2);
    expect(summary.counts[AttendanceStatus.LATE]).toBe(1);
    expect(summary.counts[AttendanceStatus.SICK]).toBe(0);
    expect(summary.notRecorded).toBe(1);
  });

  it("treats an empty minutes field as none", () => {
    expect(parseMinutes("")).toBeNull();
    expect(parseMinutes(" 12 ")).toBe(12);
  });
});

describe("withDefaults", () => {
  it("makes open rows without a status Present and leaves everything else", () => {
    const records = [record(), zed({ can_edit: false }), recorded(AttendanceStatus.SICK, { student: { id: "s", nis: null, full_name: "S", nick_name: "S" } })];
    const draft = withDefaults(records, toDraft(records));

    expect(draft[ANA_ID]).toEqual({ status: AttendanceStatus.PRESENT, minutes_late: null, notes: "" });
    expect(draft[ZED_ID]!.status).toBeNull();
    expect(draft.s!.status).toBe(AttendanceStatus.SICK);
  });

  it("keeps what the teacher already picked on an open row", () => {
    const records = [record()];
    const picked = { [ANA_ID]: { status: AttendanceStatus.LATE, minutes_late: 5, notes: "Bus" } };

    expect(withDefaults(records, picked)).toEqual(picked);
  });
});

describe("statusBreakdown", () => {
  it("counts the statuses that occur, in the usual order", () => {
    expect(statusBreakdown([AttendanceStatus.SICK, AttendanceStatus.PRESENT, AttendanceStatus.PRESENT])).toBe("2 Present, 1 Sick");
    expect(statusBreakdown([])).toBe("");
  });

  it("goes into the submit question when there is something to say", () => {
    expect(submitSummary(3, "2 Present, 1 Sick")).toContain("3 students (2 Present, 1 Sick)?");
    expect(submitSummary(1)).toContain("1 student?");
  });
});
