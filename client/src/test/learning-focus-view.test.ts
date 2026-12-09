import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ClassReportSheet from "#lib/components/class-report/ClassReportSheet.svelte";
import { ReportScale } from "#lib/constants/class-report.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";

const entry = (name: string, focus: string, highlight = "") => ({ subject: { id: name, name }, scale: ReportScale.BEGINNER, focus, objectives: [], highlight, levels: {} });
const sheet = (over: Partial<ReportSheet> = {}): ReportSheet =>
  ({ student: { id: "s", full_name: "Ana Lestari", nick_name: "Ana", gender: "F" }, class: { id: "c", name: "Grade 1 Alpha" }, month: "2026-12", status: "APPROVED", subjects: [entry("Mathematics", "In Mathematics, circles."), entry("Music", "", "Ana sang.")], areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", photos: [], ...over }) as ReportSheet;

describe("the learning focus read as one text", () => {
  it("sets the sheet of a month with a general focus as paragraphs, and keeps the table for the months before", () => {
    const { container, unmount } = render(ClassReportSheet, { sheet: sheet({ focus_general: "This month the class explored enterprise." }) });
    expect(container.querySelector("table.focus")).toBeNull();
    const text = container.querySelector(".learning")!.textContent!;
    expect(text.indexOf("This month the class explored enterprise.")).toBeLessThan(text.indexOf("In Mathematics, circles."));
    expect(text).toContain("Ana sang.");
    unmount();
    const before = render(ClassReportSheet, { sheet: sheet() });
    expect(before.container.querySelector("table.focus")).not.toBeNull();
  });
});
