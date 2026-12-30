import { ReportSheetText } from "#lib/constants/class-report.ts";
import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportGuardianPreviewPath, iepReportPath } from "#lib/constants/api.ts";
import { GuardianPrintText, IepPrintText, IepReportText } from "#lib/constants/copy.ts";
import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, report, reportSnapshot } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x") } }));

const { default: PrintPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/view/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");

// What the guardians read of a report, made from the report the staff have.
const previewOf = (data: ReturnType<typeof report>) => ({
  student: { id: "5d2c0000-0000-4000-8000-000000000001", full_name: "Alya Putri" },
  report_type: data.report_type,
  period_start: data.period_start,
  period_end: data.period_end,
  published_at: "2026-09-21T03:00:00.000Z",
  class_label: "Grade 1 Class a",
  se_teachers: ["Bu Sari"],
  snapshot: data.current.snapshot,
});
const open = async (data = report()) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [iepReportPath(REPORT_ID)]: [ok(data)], [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(previewOf(data))] });
  render(Harness, { component: PrintPage });
  await screen.findByRole("heading", { level: 1, name: "Weekly IEP Progress Report" });
};
const cellOf = (label: string) => screen.getByRole("rowheader", { name: label }).nextElementSibling!.textContent;

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("/iep/students/[id]/reports/[reportId]/view (the sheet)", () => {
  it("opens with a table of the facts as the paper has them: the student, the grade and class, the week and the SE teacher", async () => {
    await open();

    expect(cellOf(IepPrintText.STUDENT_NAME)).toBe("Alya Putri");
    expect(cellOf(IepPrintText.CLASS)).toBe("Grade 1 Class a");
    expect(cellOf(IepPrintText.WEEK_DATE)).toBe("Week 2, September 2026");
    expect(cellOf(IepPrintText.SE_TEACHER)).toBe("Bu Sari");
  });

  it("opens with the maroon band of the school: its mark, its name, the levels and what the report is, and the rainbow under it", async () => {
    await open();

    expect(screen.getByRole("img", { name: SCHOOL_LETTERHEAD.NAME }).getAttribute("src")).toBe(SCHOOL_LOGO_PATH);
    expect(screen.getByText(SCHOOL_LETTERHEAD.NAME.toUpperCase())).toBeInTheDocument();
    expect(screen.getByText(ReportSheetText.LEVELS)).toBeInTheDocument();
  });

  it("ends with a footer that names the school and says the sheet is confidential", async () => {
    await open();

    // The sheet is set in the page as the guardians read it: the note under the panel says it is confidential.
    expect(screen.getByText(IepPrintText.FOOTER_FAMILY, { exact: false })).toBeInTheDocument();
  });

  it("marks the score of a goal in its own column of a table with the five scores as its heading, and the strategy and the outcome under it", async () => {
    await open();

    const goal = screen.getByRole("columnheader", { name: IepPrintText.GOALS_ADDRESSED }).closest("table")!;
    expect(within(goal).getAllByRole("columnheader").map((cell) => cell.textContent?.replace(/\s+/g, " "))).toEqual([
      IepPrintText.GOALS_ADDRESSED,
      "1 (Not Yet Observed)",
      "2 (Emerging)",
      "3 (Developing)",
      "4 (Consistent)",
      "5 (Independent)",
    ]);
    const marks = Array.from(goal.querySelectorAll("tbody tr:first-child td")).map((cell) => cell.textContent?.trim());
    expect(marks.slice(1)).toEqual(["", "", "", IepPrintText.MARK, ""]);
    expect(within(goal).getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(within(goal).getByText("Picture cards")).toBeInTheDocument();
    expect(within(goal).getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(within(goal).getByRole("rowheader", { name: IepPrintText.STRATEGY_USED })).toBeInTheDocument();
    expect(within(goal).getByRole("rowheader", { name: IepPrintText.RESPONSE_OUTCOME })).toBeInTheDocument();
  });

  it("gives the scoring guide as a table of the five scores and what each means", async () => {
    await open();

    const guide = within(screen.getByRole("table", { name: IepPrintText.SCORING_GUIDE }));
    expect(guide.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["1 = Not Yet Observed", "2 = Emerging", "3 = Developing", "4 = Consistent", "5 = Independent"]);
  });

  it("holds the notes of the week under their letters: strengths, challenges, the special note and the home points", async () => {
    await open();

    // Each part is a table of its own with its letter in the heading, and what the week wrote in its row.
    const parts = [`B. ${IepPrintText.STRENGTHS}`, `C. ${IepPrintText.CHALLENGES}`, IepPrintText.SPECIAL_NOTE, `D. ${IepPrintText.HOME_SCHOOL}`];
    const table = (title: string) => within(screen.getByRole("columnheader", { name: title }).closest("table")!);
    expect(parts.map((title) => screen.getAllByRole("columnheader", { name: title })).every((found) => found.length === 1)).toBe(true);
    expect(table(parts[0]!).getByText("Warm and eager")).toBeInTheDocument();
    expect(table(parts[1]!).getByText("A reminder at the door")).toBeInTheDocument();
    expect(table(parts[2]!).getByText("Math was heavy this week")).toBeInTheDocument();
    expect(table(parts[3]!).getByText("Practise names at dinner")).toBeInTheDocument();
  });

  it("names a long term goal by its number alone across the table once a goal has no area", async () => {
    const snapshot = reportSnapshot();
    const goal = { ...snapshot.goals[0]!, short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" }, long_goal: { id: "e3c30000-0000-4000-8000-000000000001", number: "1", statement: "Reads a text alone" } };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, goals: [goal] } } }));

    const heading = screen.getByRole("rowheader", { name: `${IepReportText.LONG_GOAL} 1` });
    expect(heading).toHaveAttribute("colspan", "2");
    expect(heading.closest("tr")!.children).toHaveLength(1);
  });

  it("puts the goals of a report from before under the long term goal they follow with its area, and the signatures at the end", async () => {
    const snapshot = reportSnapshot();
    const goal = { ...snapshot.goals[0]!, short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" }, long_goal: { id: "e3c30000-0000-4000-8000-000000000001", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, goals: [goal] } } }));

    // The label and the area stand in two columns of one row, not joined by a colon.
    const longRow = screen.getByRole("rowheader", { name: `${IepReportText.LONG_GOAL} 1` }).closest("tr")!;
    expect(within(longRow).getByRole("columnheader", { name: "Area Membaca" })).toBeInTheDocument();
    expect(screen.getByText("Reads a text alone")).toBeInTheDocument();
    expect(screen.getByText(/from 1\.1/)).toBeInTheDocument();
    const signed = screen.getAllByRole("columnheader").filter((cell) => cell.closest(".signatures")).map((cell) => cell.textContent);
    expect(signed).toEqual([IepPrintText.TEACHER_SIGN, IepPrintText.COORDINATOR_SIGN]);
  });

  it("lists the earlier weeks of a goal in a table, the newest week standing for the goal, and names each week in the notes of several", async () => {
    const snapshot = reportSnapshot();
    const earlier = { ...snapshot.entries[0]!, entry_id: "e7a10000-0000-4000-8000-000000000002", week_starting: "2026-09-07", score: 2, response_outcome: "Needed two prompts" };
    const notesBefore = { week_starting: "2026-09-07", strengths: "Calm at the start", challenges: "", special_note: null, home_school_points: [] };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, period_start: "2026-09-07", entries: [earlier, ...snapshot.entries], week_notes: [notesBefore, ...snapshot.week_notes!] } } }));

    const table = within(screen.getByRole("table", { name: IepPrintText.EARLIER }));
    expect(table.getByText("Needed two prompts")).toBeInTheDocument();
    // The score of a week is marked under its number, as in the table of the goal.
    expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([IepPrintText.PERIOD, "1", "2", "3", "4", "5", IepPrintText.RESPONSE_OUTCOME]);
    expect(table.getAllByRole("cell").filter((cell) => cell.textContent === IepPrintText.MARK)).toHaveLength(1);
    expect(screen.getByText("Calm at the start")).toBeInTheDocument();
    // With more than one week each part says which week each paragraph is of.
    const strengths = within(screen.getByRole("columnheader", { name: `B. ${IepPrintText.STRENGTHS}` }).closest("table")!);
    expect(strengths.getAllByRole("rowheader").map((cell) => cell.textContent)).toHaveLength(2);
  });

  it("saves the report as a PDF from the server, the sheet being the one the guardians read", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await open();

    await userEvent.click(screen.getByRole("button", { name: GuardianPrintText.DOWNLOAD_PDF }));

    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it("sets the photos of the weeks under Documentation, each in the same 4:3 frame, from the address the staff may read", async () => {
    const A = "a7a70000-0000-4000-8000-000000000001";
    const B = "a7a70000-0000-4000-8000-000000000002";
    const snapshot = reportSnapshot({ week_notes: [{ week_starting: "2026-09-14", strengths: "Warm", challenges: "Reminder", special_note: null, home_school_points: ["Practise"], photos: [{ attachment_id: A, name: "work.png" }, { attachment_id: B, name: "card.png" }] }] });
    await open(report({ current: { ...report().current, snapshot } }));

    expect(screen.getByRole("heading", { level: 2, name: `E. ${IepPrintText.DOCUMENTATION}` })).toBeInTheDocument();
    expect(screen.getAllByRole("img").map((img) => img.getAttribute("src")).filter((src) => src?.startsWith("/api/"))).toEqual([`/api/iep/attachments/${A}`, `/api/iep/attachments/${B}`]);
  });

  it("has no Documentation when the weeks have no photo", async () => {
    await open();

    expect(screen.queryByRole("heading", { name: `E. ${IepPrintText.DOCUMENTATION}` })).toBeNull();
  });
});
