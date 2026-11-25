import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportPath } from "#lib/constants/api.ts";
import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, report, reportSnapshot } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x") } }));

const { default: PrintPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/print/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const open = async (data = report()) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [iepReportPath(REPORT_ID)]: [ok(data)] });
  render(PrintPage);
  await screen.findByRole("heading", { level: 1, name: "WEEKLY IEP PROGRESS REPORT" });
};
const cellOf = (label: string) => screen.getByRole("rowheader", { name: label }).nextElementSibling!.textContent;

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("/iep/students/[id]/reports/[reportId]/print", () => {
  it("opens with a table of the facts as the paper has them: the student, the grade and class, the week and the SE teacher", async () => {
    await open();

    expect(cellOf(IepPrintText.STUDENT_NAME)).toBe("Alya Putri");
    expect(cellOf(IepPrintText.CLASS)).toBe("Grade 1 Class a");
    expect(cellOf(IepPrintText.WEEK_DATE)).toBe("Week 2, September 2026");
    expect(cellOf(IepPrintText.SE_TEACHER)).toBe("Bu Sari");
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

    const notes = within(screen.getByRole("rowheader", { name: `B. ${IepPrintText.STRENGTHS}` }).closest("table")!);
    expect(notes.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([`B. ${IepPrintText.STRENGTHS}`, `C. ${IepPrintText.CHALLENGES}`, IepPrintText.SPECIAL_NOTE, `D. ${IepPrintText.HOME_SCHOOL}`]);
    expect(notes.getByText("Warm and eager")).toBeInTheDocument();
    expect(notes.getByText("A reminder at the door")).toBeInTheDocument();
    expect(notes.getByText("Math was heavy this week")).toBeInTheDocument();
    expect(notes.getByText("Practise names at dinner")).toBeInTheDocument();
  });

  it("puts the goals under the long term goal they follow, and the signatures at the end", async () => {
    const snapshot = reportSnapshot();
    const goal = { ...snapshot.goals[0]!, short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" }, long_goal: { id: "e3c30000-0000-4000-8000-000000000001", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, goals: [goal] } } }));

    expect(screen.getByText(`${IepReportText.LONG_GOAL} 1: Area Membaca`)).toBeInTheDocument();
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
    expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([IepPrintText.PERIOD, IepPrintText.SCORE, IepPrintText.RESPONSE_OUTCOME]);
    expect(screen.getByText("Calm at the start")).toBeInTheDocument();
    // With more than one week each part says which week each paragraph is of.
    const strengths = screen.getByRole("rowheader", { name: `B. ${IepPrintText.STRENGTHS}` }).closest("tr")!.nextElementSibling!;
    expect(Array.from(strengths.querySelectorAll(".when")).map((when) => when.textContent)).toHaveLength(2);
  });

  it("prints with the print dialog", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    await open();

    await userEvent.click(screen.getByRole("button", { name: IepPrintText.PRINT }));

    expect(print).toHaveBeenCalledTimes(1);
  });

  it("sets the photos of the weeks under Documentation, each in the same 4:3 frame, from the address the staff may read", async () => {
    const A = "a7a70000-0000-4000-8000-000000000001";
    const B = "a7a70000-0000-4000-8000-000000000002";
    const snapshot = reportSnapshot({ week_notes: [{ week_starting: "2026-09-14", strengths: "Warm", challenges: "Reminder", special_note: null, home_school_points: ["Practise"], photos: [{ attachment_id: A, name: "work.png" }, { attachment_id: B, name: "card.png" }] }] });
    await open(report({ current: { ...report().current, snapshot } }));

    expect(screen.getByRole("heading", { level: 2, name: `E. ${IepPrintText.DOCUMENTATION}` })).toBeInTheDocument();
    expect(screen.getAllByRole("img").map((img) => img.getAttribute("src"))).toEqual([`/api/iep/attachments/${A}`, `/api/iep/attachments/${B}`]);
  });

  it("has no Documentation when the weeks have no photo", async () => {
    await open();

    expect(screen.queryByRole("heading", { name: `E. ${IepPrintText.DOCUMENTATION}` })).toBeNull();
  });
});
