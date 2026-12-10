import { describe, expect, it } from "vitest";
import { ReportProgress } from "#lib/constants/class-report.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { monthMeta, monthSteps, photoStudents, progressCell, subjectRows } from "#lib/utils/class-monthly-page.ts";
import type { SubjectCardData } from "#lib/utils/subject-cards.ts";

const student = (id: string, homeroom: ReportProgress, math: ReportProgress) => ({ id, full_name: id, nick_name: id, homeroom, photos: 0, subjects: { m: math } });
const overview = { month: "2026-12", status: "DRAFT", subjects: [{ id: "m", name: "Mathematics", pillar: null }], students: [student("a", ReportProgress.DONE, ReportProgress.DONE), student("b", ReportProgress.EMPTY, ReportProgress.DONE)] } as never;
const card = (progress: Partial<SubjectCardData["progress"]>, extra: Partial<SubjectCardData> = {}): SubjectCardData =>
  ({ id: "m", name: "Mathematics", pillar: null, can_write: false, homeroom_held: false, ready: { label: "", ok: true }, scale: null, writers: [{ person_id: "p", name: "Rina" }, { person_id: "q", name: "Dian" }], progress: { done: 0, partial: 0, total: 3, openStudentId: "a", openStudentName: "a", ...progress }, hrefOf: (id: string) => `/student/${id}`, linkLabels: { write: "", open: "" }, narrativeHref: null, ...extra }) as SubjectCardData;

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

  it("draws a cell as a dot and a word, an empty one when nothing is known", () => {
    expect(progressCell(ReportProgress.PARTIAL)).toEqual({ dot: "started", label: "In Progress" });
    expect(progressCell(undefined)).toEqual({ dot: "empty", label: "Not Started" });
  });

  it("gives each subject one status, its writers, and the way in: the narrative, else the first student still to write", () => {
    expect(subjectRows([card({ done: 3 })], "Homeroom")[0]).toMatchObject({ done: "3 of 3", status: { label: "Done", tone: BadgeTone.SUCCESS }, teachers: ["Rina", "Dian"], href: "/student/a" });
    expect(subjectRows([card({ partial: 1 })], "Homeroom")[0]!.status).toEqual({ label: "Writing", tone: BadgeTone.WARNING });
    expect(subjectRows([card({}, { homeroom_held: true, narrativeHref: "/narrative" })], "Homeroom")[0]).toMatchObject({ status: { label: "Not Started" }, teachers: ["Homeroom"], href: "/narrative" });
  });

  it("lists each student still without a photo once, with the way to their report", () => {
    const photos = photoStudents([{ key: "highlights", label: "Highlights", have: 1, total: 3, missing: [{ id: "b", name: "Budi" }, { id: "c", name: "Citra" }] }], "k", "2026-12");
    expect(photos).toEqual({ have: 1, total: 3, students: [{ id: "b", name: "Budi", kinds: ["Highlights"], href: "/classes/k/monthly-report/students/b?month=2026-12" }, { id: "c", name: "Citra", kinds: ["Highlights"], href: "/classes/k/monthly-report/students/c?month=2026-12" }] });
  });
});
