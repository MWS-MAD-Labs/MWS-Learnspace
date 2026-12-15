import { describe, expect, it } from "vitest";
import { ReportProgress } from "#lib/constants/class-report.ts";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { monthMeta, monthSteps, narrativeBadge, narrativeCell, photoCell, studentNeighbours } from "#lib/utils/class-monthly-page.ts";
import { objectiveRows, scaleLegend } from "#lib/utils/class-report.ts";
import { BadgeTone } from "#lib/constants/ui.ts";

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

  it("moves to the student before or after on the page of a student, none at the ends", () => {
    const students = [{ id: "a" }, { id: "b" }];
    expect(studentNeighbours(students, "a")).toEqual({ previous: null, next: { id: "b" } });
    expect(studentNeighbours(students, "b")).toEqual({ previous: { id: "a" }, next: null });
  });

  it("gives the narrative a badge, and numbers the objectives with the level reached in the words of the scale", () => {
    expect(narrativeBadge(NarrativeStatus.DRAFT)).toEqual({ label: "Writing", tone: BadgeTone.WARNING });
    expect(narrativeBadge(NarrativeStatus.APPROVED)).toEqual({ label: "Approved", tone: BadgeTone.SUCCESS });
    expect(scaleLegend(["Exploring", "Emerging", "Thriving"])).toBe("1 Exploring · 2 Emerging · 3 Thriving");
    const rows = objectiveRows({ scale: "EXPLORING" as never, levels: { o2: 2 }, objectives: [{ id: "o1", text: "Counts" }, { id: "o2", text: "Adds" }] });
    expect(rows).toEqual([{ id: "o1", code: "O1", text: "Counts", level: null }, { id: "o2", code: "O2", text: "Adds", level: { label: "2 Emerging", tone: BadgeTone.INFO } }]);
    // A scale the unit named with five levels: the names it sent, the top one the success tone.
    const five = objectiveRows({ scale: "BEGINNER" as never, level_names: ["Starting", "Beginner", "Developing", "Achieved", "Mastered"], levels: { o1: 5, o2: 3 }, objectives: [{ id: "o1", text: "Counts" }, { id: "o2", text: "Adds" }] });
    expect(five.map((row) => row.level)).toEqual([{ label: "5 Mastered", tone: BadgeTone.SUCCESS }, { label: "3 Developing", tone: BadgeTone.INFO }]);
  });
});
