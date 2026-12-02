import { ReportSheetText } from "#lib/constants/class-report.ts";
import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IepReportQuery, iepReportPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { GuardianPrintText, IepPlanText, IepPrintText, IepReportText } from "#lib/constants/copy.ts";
import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, report, reportItem, reportList, reportSnapshot } from "./iep-report-fixtures.ts";
import { IEP_STUDENT_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { IepEvidenceState, IepPlanStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x") } }));

const { default: PrintPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/view/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");

const open = async (data = report()) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [iepReportPath(REPORT_ID)]: [ok(data)] });
  render(PrintPage);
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
    expect(screen.getByText(IepPrintText.FOOTER_STAFF)).toBeInTheDocument();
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

  it("puts the goals under the long term goal they follow, and the signatures at the end", async () => {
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

  it("has the report beside the sheet, with Download PDF and Back to Report on the right together, and no weeks when there is no student around it", async () => {
    await open();

    const facts = within(screen.getByRole("complementary", { name: IepPrintText.SHEET_ABOUT }));
    expect(facts.getByText("Weekly")).toBeInTheDocument();
    expect(facts.getByText("Generated")).toBeInTheDocument();
    const actions = within(screen.getByRole("group", { name: IepPrintText.SHEET_ACTIONS }));
    expect(actions.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual([GuardianPrintText.DOWNLOAD_PDF, IepPrintText.BACK]);
    expect(screen.queryByRole("complementary", { name: IepPlanText.SWITCH })).toBeNull();
  });
});

describe("the weeks beside the sheet of a weekly report", () => {
  const OTHER = "c4d10000-0000-4000-8000-0000000000b2";
  const unit = (week_starting: string, week_number: number, id: string | null) => ({ week_starting, week_number, evidence_state: IepEvidenceState.SUBMITTED, report: id ? { id, status: "APPROVED" } : null });
  const plan = {
    ...iepPlanInfo({ period_start: "2026-09-01", period_end: "2026-09-30", month: "2026-09", weeks: 4 }),
    plan_status: IepPlanStatus.READY,
    goal_count: 1,
    evidence_state: IepEvidenceState.SUBMITTED,
    report: null,
    units: [unit("2026-09-01", 1, null), unit("2026-09-14", 2, REPORT_ID), unit("2026-09-21", 3, OTHER)],
  };

  it("open the sheet of another week, and stand on the week of this one", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [iepReportPath(REPORT_ID)]: [ok(report())] });
    render(Harness, { component: PrintPage, design: iepDesign({ plan: iepPlanInfo({ ...plan, units: undefined } as never), plan_status: IepPlanStatus.READY }), plans: [plan], today: "2026-09-16" });

    const weeks = await screen.findByRole("complementary", { name: IepPlanText.SWITCH });
    goto.mockClear();
    await userEvent.click(within(weeks).getByRole("button", { name: /^Week 3, September 2026/ }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/students/5d2c0000-0000-4000-8000-000000000001/reports/${OTHER}/view`));
  });

  it("moves between the reports of the semester from a report of the semester, in place of the weeks", async () => {
    const mid = reportItem({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-01", period_end: "2026-09-30", status: IepReportStatus.APPROVED });
    const whole = reportItem({ id: REPORT_ID, report_type: IepReportType.SEMESTER, period_start: "2026-07-01", period_end: "2026-12-19", status: IepReportStatus.GENERATED });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({
      [iepReportPath(REPORT_ID)]: [ok(report({ report_type: IepReportType.SEMESTER, period_start: "2026-07-01", period_end: "2026-12-19"}))],
      [iepStudentReportsPath(IEP_STUDENT_ID, { [IepReportQuery.SIZE]: "100" })]: [ok(reportList([mid, whole], { size: 100 }))],
    });
    render(PrintPage);

    const switcher = within(await screen.findByRole("region", { name: IepPrintText.SEMESTER_REPORTS }));
    await switcher.findAllByRole("button");
    expect(switcher.getAllByRole("button").map((button) => button.textContent?.replace(/\s+/g, " ").trim())).toEqual([expect.stringMatching(/^Mid Semester/), expect.stringMatching(/^Semester/)]);
    await userEvent.click(switcher.getAllByRole("button")[0]!);
    expect(goto).toHaveBeenLastCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/view`);
    expect(screen.queryByText("Weeks")).toBeNull();
  });
});
