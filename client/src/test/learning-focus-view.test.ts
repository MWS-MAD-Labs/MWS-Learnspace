import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ClassReportSheet from "#lib/components/class-report/ClassReportSheet.svelte";
import { ReportScale } from "#lib/constants/class-report.ts";
import { flowingParagraphs } from "#lib/utils/learning-focus.ts";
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

  it("leaves the profile out on screen, sets the student in the Kop on the left, and reads what comes next as paragraphs", () => {
    const profile = { birth_date: "2019-01-02", father: "Budi", mother: "Sari", father_phone: "0813-0000-0001", mother_phone: "0812-0000-0001", address: "Jl. Mawar" };
    const { container } = render(ClassReportSheet, { sheet: sheet({ focus_general: "General.", areas_of_growth: "Ana can grow.", profile } as Partial<ReportSheet>), screen: true, forFamily: true });
    expect(container.querySelector(".facts")).toBeNull();
    expect(container.textContent).not.toContain("0813-0000-0001");
    expect(container.querySelector(".banner .side .who .circle")).not.toBeNull();
    expect(container.querySelector(".home p.words")!.textContent).toBe("Ana can grow.");
  });

  it("drops the line breaks of a text pasted from a document, so the words fill the width, and keeps a blank line as a new paragraph", () => {
    expect(flowingParagraphs("They learned about\ndifferent cultures.\n\nIn STEM, students\n  observed colours.")).toEqual(["They learned about different cultures.", "In STEM, students observed colours."]);
    const { container } = render(ClassReportSheet, { sheet: sheet({ areas_of_growth: "Ana can continue\ndeveloping." }), screen: true, forFamily: true });
    expect(container.querySelector(".home p.words")!.textContent).toBe("Ana can continue developing.");
  });
});
