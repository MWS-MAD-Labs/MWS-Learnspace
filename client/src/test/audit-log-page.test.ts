import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, attendanceAuditPath } from "#lib/constants/api.ts";
import { AttendanceChangeKind, AttendanceStatus } from "#lib/constants/attendance.ts";
import { AuditText, ClassText, PaginationText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { classAttendanceRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, mockApi, ok, validClass } from "./academic-fixtures.ts";
import { attendanceAudit, auditItem } from "./attendance-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: AuditPage } = await import("../routes/(app)/audit/+page.svelte");

const TODAY = "2026-11-02";
const FROM = "2026-10-27";
// The query keeps the server contract's order, since the fake api matches the whole address.
const params = (extra: { class_id?: string; search?: string; kind?: string; page?: string } = {}) => ({
  from: FROM,
  to: TODAY,
  class_id: extra.class_id,
  search: extra.search,
  kind: extra.kind,
  page: extra.page ?? "1",
  size: "10",
});
const FIRST = attendanceAuditPath(params());
const CLASSES = { [ApiPath.CLASSES]: [ok([validClass(), validClass({ id: "7c1e0000-0000-4000-8000-000000000002", name: "Grade 1 Beta" })])] };

const auditCalls = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("/audit"));
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const chooseOption = async (label: RegExp, option: string) => {
  await userEvent.click(screen.getByRole("button", { name: label }));
  await userEvent.click(screen.getByRole("option", { name: option }));
};

