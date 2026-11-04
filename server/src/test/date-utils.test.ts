import { describe, expect, it } from "bun:test";
import { weekStartOf } from "../utils/date";

describe("weekStartOf", () => {
  it("gives the Monday of the week, for every day of it", () => {
    for (const day of ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"]) {
      expect(weekStartOf(day)).toBe("2026-11-02");
    }
  });

  it("starts the next week on the Monday after a Sunday, across a month and a year", () => {
    expect(weekStartOf("2026-11-09")).toBe("2026-11-09");
    expect(weekStartOf("2026-11-01")).toBe("2026-10-26");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28");
  });
});
