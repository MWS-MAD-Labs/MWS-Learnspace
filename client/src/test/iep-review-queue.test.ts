import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportQueuePath } from "#lib/constants/api.ts";
import { IepReportText, IepReviewQueueText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: IepReviewQueue } = await import("#lib/components/iep/IepReviewQueue.svelte");

const BUDI = "5d2c0000-0000-4000-8000-000000000002";
const page = (items: ReturnType<typeof reportItem>[]) => ok({ items, paging: { page: 1, size: 10, total: items.length, total_pages: items.length === 0 ? 0 : 1 } });
const path = (over: Record<string, string> = {}) => iepReportQueuePath({ queue: "AWAITING", report_type: "", page: "1", size: "10", ...over });
const rows = () => within(screen.getByRole("table", { name: IepReviewQueueText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const requested = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([url]) => String(url));

afterEach(() => vi.unstubAllGlobals());

describe("the queue of reports of a reviewer", () => {
  it("opens on the reports waiting for the reviewer, with the student, the type, the period and the state of each", async () => {
    const waiting = reportItem({ status: IepReportStatus.EDITOR_REVIEW, student: { id: BUDI, full_name: "Budi" } });
    mockApi({ [path()]: [page([waiting])] });
    render(IepReviewQueue);

    await screen.findByRole("table", { name: IepReviewQueueText.CAPTION });
    expect(cells(rows()[0]!).slice(0, 4)).toEqual(["Budi", "Weekly", "14 Sept to 20 Sept 2026", "In Review"]);
    expect(within(rows()[0]!).getByRole("link")).toHaveAttribute("href", `/iep/narrative/${waiting.id}`);
    expect(screen.getAllByRole("radio").slice(0, 4).map((radio) => radio.closest("label")?.textContent?.trim())).toEqual([IepReviewQueueText.AWAITING, IepReviewQueueText.REVISION_REQUESTED, IepReviewQueueText.APPROVED, IepReviewQueueText.ALL]);
    expect(screen.getByRole("radio", { name: IepReviewQueueText.AWAITING })).toBeChecked();
  });

  it("asks the server for the list that was chosen, each with its own empty words", async () => {
    const fetch = mockApi({
      [path()]: [page([])],
      [path({ queue: "REVISION_REQUESTED" })]: [page([reportItem({ status: IepReportStatus.REVISION_REQUESTED })])],
      [path({ queue: "APPROVED" })]: [page([])],
      [path({ queue: "ALL" })]: [page([])],
    });
    render(IepReviewQueue);
    expect(await screen.findByText(IepReviewQueueText.EMPTY_AWAITING)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.REVISION_REQUESTED }));
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(cells(rows()[0]!)[3]).toBe("Revision Requested");
    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.APPROVED }));
    expect(await screen.findByText(IepReviewQueueText.EMPTY_APPROVED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.ALL }));
    expect(await screen.findByText(IepReviewQueueText.EMPTY_ALL)).toBeInTheDocument();
    expect(requested(fetch).some((url) => url.includes("queue=REVISION_REQUESTED"))).toBe(true);
  });

  it("filters by the type of the report", async () => {
    const fetch = mockApi({ [path()]: [page([])], [path({ report_type: "MONTHLY" })]: [page([reportItem({ report_type: IepReportType.MONTHLY, plan_id: null })])] });
    render(IepReviewQueue);
    await screen.findByText(IepReviewQueueText.EMPTY_AWAITING);

    await userEvent.click(screen.getByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Monthly" }));

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(requested(fetch).some((url) => url.includes("report_type=MONTHLY"))).toBe(true);
  });

  it("shows an error with a retry that reads the queue again", async () => {
    mockApi({ [path()]: [{ status: 503, body: {} }, page([reportItem({ status: IepReportStatus.EDITOR_REVIEW })])] });
    render(IepReviewQueue);

    await userEvent.click(await screen.findByRole("button", { name: /Try Again|Retry/i }));

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
  });
});

describe("the way into a report from the queue", () => {
  it("opens the narrative of the report from the name of the student, not from the period", async () => {
    const waiting = reportItem({ status: IepReportStatus.EDITOR_REVIEW, student: { id: BUDI, full_name: "Budi" } });
    mockApi({ [path()]: [page([waiting])] });
    render(IepReviewQueue);

    await screen.findByRole("table", { name: IepReviewQueueText.CAPTION });

    expect(screen.getByRole("link", { name: "Budi" })).toHaveAttribute("href", `/iep/narrative/${waiting.id}`);
    expect(within(rows()[0]!).getAllByRole("link")).toHaveLength(1);
  });
});
