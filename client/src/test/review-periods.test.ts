import { describe, expect, it } from "vitest";
import { ReviewKind } from "#lib/constants/class-narrative.ts";
import { FROM_START, hasPeriods, periodOptions, removeVersionMessage, versionAt, versionBefore, versionInForce } from "#lib/utils/review-periods.ts";

const version = (effective_from: string | null) => ({ effective_from, phases: [] });
const year = (name: string, start: string, end: string) => ({ id: "3a000000-0000-4000-8000-000000000001", name, start_date: start, end_date: end, is_active: true, semesters: [] });

describe("the periods a review chain starts from", () => {
  it("uses for a period the latest version that starts on or before it, and goes back to the one before when a version is removed", () => {
    const versions = [version("2027-01"), version(null), version("2026-11")];
    expect(versionInForce(versions, "2026-10")?.effective_from).toBeNull();
    expect(versionInForce(versions, "2026-12")?.effective_from).toBe("2026-11");
    expect(versionInForce(versions, "2027-03")?.effective_from).toBe("2027-01");
    expect(versionAt(versions, "2026-12")).toBeNull();
    expect(versionAt(versions, FROM_START)?.effective_from).toBeNull();
    expect(versionBefore(versions, "2027-01")?.effective_from).toBe("2026-11");
    expect(versionInForce([version("2026-11")], "2026-10")).toBeNull();
    expect(removeVersionMessage("January 2027", null)).toBe("January 2027 and later have no review phases until new ones are set.");
  });

  it("offers the months of this school year and later ones up to a year ahead, keeps an older month that has its own phases, and none for the IEP", () => {
    const years = [year("2025/2026", "2025-07-01", "2026-06-30"), year("2026/2027", "2026-07-01", "2027-06-30"), year("2027/2028", "2027-07-01", "2028-06-30")];
    const options = periodOptions(ReviewKind.CLASS_REPORT, years, [version(null), version("2026-03")], "2026-12-17");
    const values = options.map((row) => row.value);
    expect(options[0]).toEqual({ value: FROM_START, label: "From the Start · Set" });
    expect(options[1]).toEqual({ value: "2026-03", label: "March 2026 · Set" });
    expect(values).not.toContain("2026-02");
    expect(values.at(-1)).toBe("2027-12");
    expect(hasPeriods(ReviewKind.CLASS_SEMESTER)).toBe(true);
    expect(hasPeriods(ReviewKind.IEP_MONTHLY)).toBe(false);
  });
});
