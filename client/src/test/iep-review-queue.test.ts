import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportQueuePath } from "#lib/constants/api.ts";
import { IepReportText, IepReviewQueueText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType, IepReviewStage } from "#lib/constants/iep.ts";
import { firstReviewStage, reviewTypeOptions } from "#lib/utils/iep-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: IepReviewQueue } = await import("#lib/components/iep/IepReviewQueue.svelte");

const BUDI = "5d2c0000-0000-4000-8000-000000000002";
const page = (items: ReturnType<typeof reportItem>[]) => ok({ items, paging: { page: 1, size: 10, total: items.length, total_pages: items.length === 0 ? 0 : 1 } });
const path = (over: Record<string, string> = {}) => iepReportQueuePath({ stage: "COORDINATOR", queue: "AWAITING", report_type: "", page: "1", size: "10", ...over });
const rows = () => within(screen.getByRole("table", { name: IepReviewQueueText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const requested = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([url]) => String(url));

afterEach(() => vi.unstubAllGlobals());

describe("the queue of reports of a reviewer", () => {
  it("opens on the reports waiting for the coordinator, with the student, the type, the period and the state of each", async () => {
    const waiting = reportItem({ status: IepReportStatus.COORDINATOR_REVIEW, student: { id: BUDI, full_name: "Budi" } });
    mockApi({ [path()]: [page([waiting])] });
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });

    await screen.findByRole("table", { name: IepReviewQueueText.CAPTION });
    expect(cells(rows()[0]!).slice(0, 4)).toEqual(["Budi", "Weekly", "14 Sept to 20 Sept 2026", "Coordinator Review"]);
    expect(within(rows()[0]!).getByRole("link")).toHaveAttribute("href", `/iep/students/${BUDI}/weekly?week=${waiting.period_start}`);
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
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });
    expect(await screen.findByText(IepReviewQueueText.EMPTY_AWAITING)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.REVISION_REQUESTED }));
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(cells(rows()[0]!)[3]).toBe("Revision Requested");
    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.APPROVED }));
    expect(await screen.findByText(IepReviewQueueText.EMPTY_APPROVED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: IepReviewQueueText.ALL }));
    expect(await screen.findByText(IepReviewQueueText.EMPTY_ALL)).toBeInTheDocument();
    expect(requested(fetch).some((url) => url.includes("queue=REVISION_REQUESTED") && url.includes("stage=COORDINATOR"))).toBe(true);
  });

  it("filters by the type of the report", async () => {
    const fetch = mockApi({ [path()]: [page([])], [path({ report_type: "MONTHLY" })]: [page([reportItem({ report_type: IepReportType.MONTHLY, plan_id: null })])] });
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });
    await screen.findByText(IepReviewQueueText.EMPTY_AWAITING);

    await userEvent.click(screen.getByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Monthly" }));

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(requested(fetch).some((url) => url.includes("report_type=MONTHLY"))).toBe(true);
  });

  it("gives the director the director queue, with no weekly type, and lets someone who holds both choose", async () => {
    const fetch = mockApi({ [path({ stage: "DIRECTOR" })]: [page([])], [path()]: [page([])] });
    render(IepReviewQueue, { stages: [IepReviewStage.DIRECTOR, IepReviewStage.COORDINATOR] });
    await screen.findByText(IepReviewQueueText.EMPTY_AWAITING);

    expect(requested(fetch).some((url) => url.includes("stage=DIRECTOR"))).toBe(true);
    expect(screen.getByRole("button", { name: new RegExp(IepReviewQueueText.STAGE_LABEL) })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) }));
    expect(screen.queryByRole("option", { name: "Weekly" })).toBeNull();
  });

  it("offers no choice of stage to someone who holds one", async () => {
    mockApi({ [path()]: [page([])] });
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });
    await screen.findByText(IepReviewQueueText.EMPTY_AWAITING);

    expect(screen.queryByRole("button", { name: new RegExp(IepReviewQueueText.STAGE_LABEL) })).toBeNull();
  });

  it("shows an error with a retry that reads the queue again", async () => {
    mockApi({ [path()]: [{ status: 503, body: {} }, page([reportItem({ status: IepReportStatus.COORDINATOR_REVIEW })])] });
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });

    await userEvent.click(await screen.findByRole("button", { name: /Try Again|Retry/i }));

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
  });
});

describe("the rules of the queue", () => {
  it("leaves the weekly type out for the director only", () => {
    expect(reviewTypeOptions(IepReviewStage.COORDINATOR).map((option) => option.value)).toContain(IepReportType.WEEKLY);
    expect(reviewTypeOptions(IepReviewStage.DIRECTOR).map((option) => option.value)).toEqual([IepReportType.MONTHLY, IepReportType.MID_SEMESTER, IepReportType.SEMESTER]);
  });

  it("opens a reviewer on the first review they hold, none for anyone else", () => {
    expect(firstReviewStage([Permission.IEP_MANAGE, Permission.IEP_APPROVE])).toBe(IepReviewStage.COORDINATOR);
    expect(firstReviewStage([Permission.IEP_APPROVE])).toBe(IepReviewStage.DIRECTOR);
    expect(firstReviewStage([Permission.IEP_READ, Permission.IEP_WRITE])).toBeNull();
  });
});

describe("the way into a report from the queue", () => {
  it("opens the page of the report from the name of the student, not from the period", async () => {
    const waiting = reportItem({ status: IepReportStatus.COORDINATOR_REVIEW, student: { id: BUDI, full_name: "Budi" } });
    mockApi({ [path()]: [page([waiting])] });
    render(IepReviewQueue, { stages: [IepReviewStage.COORDINATOR] });

    await screen.findByRole("table", { name: IepReviewQueueText.CAPTION });

    expect(screen.getByRole("link", { name: "Budi" })).toHaveAttribute("href", `/iep/students/${BUDI}/weekly?week=${waiting.period_start}`);
    expect(within(rows()[0]!).getAllByRole("link")).toHaveLength(1);
  });
});
