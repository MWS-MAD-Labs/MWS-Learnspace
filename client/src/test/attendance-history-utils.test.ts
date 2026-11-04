import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { HistoryKind, historyItems } from "#lib/utils/attendance-history.ts";
import type { AttendanceChange } from "#lib/validation/attendance.ts";

const submit: AttendanceChange = {
  changed_at: "2026-10-30T01:00:00.000Z",
  changed_by: "a@x",
  changed_by_name: null,
  previous: null,
  current: { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null },
  reason: null,
};
const late: AttendanceChange = {
  changed_at: "2026-10-30T02:00:00.000Z",
  changed_by: "b@x",
  changed_by_name: null,
  previous: submit.current,
  current: { status: AttendanceStatus.LATE, minutes_late: 10, notes: "Bus" },
  reason: "Bus was late",
};

describe("historyItems", () => {
  it("lists the newest entry first and marks only that one as the version in force", () => {
    const items = historyItems([submit, late]);

    expect(items.map((item) => item.entry)).toEqual([late, submit]);
    expect(items.map((item) => item.latest)).toEqual([true, false]);
  });

  it("tells the first submit from a correction", () => {
    expect(historyItems([submit, late]).map((item) => item.kind)).toEqual([HistoryKind.CORRECTED, HistoryKind.SUBMITTED]);
  });

  it("gives the values an entry left behind, ready to restore", () => {
    const [newest, oldest] = historyItems([submit, late]);

    expect(newest!.restoreRow).toEqual({ status: AttendanceStatus.LATE, minutes_late: 10, notes: "Bus" });
    expect(oldest!.restoreRow).toEqual({ status: AttendanceStatus.PRESENT, minutes_late: null, notes: "" });
  });

  it("keeps entries apart even when they look the same", () => {
    expect(new Set(historyItems([submit, submit]).map((item) => item.key)).size).toBe(2);
  });

  it("is empty for no entries", () => {
    expect(historyItems([])).toEqual([]);
  });
});
