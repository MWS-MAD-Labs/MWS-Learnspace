import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ClassReportSheet from "#lib/components/class-report/ClassReportSheet.svelte";
import NarrativeFocusPreview from "#lib/components/class-narrative/NarrativeFocusPreview.svelte";
import { ReportScale } from "#lib/constants/class-report.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";

const entry = (name: string, focus: string, highlight = "") => ({ subject: { id: name, name }, scale: ReportScale.BEGINNER, focus, objectives: [], highlight, levels: {} });
const sheet = (over: Partial<ReportSheet> = {}): ReportSheet =>
  ({ student: { id: "s", full_name: "Ana Lestari", nick_name: "Ana", gender: "F" }, class: { id: "c", name: "Grade 1 Alpha" }, month: "2026-12", status: "APPROVED", subjects: [entry("Mathematics", "In Mathematics, circles."), entry("Music", "", "Ana sang.")], areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", photos: [], ...over }) as ReportSheet;

describe("the learning focus read as one text", () => {
  it("shows the preview with where each paragraph comes from, and says so when nothing is written", () => {
    const { unmount } = render(NarrativeFocusPreview, { blocks: [{ label: null, text: "This month." }, { label: "Mathematics", text: "In Mathematics, circles." }] });
    expect(screen.getByText("This month.")).toBeTruthy();
    expect(screen.getByText("General Learning Focus")).toBeTruthy();
    expect(screen.getByText("Mathematics")).toBeTruthy();
    unmount();
    render(NarrativeFocusPreview, { blocks: [] });
    expect(screen.getByText("No learning focus has been written yet")).toBeTruthy();
  });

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
