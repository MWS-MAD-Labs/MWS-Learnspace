import { describe, expect, it } from "vitest";
import { ClassReportStatus, MidProgress, PeriodKind } from "#lib/constants/class-report.ts";
import { ReportPillar } from "#lib/constants/class-report.ts";
import { STATUS_LABEL } from "#lib/constants/class-report.ts";
import { defaultOpenGroups, reportGroups, visibleWriters } from "#lib/utils/class-report.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import { midActivityNeeds, midActivityProgress, midWrittenSentence, writerInitials, midNotReadyRows, midPhotoIssue, midRailRows, midSemesters, recallStand, rememberStand, midStudentsDone, readSemester } from "#lib/utils/mid-report.ts";
import { validAcademicYear } from "./academic-fixtures.ts";

const YEAR = validAcademicYear();
const [first, second] = YEAR.semesters;

describe("the semesters of a Mid Semester report", () => {
  it("are those of the year of the class that have a mid semester date, in order", () => {
    expect(midSemesters([YEAR], YEAR.id).map((semester) => semester.name)).toEqual(["Semester 1", "Semester 2"]);
    expect(midSemesters([{ ...YEAR, semesters: [{ ...second!, half_end_date: null }, first!] }], YEAR.id).map((semester) => semester.name)).toEqual(["Semester 1"]);
    expect(midSemesters([YEAR], "another-year")).toEqual([]);
  });

  it("are read from the address when it is one of them, else the one going on, else the first", () => {
    const semesters = midSemesters([YEAR], YEAR.id);
    expect(readSemester(second!.id, semesters, "2026-08-01")).toBe(second!.id);
    expect(readSemester("nonsense", semesters, "2027-01-15")).toBe(second!.id);
    expect(readSemester(null, semesters, "2026-07-15")).toBe(first!.id);
    expect(readSemester(null, semesters, "2030-01-01")).toBe(first!.id);
    expect(readSemester(null, [], "2026-07-15")).toBe("");
  });

  it("say where the report of the one looked at stands on the card, and that the others have a Mid Semester", () => {
    const rows = midRailRows(midSemesters([YEAR], YEAR.id), first!.id, ClassReportStatus.APPROVED);

    expect(rows.map((row) => [row.label, row.word, row.stages])).toEqual([["Semester 1", "Approved", [StageLevel.FULL]], ["Semester 2", "Mid Semester", [StageLevel.NONE]]]);
  });
});

describe("the card keeps how far a semester stood once it was looked at", () => {
  it("shows the bar of the semester that was left, so it does not vanish when another is chosen, and is not mixed with another class or kind", () => {
    rememberStand("c1", PeriodKind.MID_SEMESTER, first!.id, ClassReportStatus.COORDINATOR_REVIEW, StageLevel.HALF);
    const semesters = midSemesters([YEAR], YEAR.id);
    const rows = midRailRows(semesters, second!.id, ClassReportStatus.DRAFT, StageLevel.HALF, PeriodKind.MID_SEMESTER, (id) => recallStand("c1", PeriodKind.MID_SEMESTER, id));

    expect(rows.map((row) => row.stages[0])).toEqual([StageLevel.HALF, StageLevel.HALF]);
    expect(rows[0]!.word).toBe(STATUS_LABEL[ClassReportStatus.COORDINATOR_REVIEW]);
    expect(recallStand("c2", PeriodKind.MID_SEMESTER, first!.id)).toBeUndefined();
    expect(recallStand("c1", PeriodKind.SEMESTER, first!.id)).toBeUndefined();
  });
});

describe("what is still to write of a Mid Semester report", () => {
  const overview = {
    activities: [{ id: "a", name: "Dance", pillar: "PASSION" }, { id: "b", name: "Math", pillar: "INTELLECT" }],
    students: [
      { id: "1", full_name: "Ana", nick_name: "Ana", activities: { a: MidProgress.DONE, b: MidProgress.DONE } },
      { id: "2", full_name: "Budi", nick_name: "Budi", activities: { a: MidProgress.PARTIAL, b: MidProgress.EMPTY } },
    ],
  } as never;

  it("lists each student who is not done with the activities that are not, and leaves out who is done", () => {
    expect(midNotReadyRows(overview)).toEqual([{ id: "2", name: "Budi", missing: ["Dance", "Math"] }]);
  });

  it("counts the whole class: none, some, or all done", () => {
    expect(midStudentsDone(overview)).toBe(StageLevel.HALF);
    expect(midStudentsDone({ activities: [], students: [] } as never)).toBe(StageLevel.NONE);
    expect(midStudentsDone({ activities: [{ id: "a" }], students: [{ activities: { a: MidProgress.DONE } }] } as never)).toBe(StageLevel.FULL);
  });

  it("needs an activity of a student while the focus or one of the four texts is empty, and not for the closing line", () => {
    const written = { learning_focus: "f", accomplishments: "a", areas_of_growth: "g", classroom_support: "c", parental_support: "p", closing: "" };
    expect(midActivityNeeds(written)).toBe(false);
    expect(midActivityNeeds({ ...written, learning_focus: " " })).toBe(true);
    expect(midActivityNeeds({ ...written, parental_support: "" })).toBe(true);
  });
});

