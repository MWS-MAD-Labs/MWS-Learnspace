import { describe, expect, it } from "vitest";
import { ReportPillar } from "#lib/constants/class-report.ts";
import { monthlyLocks, periodLocks } from "#lib/utils/class-narrative-lock.ts";

const section = (id: string, pillar: ReportPillar | null) => ({ subject: { id, pillar } });

describe("what the narrative writes into the report", () => {
  it("locks every subject of a monthly report but a Passion one", () => {
    const locks = monthlyLocks([section("a", null), section("b", ReportPillar.PASSION), section("c", ReportPillar.INTELLECT)]);
    expect([...locks.subjects]).toEqual(["a", "c"]);
  });

  it("locks the activities of a Mid Semester or Semester report but the Passion ones", () => {
    const locks = periodLocks([
      { pillar: ReportPillar.INTELLECT, activities: [{ subject: { id: "a" } }] },
      { pillar: ReportPillar.PASSION, activities: [{ subject: { id: "p" } }] },
    ]);
    expect([...locks.subjects]).toEqual(["a"]);
  });
});
