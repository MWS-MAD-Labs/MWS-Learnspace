import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWorkPath } from "#lib/constants/api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { IepWorkText } from "#lib/constants/copy.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { showsDot, sourcesFor } from "#lib/utils/attention.ts";
import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
import { showsIepWork } from "#lib/utils/dashboard.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepPlanInfo } from "./iep-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { attention } = await import("#lib/stores/attention.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const TEACHER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const item = (over: Record<string, unknown> = {}) => ({
  student: { id: IEP_STUDENT_ID, full_name: "Alya Putri" },
  plan: iepPlanInfo({ id: PLAN_ID, month: "2026-11", week_number: 2 }),
  state: IepEvidenceState.NOT_STARTED,
  goal_count: 1,
  ...over,
});
const work = (items: ReturnType<typeof item>[], total = items.length) => ok({ items, total, attention: total > 0 });

const renderAs = (permissions: string[] = TEACHER) => {
  session.user = validMe({ permissions });
  holidays.set([]);
  return render(HomePage);
};

afterEach(() => {
  session.user = null;
  attention.flags = {};
  holidays.reset();
  vi.unstubAllGlobals();
});

describe("the weekly work of an SE teacher on the Dashboard", () => {
  it("lists the students whose evidence of this week is still to write, with their state and a link to write it", async () => {
    mockApi({ [iepWorkPath()]: [work([item(), item({ student: { id: "5d2c0000-0000-4000-8000-000000000002", full_name: "Budi" }, plan: iepPlanInfo({ id: "4e7a0000-0000-4000-8000-000000000007" }), state: IepEvidenceState.DRAFT, goal_count: 2 })])] });
    renderAs();

    const list = await screen.findByRole("list", { name: IepWorkText.LIST_LABEL });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/evidence`);
    expect(within(rows[0]!).getByText("November 2026, 1 active goal")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("Not Started")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Draft")).toBeInTheDocument();
    expect(within(rows[1]!).getByText(/2 active goals/)).toBeInTheDocument();
    expect(within(rows[0]!).getByRole("link", { name: IepWorkText.WRITE })).toBeInTheDocument();
  });

  it("says nothing is left when every week is in, and tells the menu so", async () => {
    mockApi({ [iepWorkPath()]: [work([])] });
    attention.set(AttentionKey.IEP_WORK, true);
    renderAs();

    expect(await screen.findByText(IepWorkText.EMPTY)).toBeInTheDocument();
    await vi.waitFor(() => expect(attention.flags[AttentionKey.IEP_WORK]).toBe(false));
  });

  it("tells the menu when something waits, and says how many students the list leaves out", async () => {
    mockApi({ [iepWorkPath()]: [work([item()], 130)] });
    renderAs();

    await screen.findByRole("list", { name: IepWorkText.LIST_LABEL });
    expect(attention.flags[AttentionKey.IEP_WORK]).toBe(true);
    expect(screen.getByText(`129 ${IepWorkText.MORE}`)).toBeInTheDocument();
  });

  it("shows an error with a retry that reads the list again", async () => {
    mockApi({ [iepWorkPath()]: [{ status: 503, body: {} }, work([item()])] });
    renderAs();

    await userEvent.click(await screen.findByRole("button", { name: /Try Again|Retry/i }));
    expect(await screen.findByRole("list", { name: IepWorkText.LIST_LABEL })).toBeInTheDocument();
  });

  it("is for the SE teacher only: the coordinator and a reader never ask for it", async () => {
    const fetch = mockApi({ [iepWorkPath()]: [work([item()])] });
    renderAs([Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE]);

    await Promise.resolve();
    expect(screen.queryByRole("heading", { name: IepWorkText.TITLE })).toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/api/iep/work"))).toBe(false);
    expect(showsIepWork(validMe({ permissions: [Permission.USE, Permission.IEP_READ] }))).toBe(false);
    expect(showsIepWork(validMe({ permissions: TEACHER }))).toBe(true);
  });
});

describe("the dot of the IEP menu for an SE teacher", () => {
  const iep = NAV_SECTIONS.flatMap((section) => section.items).find((entry) => entry.href === "/iep")!;

  it("shows for the work of the teacher or the lists of the coordinator, whichever waits", () => {
    expect(showsDot(iep, { [AttentionKey.IEP_WORK]: true })).toBe(true);
    expect(showsDot(iep, { [AttentionKey.IEP]: true })).toBe(true);
    expect(showsDot(iep, { [AttentionKey.IEP]: false, [AttentionKey.IEP_WORK]: false })).toBe(false);
  });

  it("asks the work only of those who write, and the lists only of those who review", () => {
    expect(sourcesFor([Permission.IEP_WRITE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP_WORK]);
    expect(sourcesFor([Permission.IEP_MANAGE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP]);
    expect(sourcesFor([Permission.IEP_READ], ATTENTION_SOURCES)).toEqual([]);
  });

  it("reads the work from the server, and says nothing when it cannot", async () => {
    mockApi({ [iepWorkPath()]: [work([item()]), { status: 503, body: {} }] });
    const load = ATTENTION_SOURCES[AttentionKey.IEP_WORK]!.load;

    expect(await load()).toBe(true);
    expect(await load()).toBeNull();
  });
});