describe("a photo for a gallery", () => {
  it("is refused when the gallery is full, empty, too big, or not a picture", () => {
    const picture = { size: 1000, type: "image/jpeg" };
    expect(midPhotoIssue(picture, 0)).toBeNull();
    expect(midPhotoIssue(picture, 6)).toBe("A student has at most 6 gallery photos.");
    expect(midPhotoIssue({ ...picture, size: 0 }, 0)).not.toBeNull();
    expect(midPhotoIssue({ ...picture, type: "application/pdf" }, 0)).not.toBeNull();
  });
});

describe("the progress of an activity", () => {
  const overview = {
    activities: [{ id: "a1", name: "Math", pillar: "INTELLECT" }],
    students: [
      { id: "s1", full_name: "Ana", nick_name: "Ana", activities: { a1: "DONE" } },
      { id: "s2", full_name: "Budi", nick_name: "Budi", activities: { a1: "PARTIAL" } },
      { id: "s3", full_name: "Cici", nick_name: "Cici", activities: {} },
    ],
  } as unknown as Parameters<typeof midActivityProgress>[0];

  it("counts the students by state and points at the first one still to write, or the first of all when everyone is done", () => {
    expect(midActivityProgress(overview, "a1")).toEqual({ done: 1, partial: 1, empty: 1, total: 3, openStudentId: "s2", openStudentName: "Budi" });
    const finished = { ...overview, students: overview.students.map((row) => ({ ...row, activities: { a1: "DONE" } })) } as typeof overview;
    expect(midActivityProgress(finished, "a1")).toMatchObject({ done: 3, openStudentId: "s1" });
    expect(midActivityProgress({ ...overview, students: [] }, "a1")).toEqual({ done: 0, partial: 0, empty: 0, total: 0, openStudentId: null, openStudentName: "" });
  });

  it("says it in words and gives two letters for a writer", () => {
    expect(midWrittenSentence(1, 1)).toBe("1 of 1 student written");
    expect(midWrittenSentence(2, 5)).toBe("2 of 5 students written");
    expect(writerInitials("Guru English Rina")).toBe("GE");
    expect(writerInitials("  wali ")).toBe("W");
  });
});

describe("the groups of a report", () => {
  const item = (id: string, pillar: ReportPillar | null, homeroom_held: boolean, mine: boolean) => ({ id, pillar, homeroom_held, mine });
  const rows = [item("math", ReportPillar.INTELLECT, false, false), item("pbl", ReportPillar.PASSION, true, false), item("dance", ReportPillar.PASSION, false, true), item("art", null, false, false)];

  it("puts what the person writes first, then what the homeroom teachers hold, then the pillars", () => {
    const groups = reportGroups(rows, (row) => row.mine, (row) => row.pillar);
    expect(groups.map((group) => [group.key, group.items.map((row) => row.id)])).toEqual([["mine", ["dance"]], ["homeroom", ["pbl"]], ["INTELLECT", ["math"]], ["none", ["art"]]]);
  });

  it("has no group for what nobody has", () => {
    expect(reportGroups([item("math", ReportPillar.INTELLECT, false, false)], () => false, (row) => row.pillar).map((group) => group.key)).toEqual(["INTELLECT"]);
  });
});

describe("many subjects on the page of a class", () => {
  it("names the first two writers and counts the rest, unless only one more would be hidden", () => {
    expect(visibleWriters(["a", "b", "c"])).toEqual({ shown: ["a", "b", "c"], rest: [] });
    expect(visibleWriters(["a", "b", "c", "d"])).toEqual({ shown: ["a", "b"], rest: ["c", "d"] });
  });

  it("opens Yours and Held by Homeroom always, and the pillars only while the subjects are few", () => {
    const groups = (count: number) => [{ key: "mine", items: [1] }, { key: "homeroom", items: [1] }, { key: "INTELLECT", items: Array.from({ length: count }, () => 1) }];
    expect(defaultOpenGroups(groups(5))).toEqual({ mine: true, homeroom: true, INTELLECT: true });
    expect(defaultOpenGroups(groups(11))).toEqual({ mine: true, homeroom: true, INTELLECT: false });
  });
});
