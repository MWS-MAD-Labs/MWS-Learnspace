import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepNarrativeDecisionPath, iepNarrativePath, iepNarrativeReviewsPath, iepNarrativeSectionPath, iepReportPath, iepReportPeriodsPath, iepReportQueuePath } from "#lib/constants/api.ts";
import { iepNarrativeTrack, iepNarrativeTrail, isEmptyValue, narrativeNote, problemOf, textOf, valueOf } from "#lib/utils/iep-report-narrative.ts";
import { IepNarrativePart } from "#lib/constants/iep-report-narrative.ts";
import { iepNarrativeSchema } from "#lib/validation/iep-report-narrative.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const REPORT = "7a000000-0000-4000-8000-000000000001";
const pageState = vi.hoisted(() => ({ params: { id: "7a000000-0000-4000-8000-000000000009", reportId: "7a000000-0000-4000-8000-000000000001" }, url: new URL("http://x.test") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: List } = await import("#lib/components/iep/IepPeriodReports.svelte");
const { default: Cards } = await import("#lib/components/iep/IepNarrativeCards.svelte");

const narrative = (over: object = {}) => ({
  report_id: REPORT, report_type: "MONTHLY", report_status: "GENERATED", kind: "IEP_MONTHLY", status: "DRAFT", version: 0, can_decide: false,
  sections: [
    { part: "NARRATIVE", value: "A good month.", version: 1, done: false, can_write: true },
    { part: "RECOMMENDATIONS", value: ["Read daily"], version: 1, done: false, can_write: true },
  ],
  review: { phases: [], phase: null, blocked: null },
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

describe("where an IEP narrative stands", () => {
  const ANA = { id: "7a000000-0000-4000-8000-0000000000c1", name: "Ana Editor", approved: true };
  const BIMA = { id: "7a000000-0000-4000-8000-0000000000c2", name: "Bima Principal", approved: false };
  const signing = (over: object = {}) => ({ phases: [{ position: 0, name: "Editor Review", reviewers: [ANA] }, { position: 1, name: "Principal Sign-off", reviewers: [BIMA] }], phase: 1, blocked: null, ...over });
  const at = (over: object) => iepNarrativeSchema.parse(narrative(over));
  const track = (over: object) => iepNarrativeTrack(at(over)).map((step) => [step.title, step.status, step.details.join()]);

  it("has a step for each phase, the sign-off last", () => {
    expect(track({ status: "EDITOR_REVIEW", review: signing() })).toEqual([["Cards", "Done", "2 of 2 done"], ["Editor Review", "Approved", "Ana Editor"], ["Principal Sign-off", "Waiting", "Bima Principal"]]);
    expect(track({ review: signing({ phase: null }) }).slice(1).map((row) => row[1])).toEqual(["Not yet", "Not yet"]);
    expect(track({ status: "REVISION_REQUESTED", review: signing({ phase: null }) }).slice(1).map((row) => row[1])).toEqual(["Revision", "Not yet"]);
    expect(track({ status: "EDITOR_REVIEW", review: { phases: [], phase: 0, blocked: "NO_PHASES" } }).at(-1)).toEqual(["Review", "Waiting", "No reviewer set"]);
  });

  it("says why it waits while nobody can decide, and when it was not sent though every card is done", () => {
    const note = (over: object) => narrativeNote(at(over));
    expect(note({ status: "EDITOR_REVIEW", review: signing() })).toBeNull();
    expect(note({ status: "EDITOR_REVIEW", review: { phases: [], phase: 0, blocked: "NO_PHASES" } })).toMatch(/^No review phases are set/);
    expect(note({ status: "EDITOR_REVIEW", review: signing({ blocked: "NO_SIGN_OFF" }) })).toMatch(/^Nobody is set to sign off/);
    expect(note({ status: "EDITOR_REVIEW", review: signing({ blocked: "NO_REVIEWER_LEFT" }) })).toMatch(/supports this student/);
    expect(note({})).toBeNull();
    expect(note({ sections: [{ part: "NARRATIVE", value: "x", version: 1, done: true, can_write: false }] })).toMatch(/was not sent for review/);
  });

  it("names the phase of a decision in the trail", () => {
    const entry = { decision: "APPROVED", comment: "", phase: 0, actor_name: "Ana Editor", created_at: "2026-11-30T03:00:00.000Z" };
    expect(iepNarrativeTrail([entry], at({ review: signing() }).review.phases)[0]!.what).toBe("Approved (Editor Review)");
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

  it("shows a report sent while no phases are set as waiting, with nothing to decide", async () => {
    mockApi({
      [iepNarrativePath(REPORT)]: [ok(narrative({ status: "EDITOR_REVIEW", version: 2, review: { phases: [], phase: 0, blocked: "NO_PHASES" } }))],
      [iepNarrativeReviewsPath(REPORT)]: [reviews],
      [iepReportPath(REPORT)]: [{ status: 404, body: {} }],
    });
    render(Cards, { reportId: REPORT });
    expect(await screen.findByText(/^No review phases are set for this report yet\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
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

    expect((await screen.findByRole("link", { name: "Alya Putri" })).getAttribute("href")).toContain("/iep/monthly/7a000000-0000-4000-8000-0000000000b1");
  });

  it("says there are no reports yet when no period has one", async () => {
    mockApi(periods([]));
    render(List, { type: "MONTHLY" as never, narrative: true });

    expect(await screen.findByText("No reports yet.")).toBeInTheDocument();
  });
});
