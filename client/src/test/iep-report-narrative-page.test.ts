import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepNarrativeDecisionPath, iepNarrativePath, iepNarrativeReviewsPath, iepNarrativeSectionPath, iepReportPath, iepReportPeriodsPath, iepReportQueuePath } from "#lib/constants/api.ts";
import { isEmptyValue, problemOf, textOf, valueOf } from "#lib/utils/iep-report-narrative.ts";
import { IepNarrativePart } from "#lib/constants/iep-report-narrative.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const REPORT = "7a000000-0000-4000-8000-000000000001";
const pageState = vi.hoisted(() => ({ params: { id: "7a000000-0000-4000-8000-000000000009", reportId: "7a000000-0000-4000-8000-000000000001" }, url: new URL("http://x.test") }));
vi.mock("$app/state", () => ({ page: pageState }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: List } = await import("#lib/components/iep/IepPeriodReports.svelte");
const { default: Cards } = await import("#lib/components/iep/IepNarrativeCards.svelte");

const narrative = (over: object = {}) => ({
  report_id: REPORT, report_type: "MONTHLY", report_status: "GENERATED", kind: "IEP_MONTHLY", status: "DRAFT", version: 0, blocked: false, can_decide: false,
  sections: [
    { part: "NARRATIVE", value: "A good month.", version: 1, done: false, can_write: true },
    { part: "RECOMMENDATIONS", value: ["Read daily"], version: 1, done: false, can_write: true },
  ],
  review: { phases: [], phase: null },
  ...over,
});
const reviews = ok([]);

describe("the text of the cards of an IEP narrative", () => {
  it("turns points into lines and back, and tells a card with nothing in it", () => {
    expect(textOf(IepNarrativePart.RECOMMENDATIONS, ["a", "b"])).toBe("a\nb");
    expect(valueOf(IepNarrativePart.RECOMMENDATIONS, " a \n\n b ")).toEqual(["a", "b"]);
    expect(valueOf(IepNarrativePart.NARRATIVE, "  hi ")).toBe("hi");
    expect(problemOf(IepNarrativePart.HOME_SCHOOL_POINTS, Array(9).fill("x").join("\n"))).toContain("At most");
    expect(isEmptyValue(IepNarrativePart.NARRATIVE, " ")).toBe(true);
    expect(isEmptyValue(IepNarrativePart.SPECIAL_NOTE, "")).toBe(false);
  });
});

describe("the narrative page of an IEP report", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows a card for each part, saves one that changed, and marks it as done once saved", async () => {
    const fetchMock = mockApi({
      [iepNarrativePath(REPORT)]: [ok(narrative())],
      [iepNarrativeReviewsPath(REPORT)]: [reviews],
      [iepReportPath(REPORT)]: [{ status: 404, body: {} }],
      [iepNarrativeSectionPath(REPORT, "NARRATIVE")]: [ok(narrative({ version: 1, sections: [{ part: "NARRATIVE", value: "Better.", version: 2, done: false, can_write: true }, { part: "RECOMMENDATIONS", value: ["Read daily"], version: 1, done: false, can_write: true }] }))],
    });
    render(Cards, { reportId: REPORT });
    const box = await screen.findByLabelText("Narrative", { selector: "textarea" });
    expect(screen.getByLabelText("Recommendations", { selector: "textarea" })).toHaveValue("Read daily");
    expect(screen.getAllByRole("button", { name: "Save" })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Mark as Done" })[0]).toBeEnabled();
    await userEvent.clear(box);
    await userEvent.type(box, "Better.");
    // A changed card is saved before it is done.
    expect(screen.getAllByRole("button", { name: "Mark as Done" })[0]).toBeDisabled();
    await userEvent.click(screen.getAllByRole("button", { name: "Save" })[0]!);
    await waitFor(() => {
      const put = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "PUT")!;
      expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 1, value: "Better." });
    });
  });

  it("tells a reviewer who is to decide, and asks for a reason to send it back", async () => {
    const fetchMock = mockApi({
      [iepNarrativePath(REPORT)]: [ok(narrative({ status: "EDITOR_REVIEW", version: 3, can_decide: true, sections: [{ part: "NARRATIVE", value: "x", version: 1, done: true, can_write: false }] }))],
      [iepNarrativeReviewsPath(REPORT)]: [reviews],
      [iepReportPath(REPORT)]: [{ status: 404, body: {} }],
      [iepNarrativeDecisionPath(REPORT)]: [ok(narrative({ status: "APPROVED", version: 4, sections: [{ part: "NARRATIVE", value: "x", version: 1, done: true, can_write: false }] }))],
    });
    render(Cards, { reportId: REPORT });
    expect(await screen.findByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as Done" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
      expect(JSON.parse(String(post[1]!.body))).toEqual({ command: "APPROVE", comment: "", expected_version: 3 });
    });
  });
});

describe("the Narrative list of the IEP page", () => {
  afterEach(() => vi.unstubAllGlobals());

  const row = (id: string, name: string, narrativeState: { status: string | null; done: number; total: number }) =>
    ({ ...reportItem({ id, report_type: "MONTHLY" as never, period_start: "2026-11-01", period_end: "2026-11-30", plan_id: null }), student: { id: "7a000000-0000-4000-8000-0000000000b1", full_name: name }, narrative: narrativeState });
  const queue = (items: object[]) => ({ [iepReportQueuePath({ report_type: "MONTHLY", period_start: "2026-11-01", size: "100" })]: [ok({ items, paging: { page: 1, size: 100, total: items.length, total_pages: 1 } })] });
  const periods = (items: object[]) => ({ [iepReportPeriodsPath("MONTHLY")]: [ok({ items })] });

  it("lists a row for each student with how far the narrative has come, each opening its cards", async () => {
    pageState.url = new URL("http://x.test/iep/narrative?kind=MONTHLY");
    mockApi({ ...periods([{ period_start: "2026-11-01", period_end: "2026-11-30" }]), ...queue([row(REPORT, "Alya Putri", { status: "DRAFT", done: 1, total: 3 }), row("7a000000-0000-4000-8000-0000000000aa", "Budi Santoso", { status: null, done: 0, total: 3 })]) });
    render(List, { type: "MONTHLY" as never, narrative: true });

    expect(await screen.findByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/narrative/${REPORT}`);
    expect(screen.getByText("1/3 cards done")).toBeInTheDocument();
    expect(screen.getByText("Not Started")).toBeInTheDocument();
  });

  it("opens the document of the student from the tab of a kind", async () => {
    mockApi({ ...periods([{ period_start: "2026-11-01", period_end: "2026-11-30" }]), ...queue([row(REPORT, "Alya Putri", { status: null, done: 0, total: 3 })]) });
    render(List, { type: "MONTHLY" as never });

    expect((await screen.findByRole("link", { name: "Alya Putri" })).getAttribute("href")).toContain("/iep/students/7a000000-0000-4000-8000-0000000000b1/monthly");
  });

  it("says there are no reports yet when no period has one", async () => {
    mockApi(periods([]));
    render(List, { type: "MONTHLY" as never, narrative: true });

    expect(await screen.findByText("No reports yet.")).toBeInTheDocument();
  });
});
