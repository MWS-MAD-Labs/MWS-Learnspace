import { describe, expect, it } from "vitest";
import { attendanceOverviewPath } from "#lib/constants/api.ts";

describe("attendanceOverviewPath", () => {
  it("asks for the whole school when no filter is given", () => {
    expect(attendanceOverviewPath("2026-11-02", "2026-11-06")).toBe("/api/attendance/overview?from=2026-11-02&to=2026-11-06");
  });

  it("adds the unit, the grade, or both, under the names the server reads", () => {
    expect(attendanceOverviewPath("2026-11-02", "2026-11-06", { unitId: "u1" })).toBe("/api/attendance/overview?from=2026-11-02&to=2026-11-06&unit_id=u1");
    expect(attendanceOverviewPath("2026-11-02", "2026-11-06", { gradeId: "g1" })).toBe("/api/attendance/overview?from=2026-11-02&to=2026-11-06&grade_id=g1");
    expect(attendanceOverviewPath("2026-11-02", "2026-11-06", { unitId: "u1", gradeId: "g1" })).toBe(
      "/api/attendance/overview?from=2026-11-02&to=2026-11-06&unit_id=u1&grade_id=g1",
    );
  });

  it("leaves out a filter that is empty", () => {
    expect(attendanceOverviewPath("2026-11-02", "2026-11-06", { unitId: "", gradeId: undefined })).toBe("/api/attendance/overview?from=2026-11-02&to=2026-11-06");
  });
});
