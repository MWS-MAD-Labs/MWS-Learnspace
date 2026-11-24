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
  await screen.findByRole("heading", { level: 1, name: /Weekly Report/ });
};

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("/iep/students/[id]/reports/[reportId]/print", () => {
  it("says whose report it is, for which days and in what state, and holds the goal with its score, strategy and outcome", async () => {
    await open();

    const facts = within(document.querySelector(".facts") as HTMLElement);
    expect(facts.getByText("Alya Putri")).toBeInTheDocument();
    expect(facts.getByText("Generated")).toBeInTheDocument();
    expect(screen.getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(screen.getByText("4 (Consistent)")).toBeInTheDocument();
    expect(screen.getByText("Picture cards")).toBeInTheDocument();
    expect(screen.getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
  });

  it("holds the notes of the week: strengths, challenges, the special note and the home points", async () => {
    await open();

    const notes = within(screen.getByRole("heading", { level: 2, name: IepReportText.WEEK_NOTES_TITLE }).parentElement!);
    expect(notes.getAllByRole("term").map((term) => term.textContent)).toEqual(["Strengths Observed This Week", "Challenges / Areas Needing Support", "Special Note", "Home-School Connection"]);
    expect(notes.getByText("Warm and eager")).toBeInTheDocument();
    expect(notes.getByText("A reminder at the door")).toBeInTheDocument();
    expect(notes.getByText("Math was heavy this week")).toBeInTheDocument();
    expect(notes.getByText("Practise names at dinner")).toBeInTheDocument();
  });

  it("puts the goals under the long term goal they follow, and the signatures at the end", async () => {
    const snapshot = reportSnapshot();
    const goal = { ...snapshot.goals[0]!, short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" }, long_goal: { id: "e3c30000-0000-4000-8000-000000000001", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, goals: [goal] } } }));

    expect(screen.getByRole("heading", { level: 2, name: /Long Term Goal 1/ })).toBeInTheDocument();
    expect(screen.getByText("Reads a text alone")).toBeInTheDocument();
    expect(screen.getByText(/from 1\.1/)).toBeInTheDocument();
    const signed = Array.from(document.querySelectorAll(".sign")).map((sign) => sign.textContent);
    expect(signed).toHaveLength(2);
    expect(signed[0]).toContain(IepPrintText.TEACHER_SIGN);
    expect(signed[1]).toContain(IepPrintText.COORDINATOR_SIGN);
  });

  it("lists the earlier weeks of a goal in a table, the newest week standing for the goal", async () => {
    const snapshot = reportSnapshot();
    const earlier = { ...snapshot.entries[0]!, entry_id: "e7a10000-0000-4000-8000-000000000002", week_starting: "2026-09-07", score: 2, response_outcome: "Needed two prompts" };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, period_start: "2026-09-07", entries: [earlier, ...snapshot.entries] } } }));

    const table = within(screen.getByRole("table"));
    expect(table.getByText("Needed two prompts")).toBeInTheDocument();
    expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([IepPrintText.PERIOD, IepPrintText.SCORE, IepPrintText.OUTCOME]);
  });

  it("prints with the print dialog", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    await open();

    await userEvent.click(screen.getByRole("button", { name: IepPrintText.PRINT }));

    expect(print).toHaveBeenCalledTimes(1);
  });
});
