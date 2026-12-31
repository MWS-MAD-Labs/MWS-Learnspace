import { describe, expect, it, vi } from "vitest";
import { RecapText } from "#lib/constants/copy.ts";
import { RecapChoice, RecapTab } from "#lib/utils/recap-period.ts";
import { validAcademicYear } from "./academic-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { RecapPeriodState } = await import("#lib/stores/recap-period.svelte.ts");

function stateWithYear(initial: RecapChoice = RecapChoice.WEEK) {
  const onchange = vi.fn();
  const period = new RecapPeriodState(onchange, initial);
  period.year = validAcademicYear();
  return { period, onchange };
}

describe("RecapPeriodState tabs", () => {
  it("starts on the week and shows one tab per kind of choice", () => {
    const { period } = stateWithYear();

    expect(period.tab).toBe(RecapTab.WEEK);
    expect(period.tabs.map((tab) => tab.label)).toEqual(["Day", "Week", "Month", RecapText.SEMESTER, "Custom Range"]);
  });

  it("does nothing when the tab already shown is picked again", async () => {
    const { period, onchange } = stateWithYear();

    await period.setTab(RecapTab.WEEK);

    expect(onchange).not.toHaveBeenCalled();
    expect(period.choice).toBe(RecapChoice.WEEK);
  });

  it("changes the choice and reloads when another tab is picked", async () => {
    const { period, onchange } = stateWithYear();

    await period.setTab(RecapTab.MONTH);

    expect([period.choice, period.tab, onchange.mock.calls.length]).toEqual([RecapChoice.MONTH, RecapTab.MONTH, 1]);
  });

  it("opens the Semester tab on a semester, and keeps the tab while a half is picked", async () => {
    // A day of the first semester, so the test does not depend on the day it runs.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-04T03:00:00Z"));
    try {
      const { period, onchange } = stateWithYear();

      await period.setTab(RecapTab.SEMESTER);
      expect(period.choice).toBe("semester-1");
      await period.setChoice("mid-1");

      expect(period.tab).toBe(RecapTab.SEMESTER);
      expect(onchange).toHaveBeenCalledTimes(2);
      expect(period.semesterOptions.map((option) => option.value)).toContain("mid-1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("has a short label and a title with the dates for a week, and none for a custom range", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-04T03:00:00Z"));
    try {
      const { period } = stateWithYear();
      period.anchor = "2026-11-04";

      expect(period.periodLabel).toBe(RecapText.THIS_WEEK);
      expect(period.periodTitle).toBe("Monday, 2 November 2026 to Friday, 6 November 2026");
      await period.setTab(RecapTab.CUSTOM);
      expect([period.periodLabel, period.periodTitle]).toEqual(["", ""]);
    } finally {
      vi.useRealTimers();
    }
  });
});
