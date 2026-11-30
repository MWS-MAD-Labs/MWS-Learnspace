import { describe, expect, it } from "vitest";
import { ReportPillar } from "#lib/constants/class-report.ts";
import { groupByPillar } from "#lib/utils/class-report.ts";

const item = (name: string, pillar: ReportPillar | null) => ({ subject: { name, pillar } });

describe("the subjects of a report in the groups of the pillars", () => {
  it("puts them under their pillar in the order of the philosophy, the ones under none last, whatever order they came in", () => {
    const groups = groupByPillar([item("Mindfulness", ReportPillar.SPIRITUAL_WELL_BEING), item("Loose", null), item("English", ReportPillar.INTELLECT), item("Math", ReportPillar.INTELLECT), item("Dance", ReportPillar.PASSION)]);

    expect(groups.map((group) => [group.label, group.items.map((entry) => entry.subject.name)])).toEqual([
      ["Passion", ["Dance"]],
      ["Intellect", ["English", "Math"]],
      ["Spiritual Well-Being", ["Mindfulness"]],
      ["Other Subjects", ["Loose"]],
    ]);
  });

  it("makes no group for a pillar nothing is under", () => {
    expect(groupByPillar([])).toEqual([]);
  });
});
