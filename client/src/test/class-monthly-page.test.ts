import { describe, expect, it } from "vitest";
import { ReportProgress } from "#lib/constants/class-report.ts";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { monthMeta, monthSteps, narrativeCell, photoCell } from "#lib/utils/class-monthly-page.ts";

const student = (id: string, homeroom: ReportProgress, math: ReportProgress) => ({ id, full_name: id, nick_name: id, homeroom, photos: 0, subjects: { m: math } });
const overview = { month: "2026-12", status: "DRAFT", subjects: [{ id: "m", name: "Mathematics", pillar: null }], students: [student("a", ReportProgress.DONE, ReportProgress.DONE), student("b", ReportProgress.EMPTY, ReportProgress.DONE)] } as never;
describe("the class page of a monthly report", () => {
  it("tells how many students are done and when it goes out, or when it went", () => {
    expect(monthMeta(overview, null)).toBe("1 of 2 students done");
    expect(monthMeta(overview, { send_on: "2026-12-31", sent_at: null } as never)).toBe("1 of 2 students done · Sends on 31 Dec");
    expect(monthMeta(overview, { send_on: "2026-12-31", sent_at: "2027-01-02T01:00:00Z" } as never)).toBe("1 of 2 students done · Sent 2 Jan");
  });

  it("keeps the arrows of the month within the school year and before next month", () => {
    const year = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"];
    expect(monthSteps("2026-12", year, "2026-12")).toEqual({ canPrevious: true, canNext: false });
    expect(monthSteps("2026-07", year, "2026-12")).toEqual({ canPrevious: false, canNext: true });
  });

  it("draws the narrative of the class and the photos of a student as a dot and a word", () => {
    expect(narrativeCell(NarrativeStatus.APPROVED)).toEqual({ dot: "done", label: "Approved" });
    expect(narrativeCell(NarrativeStatus.REVISION_REQUESTED)).toEqual({ dot: "missing", label: "Revision Requested" });
    expect(narrativeCell(null)).toEqual({ dot: "empty", label: "Not Started" });
    expect([photoCell(0), photoCell(1), photoCell(3)]).toEqual([{ dot: "missing", label: "No Photo" }, { dot: "done", label: "1 Photo" }, { dot: "done", label: "3 Photos" }]);
  });

});
