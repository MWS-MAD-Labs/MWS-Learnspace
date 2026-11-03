import { describe, expect, it } from "vitest";
import { AttendanceProgressTone } from "#lib/constants/attendance.ts";
import { AttendanceText } from "#lib/constants/copy.ts";
import { attendanceProgress } from "#lib/utils/attendance-progress.ts";

describe("attendanceProgress", () => {
  it.each([
    [{ total: 0, submitted: 0, editable: 0, ready: 0 }, null, null],
    [{ total: 3, submitted: 3, editable: 0, ready: 0 }, AttendanceText.PROGRESS_COMPLETE, AttendanceProgressTone.SUCCESS],
    [{ total: 3, submitted: 1, editable: 0, ready: 0 }, AttendanceText.PROGRESS_INCOMPLETE, AttendanceProgressTone.DANGER],
    [{ total: 3, submitted: 0, editable: 3, ready: 1 }, AttendanceText.PROGRESS_NOT_STARTED, AttendanceProgressTone.WARNING],
    [{ total: 3, submitted: 1, editable: 2, ready: 0 }, AttendanceText.PROGRESS_IN_PROGRESS, AttendanceProgressTone.INFO],
  ])("%o", (counts, title, tone) => {
    const progress = attendanceProgress(counts);

    expect(progress?.title ?? null).toBe(title);
    expect(progress?.tone ?? null).toBe(tone);
  });

  it("mentions how many are ready before the first submit", () => {
    expect(attendanceProgress({ total: 3, submitted: 0, editable: 3, ready: 2 })?.message).toContain("2 students are ready");
  });
});
