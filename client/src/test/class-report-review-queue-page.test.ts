import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassReportQueueQuery, classReportQueuePath } from "#lib/constants/api.ts";
import { ClassText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: Page } = await import("../routes/(app)/class-report-review/+page.svelte");

const CLASS = "c1000000-0000-4000-8000-000000000001";
const list = (items: unknown[] = []) => ({ items, paging: { page: 1, size: 10, total: items.length, total_pages: items.length ? 1 : 0 } });
const item = { class: { id: CLASS, name: "Class 1a", grade_name: "Grade 1" }, month: "2026-11", status: "COORDINATOR_REVIEW", updated_at: "2026-11-20T03:00:00.000Z" };
const waiting = (stage: string) => classReportQueuePath({ [ClassReportQueueQuery.QUEUE]: "AWAITING", [ClassReportQueueQuery.STAGE]: stage, [ClassReportQueueQuery.PAGE]: "1", [ClassReportQueueQuery.SIZE]: "10" });

describe("the queue of class reports of a reviewer", () => {
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE] };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists the reports waiting for the coordinator, each class opening its monthly report of that month", async () => {
    mockApi({ [waiting("COORDINATOR")]: [ok(list([item]))] });
    render(Page);

    const link = await screen.findByRole("link", { name: "Class 1a" });

    expect(link).toHaveAttribute("href", `/classes/${CLASS}/monthly-report?month=2026-11`);
    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(screen.getByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Review stage" })).toBeNull();
  });

  it("opens a Mid Semester or a Semester report at its own page, by its semester, and names the kind instead of a month", async () => {
    const SEMESTER = "5e000000-0000-4000-8000-000000000001";
    mockApi({ [waiting("COORDINATOR")]: [ok(list([{ ...item, kind: "SEMESTER", semester_id: SEMESTER }, { ...item, class: { ...item.class, id: "c2000000-0000-4000-8000-000000000002", name: "Class 2b" }, kind: "MID_SEMESTER", semester_id: SEMESTER }]))] });
    render(Page);

    expect(await screen.findByRole("link", { name: "Class 1a" })).toHaveAttribute("href", `/classes/${CLASS}/semester?semester=${SEMESTER}`);
    expect(screen.getByRole("link", { name: "Class 2b" })).toHaveAttribute("href", "/classes/c2000000-0000-4000-8000-000000000002/mid-semester?semester=" + SEMESTER);
    expect(screen.getByText("Semester")).toBeInTheDocument();
    expect(screen.getByText("Mid Semester")).toBeInTheDocument();
  });

  it("says when nothing is waiting, and asks for the other lists when they are chosen", async () => {
    const sent = classReportQueuePath({ [ClassReportQueueQuery.QUEUE]: "APPROVED", [ClassReportQueueQuery.STAGE]: "COORDINATOR", [ClassReportQueueQuery.PAGE]: "1", [ClassReportQueueQuery.SIZE]: "10" });
    const fetchMock = mockApi({ [waiting("COORDINATOR")]: [ok(list())], [sent]: [ok(list())] });
    render(Page);
    expect(await screen.findByText("No report is waiting for you.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Approved" }));

    expect(await screen.findByText("No report is approved yet.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("queue=APPROVED"))).toBe(true);
  });

  it("offers the stage to choose to someone who reviews at both", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_MANAGE, Permission.REPORT_APPROVE] };
    mockApi({ [waiting("COORDINATOR")]: [ok(list())] });
    render(Page);

    expect(await screen.findByRole("button", { name: /Review stage/ })).toBeInTheDocument();
  });

  it("shows nothing to someone who reviews at no stage", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ] };
    const fetchMock = mockApi({});
    render(Page);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
