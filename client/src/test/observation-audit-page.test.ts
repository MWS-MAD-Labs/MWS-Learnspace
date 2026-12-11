import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observationAuditPath, ObservationAuditQuery } from "#lib/constants/api.ts";
import { ButtonLabel, ClassText, ObservationActionLabel, ObservationAuditText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ObservationAction } from "#lib/constants/observation.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { auditItem, auditOf } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: ObservationAuditPage } = await import("../routes/(app)/observation-audit/+page.svelte");

const q = ObservationAuditQuery;
// The default range is the last seven days, ending on the fixed "today" below.
const url = (extra: Partial<Record<ObservationAuditQuery, string>> = {}, from = "2026-10-28", to = "2026-11-03") =>
  observationAuditPath({ [q.FROM]: from, [q.TO]: to, ...extra, [q.PAGE]: extra[q.PAGE] ?? "1", [q.SIZE]: "10" });
const DEFAULT = url();

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const urls = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([input]) => String(input));
const chooseOption = async (label: RegExp, option: string) => {
  await userEvent.click(screen.getByRole("button", { name: label }));
  await userEvent.click(screen.getByRole("option", { name: option }));
};

describe("/observation-audit", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-03T03:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lists each entry with one value per cell, in school time", async () => {
    mockApi({
      [DEFAULT]: [
        ok(auditOf([auditItem(), auditItem({ action: ObservationAction.VIEWED, changed_by: "kepsek@millennia21.id", student: { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Budi" } })])),
      ],
    });
    render(ObservationAuditPage);

    await screen.findByRole("table");
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual([
      "When",
      "Changed By",
      "Action",
      "Student",
      "NIS",
      "Instrument",
    ]);
    expect(bodyRows().map((row) => cells(row))).toEqual([
      [expect.stringContaining("09:30"), "rina@millennia21.id", ObservationActionLabel.COMPLETED, "Alya Putri", "2400001", "FEDC Sample v1"],
      [expect.stringContaining("09:30"), "kepsek@millennia21.id", ObservationActionLabel.VIEWED, "Budi", "-", "FEDC Sample v1"],
    ]);
    expect(within(bodyRows()[0]!).getByText(ObservationActionLabel.COMPLETED)).toHaveClass("badge", "success");
    expect(screen.getByText("2 entries")).toBeInTheDocument();
  });

  it("asks for the last seven days first, without an action or a name", async () => {
    const fetch = mockApi({ [DEFAULT]: [ok(auditOf([]))] });
    render(ObservationAuditPage);

    expect(await screen.findByText(ObservationAuditText.NO_ENTRIES)).toBeInTheDocument();
    expect(urls(fetch)).toEqual([DEFAULT]);
    expect(DEFAULT).not.toContain("action=");
  });

  it("sends the chosen action and goes back to the first page", async () => {
    const second = url({ [q.PAGE]: "2" });
    const viewed = url({ [q.ACTION]: "VIEWED" });
    const fetch = mockApi({
      [DEFAULT]: [ok(auditOf([auditItem()], { total: 12, total_pages: 2 }))],
      [second]: [ok(auditOf([auditItem({ changed_by: "second@millennia21.id" })], { page: 2, total: 12, total_pages: 2 }))],
      [viewed]: [ok(auditOf([]))],
    });
    render(ObservationAuditPage);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByText("second@millennia21.id");

    await chooseOption(/Action/, ObservationActionLabel.VIEWED);

    await screen.findByText(ObservationAuditText.NO_ENTRIES);
    expect(urls(fetch).at(-1)).toBe(viewed);
  });

  it("sends the date range as chosen", async () => {
    const changed = url({}, "2026-11-01", "2026-11-03");
    const fetch = mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))], [changed]: [ok(auditOf([]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");

    await fireEvent.input(screen.getByLabelText(ObservationAuditText.FROM_LABEL), { target: { value: "2026-11-01" } });

    await screen.findByText(ObservationAuditText.NO_ENTRIES);
    expect(urls(fetch).at(-1)).toBe(changed);
  });

  it("does not ask the server for a backwards or too long range", async () => {
    const fetch = mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");

    await fireEvent.input(screen.getByLabelText(ObservationAuditText.FROM_LABEL), { target: { value: "2026-11-03" } });
    await fireEvent.input(screen.getByLabelText(ObservationAuditText.TO_LABEL), { target: { value: "2026-11-01" } });

    expect(await screen.findByText("The start date must not be after the end date")).toBeInTheDocument();
    await fireEvent.input(screen.getByLabelText(ObservationAuditText.TO_LABEL), { target: { value: "2026-11-03" } });
    await fireEvent.input(screen.getByLabelText(ObservationAuditText.FROM_LABEL), { target: { value: "2026-01-01" } });
    expect(await screen.findByText("The range can be at most 3 months")).toBeInTheDocument();
    // Only ranges the server would accept were sent.
    expect(urls(fetch).filter((sent) => sent.includes("to=2026-11-01") || sent.includes("from=2026-01-01"))).toEqual([]);
  });

  it("applies universal search with the search icon and resets everything", async () => {
    const byName = url({ [q.SEARCH]: "rina" });
    const fetch = mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))], [byName]: [ok(auditOf([]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");
    const input = screen.getByRole("searchbox", { name: ObservationAuditText.SEARCH_LABEL });
    expect(input).toHaveAttribute("maxlength", String(LIMITS.AUDIT_SEARCH_MAX));

    await userEvent.type(input, "rina");
    expect(urls(fetch)).toEqual([DEFAULT]);
    await userEvent.click(screen.getByRole("button", { name: ObservationAuditText.SEARCH_SUBMIT }));
    await screen.findByText(ObservationAuditText.NO_ENTRIES);
    expect(urls(fetch).at(-1)).toBe(byName);

    await userEvent.click(screen.getByRole("button", { name: ObservationAuditText.RESET }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(urls(fetch).at(-1)).toBe(DEFAULT);
    expect(input).toHaveValue("");
  });

  it("keeps the name to its limit even when more is pasted", async () => {
    mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");
    const input = screen.getByRole("searchbox", { name: ObservationAuditText.SEARCH_LABEL });

    await fireEvent.input(input, { target: { value: "x".repeat(LIMITS.AUDIT_SEARCH_MAX + 20) } });

    expect(input).toHaveValue("x".repeat(LIMITS.AUDIT_SEARCH_MAX));
  });

  it("trims the name before sending it", async () => {
    const byName = url({ [q.SEARCH]: "rina" });
    const fetch = mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))], [byName]: [ok(auditOf([]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");

    const input = screen.getByRole("searchbox", { name: ObservationAuditText.SEARCH_LABEL });
    await fireEvent.input(input, { target: { value: "  rina  " } });
    input.focus();
    await userEvent.keyboard("{Enter}");

    await screen.findByText(ObservationAuditText.NO_ENTRIES);
    expect(urls(fetch).at(-1)).toBe(byName);
  });

  it("drops a slow answer that arrives after a newer filter", async () => {
    const viewed = url({ [q.ACTION]: "VIEWED" });
    const slow: { resolve?: (response: Response) => void } = {};
    const reply = (items: ReturnType<typeof auditItem>[]) => new Response(JSON.stringify({ data: auditOf(items) }), { status: 200 });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        if (String(input).endsWith(viewed)) return Promise.resolve(reply([auditItem({ changed_by: "newer@millennia21.id" })]));
        return new Promise<Response>((resolve) => (slow.resolve = resolve));
      }),
    );
    render(ObservationAuditPage);
    await chooseOption(/Action/, ObservationActionLabel.VIEWED);
    expect(await screen.findByText("newer@millennia21.id")).toBeInTheDocument();

    slow.resolve?.(reply([auditItem({ changed_by: "older@millennia21.id" })]));
    await vi.waitFor(() => expect(slow.resolve).toBeDefined());
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.queryByText("older@millennia21.id")).toBeNull();
    expect(screen.getByText("newer@millennia21.id")).toBeInTheDocument();
  });

  it("shows no reset button while the filters are the defaults", async () => {
    mockApi({ [DEFAULT]: [ok(auditOf([auditItem()]))] });
    render(ObservationAuditPage);
    await screen.findByRole("table");
    expect(screen.queryByRole("button", { name: ObservationAuditText.RESET })).toBeNull();
  });

  it("shows no access when the server refuses", async () => {
    mockApi({ [DEFAULT]: [{ status: 403, body: {} }] });
    render(ObservationAuditPage);
    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
  });

  it("shows the failure state and tries again", async () => {
    mockApi({ [DEFAULT]: [{ status: 500, body: {} }, ok(auditOf([auditItem()]))] });
    render(ObservationAuditPage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