describe("/audit", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts with the last seven days and shows one value per cell, with a link to that class on that day", async () => {
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())] });
    render(AuditPage);

    const link = await screen.findByRole("link", { name: "Class 1A" });

    expect(auditCalls(fetch)).toEqual([FIRST]);
    expect(link).toHaveAttribute("href", classAttendanceRoute(CLASS_ID, "2026-10-30"));
    expect(cells(bodyRows()[0]!)).toEqual(["30 Oct 2026, 10:00", "admin@millennia21.id", "Corrected", "Class 1A", "Ana", "Fri, 30 Oct 2026", "Sick", "Present", ""]);
    expect(screen.getByText("Corrected", { selector: ".badge, .badge *" })).toBeInTheDocument();
    expect(screen.getByText(/^\d+ changes?$/)).toBeInTheDocument();
  });

  it("shows a dash as From for a first submit", async () => {
    mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit([auditItem({ kind: "SUBMITTED" as never, previous: null })]))] });
    render(AuditPage);
    await screen.findByRole("table");

    expect(cells(bodyRows()[0]!)[6]).toBe(ClassText.EMPTY_VALUE);
  });

  it("keeps long notes and reasons out of the table and opens them in Details", async () => {
    const long = "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX);
    mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit([auditItem({ reason: "R".repeat(LIMITS.CORRECTION_REASON_MAX), current: { status: AttendanceStatus.SICK, minutes_late: null, notes: long } })]))] });
    render(AuditPage);
    await screen.findByRole("table");
    expect(screen.queryByText(long)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: new RegExp(AuditText.ROW_ACTIONS) }));
    await userEvent.click(screen.getByRole("menuitem", { name: AuditText.DETAILS_TITLE }));

    const dialog = screen.getByRole("dialog", { name: AuditText.DETAILS_TITLE });
    expect(within(dialog).getByText(long)).toHaveClass("long-text");
    expect(within(dialog).getByText("R".repeat(LIMITS.CORRECTION_REASON_MAX))).toHaveClass("long-text");
    expect(within(dialog).getByText("Class 1A")).toBeInTheDocument();
  });

  it("asks again with the class chosen", async () => {
    const withClass = attendanceAuditPath(params({ class_id: CLASS_ID }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [withClass]: [ok(attendanceAudit([auditItem({ student: { id: "5d2c0000-0000-4000-8000-000000000009", nis: null, full_name: "Zed" } })]))] });
    render(AuditPage);
    await screen.findByRole("table");

    await chooseOption(/^Class/, "Class 1A".replace("Class 1A", validClass().name));

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(withClass));
    expect(await screen.findByText("Zed")).toBeInTheDocument();
  });

  it("asks again with the type chosen", async () => {
    const corrected = attendanceAuditPath(params({ kind: AttendanceChangeKind.CORRECTED }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [corrected]: [ok(attendanceAudit())] });
    render(AuditPage);
    await screen.findByRole("table");

    await chooseOption(/^Type/, "Corrected");

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(corrected));
  });

  it("sends universal search only on Enter or the search icon", async () => {
    const byUser = attendanceAuditPath(params({ search: "admin" }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [byUser]: [ok(attendanceAudit())] });
    render(AuditPage);
    await screen.findByRole("table");

    await userEvent.type(screen.getByRole("searchbox", { name: AuditText.SEARCH_LABEL }), "admin");
    expect(auditCalls(fetch)).toEqual([FIRST]);
    expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: AuditText.SEARCH_SUBMIT }));

    await vi.waitFor(() => expect(auditCalls(fetch)).toEqual([FIRST, byUser]));
  });

  it("applies the user filter with Enter", async () => {
    const byUser = attendanceAuditPath(params({ search: "ana" }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [byUser]: [ok(attendanceAudit())] });
    render(AuditPage);
    await screen.findByRole("table");

    await userEvent.type(screen.getByRole("searchbox", { name: AuditText.SEARCH_LABEL }), "ana{Enter}");

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(byUser));
  });

  it("clears an applied search and reloads the unfiltered log", async () => {
    const searched = attendanceAuditPath(params({ search: "admin" }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [searched]: [ok(attendanceAudit([]))] });
    render(AuditPage);
    await screen.findByRole("table");

    await userEvent.type(screen.getByRole("searchbox", { name: AuditText.SEARCH_LABEL }), "admin{Enter}");
    await screen.findByText(AuditText.NO_ENTRIES);
    await userEvent.click(screen.getByRole("button", { name: AuditText.CLEAR_SEARCH }));

    await screen.findByRole("table");
    expect(auditCalls(fetch).at(-1)).toBe(FIRST);
  });

  it("resets every filter to the last seven days", async () => {
    const corrected = attendanceAuditPath(params({ kind: AttendanceChangeKind.CORRECTED }));
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())], [corrected]: [ok(attendanceAudit())] });
    render(AuditPage);
    await screen.findByRole("table");
    await chooseOption(/^Type/, "Corrected");
    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(corrected));

    await userEvent.click(await screen.findByRole("button", { name: AuditText.RESET }));

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(FIRST));
    expect(screen.queryByRole("button", { name: AuditText.RESET })).toBeNull();
  });

  it("goes to the next page with the same filters, and back to page one when a filter changes", async () => {
    const second = attendanceAuditPath(params({ page: "2" }));
    const fetch = mockApi({
      ...CLASSES,
      [FIRST]: [ok(attendanceAudit([auditItem()], { total: 12, total_pages: 2 }))],
      [second]: [ok(attendanceAudit([auditItem()], { page: 2, total: 12, total_pages: 2 }))],
    });
    render(AuditPage);
    await screen.findByRole("table");
    expect(screen.getByText("1 to 1 of 12")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(second));
    expect(await screen.findByText("11 to 11 of 12")).toBeInTheDocument();
  });

  it("goes back to page one when a filter changes on a later page", async () => {
    const second = attendanceAuditPath(params({ page: "2" }));
    const corrected = attendanceAuditPath(params({ kind: AttendanceChangeKind.CORRECTED }));
    const fetch = mockApi({
      ...CLASSES,
      [FIRST]: [ok(attendanceAudit([auditItem()], { total: 12, total_pages: 2 }))],
      [second]: [ok(attendanceAudit([auditItem()], { page: 2, total: 12, total_pages: 2 }))],
      [corrected]: [ok(attendanceAudit())],
    });
    render(AuditPage);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));
    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(second));
    await screen.findByText("11 to 11 of 12");

    await chooseOption(/^Type/, "Corrected");

    await vi.waitFor(() => expect(auditCalls(fetch).at(-1)).toBe(corrected));
  });

  it("says a bad range is wrong without asking the server", async () => {
    const fetch = mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit())] });
    render(AuditPage);
    await screen.findByRole("table");
    const before = auditCalls(fetch).length;

    const to = screen.getByLabelText(AuditText.TO_LABEL);
    await userEvent.clear(to);
    await userEvent.type(to, "2026-10-01");

    expect(await screen.findByText(RecapText.RANGE_ORDER)).toBeInTheDocument();
    expect(auditCalls(fetch)).toHaveLength(before);
  });

  it("says so when nothing matches", async () => {
    mockApi({ ...CLASSES, [FIRST]: [ok(attendanceAudit([], { total: 0 }))] });
    render(AuditPage);

    expect(await screen.findByText(AuditText.NO_ENTRIES)).toBeInTheDocument();
  });

  it("still works when the class list can not be loaded", async () => {
    mockApi({ [ApiPath.CLASSES]: [{ status: 500, body: {} }], [FIRST]: [ok(attendanceAudit())] });
    render(AuditPage);

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("shows no access for someone without the permission", async () => {
    mockApi({ ...CLASSES, [FIRST]: [{ status: 403, body: { errors: "Access denied" } }] });
    render(AuditPage);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
  });

  it("shows the failure state and tries again", async () => {
    mockApi({ ...CLASSES, [FIRST]: [{ status: 500, body: {} }, ok(attendanceAudit())] });
    render(AuditPage);

    await userEvent.click(await screen.findByRole("button", { name: "Try Again" }));

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("keeps the newest filter when an older answer arrives late", async () => {
    const corrected = attendanceAuditPath(params({ kind: AttendanceChangeKind.CORRECTED }));
    const pending = new Map<string, (response: Response) => void>();
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith(ApiPath.CLASSES)) return Promise.resolve(json({ data: [validClass()] }));
        return new Promise<Response>((resolve) => pending.set(url, resolve));
      }),
    );
    render(AuditPage);
    await vi.waitFor(() => expect(pending.has(FIRST)).toBe(true));

    await chooseOption(/^Type/, "Corrected");
    await vi.waitFor(() => expect(pending.has(corrected)).toBe(true));
    pending.get(corrected)!(json({ data: attendanceAudit([auditItem({ student: { id: "5d2c0000-0000-4000-8000-000000000009", nis: null, full_name: "Newest" } })]) }));
    await screen.findByText("Newest");
    pending.get(FIRST)!(json({ data: attendanceAudit() }));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.getByText("Newest")).toBeInTheDocument();
    expect(screen.queryByText("Ana")).toBeNull();
  });
});
