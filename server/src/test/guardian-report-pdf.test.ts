import { describe, expect, it } from "bun:test";
import { IepReportType } from "../generated/prisma/client";
import type { ParentSafeReport } from "../model/iep-report-model";
import { guardianReportDocument, guardianReportFileName, guardianReportTitle, renderGuardianPdf } from "../utils/guardian-report-pdf";

const report: ParentSafeReport = {
  student: { id: "11111111-1111-4111-8111-111111111111", full_name: "Ana Putri" },
  report_type: IepReportType.WEEKLY,
  period_start: "2026-11-16",
  period_end: "2026-11-22",
  published_at: "2026-11-25T03:00:00.000Z",
  goals: [{ goal_id: "22222222-2222-4222-8222-222222222222", goal_text: "Greets classmates\nWaits for a turn", status: "ACTIVE", weeks_of_evidence: 1, progress: "Greeted two classmates" } as ParentSafeReport["goals"][number]],
  strengths: "Warm and eager",
  challenges: "A reminder at the door",
  home_school_points: ["Practise names at dinner"],
  weeks_expected: 1,
  weeks_written: 1,
};

describe("guardian report PDF", () => {
  it("holds the words the family reads: the student, the days, each goal with how it went, and the notes", () => {
    const text = JSON.stringify(guardianReportDocument(report));
    for (const word of ["WEEKLY REPORT", "Ana Putri", "16 Nov to 22 Nov 2026", "25 Nov 2026", "Greets classmates", "Waits for a turn", "Greeted two classmates", "Warm and eager", "A reminder at the door", "Practise names at dinner"]) expect(text).toContain(word);
  });

  it("leaves out a note the report does not have", () => {
    const text = JSON.stringify(guardianReportDocument({ ...report, strengths: "", home_school_points: [] }));
    expect(text).not.toContain("Strengths");
    expect(text).not.toContain("Home and school");
    expect(text).toContain("What helps");
  });

  it("makes a real PDF file with a plain name", async () => {
    const bytes = await renderGuardianPdf(report);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect(guardianReportFileName(report)).toBe("Ana Putri - Weekly Report 2026-11-16 to 2026-11-22.pdf");
    expect(guardianReportFileName({ ...report, student: { ...report.student, full_name: 'A/na "Q"\n' } })).not.toMatch(/[/"\n]/);
    expect(guardianReportTitle(IepReportType.MID_SEMESTER)).toBe("Mid Semester Report");
  });
});
