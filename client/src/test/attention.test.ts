import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { AttentionKey } from "#lib/constants/attention.ts";
import { NavLabel, ShellText } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { AttentionState } from "#lib/stores/attention.svelte.ts";
import { countLabel, showsDot, sourcesFor, waitingCount, type Attention, type AttentionSource } from "#lib/utils/attention.ts";
import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
import { iepReportWaitingPath, iepWorkPath, notificationReportAttentionPath } from "#lib/constants/api.ts";
import { mockApi, ok } from "./academic-fixtures.ts";


const source = (permissions: string[], load: () => Promise<Attention | null>): AttentionSource => ({ permissions, load });

describe("who has something waiting", () => {
  it("asks a source only for the people who hold one of its permissions", () => {
    expect(sourcesFor([Permission.IEP_MANAGE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP_REPORTS]);
    expect(sourcesFor([Permission.IEP_APPROVE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP_REPORTS]);
    expect(sourcesFor([Permission.IEP_READ, Permission.IEP_WRITE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP_REPORTS, AttentionKey.IEP_WORK]);
    expect(sourcesFor([Permission.IEP_READ], ATTENTION_SOURCES)).toEqual([]);
    expect(sourcesFor([Permission.USE], ATTENTION_SOURCES)).toEqual([]);
  });

  it("puts what waits of the reports on Reports, and the weeks still to write on IEP", () => {
    const items = NAV_SECTIONS.flatMap((section) => section.items);
    expect(items.filter((item) => item.attention !== undefined).map((item) => item.label)).toEqual([NavLabel.REPORTS, NavLabel.IEP]);
    const [reports, iep] = [NavLabel.REPORTS, NavLabel.IEP].map((label) => items.find((item) => item.label === label)!);
    expect(showsDot(iep!, { [AttentionKey.IEP_WORK]: true })).toBe(true);
    expect(showsDot(iep!, { [AttentionKey.IEP_WORK]: false, [AttentionKey.IEP_REPORTS]: true })).toBe(false);
    expect(showsDot(iep!, {})).toBe(false);
    expect(showsDot(reports!, { [AttentionKey.IEP_WORK]: true })).toBe(false);
  });
});

describe("the number on a menu item", () => {
  const reports = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.REPORTS)!;

  it("adds the reports of the classes and of the IEP, and leaves the dot for what waits without a number", () => {
    const look = (flags: Parameters<typeof waitingCount>[1]) => [waitingCount(reports, flags), showsDot(reports, flags)];
    expect(look({ [AttentionKey.CLASS_REPORTS]: 2, [AttentionKey.IEP_REPORTS]: 1 })).toEqual([3, false]);
    expect(look({ [AttentionKey.CLASS_REPORTS]: 2, [AttentionKey.IEP_REPORTS]: true })).toEqual([2, false]);
    expect(look({ [AttentionKey.CLASS_REPORTS]: 0, [AttentionKey.IEP_REPORTS]: true })).toEqual([0, true]);
    expect(look({ [AttentionKey.CLASS_REPORTS]: 0, [AttentionKey.IEP_WORK]: true })).toEqual([0, false]);
    expect([countLabel(99), countLabel(100)]).toEqual(["99", "99+"]);
  });
});

describe("the IEP sources", () => {
  it("counts the list of what waits, and null when it cannot tell", async () => {
    const waiting = (n: number) => ({ id: `6b1a0000-0000-4000-8000-00000000000${n}`, student: { id: `6b1a0000-0000-4000-8000-00000000001${n}`, full_name: "Alya Putri" }, kind: "IEP_MONTHLY", month: "2026-12", period_start: "2026-12-01", week: null, semester: null, act: "REVIEW", phase_name: "Editor Review", points: 0, since: null });
    mockApi({ [iepReportWaitingPath]: [ok([waiting(1), waiting(2)]), ok([]), { status: 503, body: {} }], [iepWorkPath()]: [ok({ items: [], total: 0, attention: true })] });
    const load = ATTENTION_SOURCES[AttentionKey.IEP_REPORTS]!.load;

    expect([await load(), await load(), await load()]).toEqual([2, 0, null]);
    expect(await ATTENTION_SOURCES[AttentionKey.IEP_WORK]!.load()).toBe(true);
  });
});

describe("the class report notification source", () => {
  it("counts the reports that wait for people who can read reports", async () => {
    expect(sourcesFor([Permission.REPORT_READ], ATTENTION_SOURCES)).toContain(AttentionKey.CLASS_REPORTS);
    mockApi({ [notificationReportAttentionPath]: [ok({ reports: 2 }), ok({ reports: 0 }), { status: 503, body: {} }] });
    const load = ATTENTION_SOURCES[AttentionKey.CLASS_REPORTS]!.load;
    expect([await load(), await load(), await load()]).toEqual([2, 0, null]);
  });
});

describe("the state of the dots", () => {
  it("sets a flag from what a source says, and keeps the last look when a source cannot tell", async () => {
    const state = new AttentionState();
    let answer: boolean | null = true;
    const sources = { [AttentionKey.IEP_REPORTS]: source([Permission.IEP_MANAGE], async () => answer) };

    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP_REPORTS]).toBe(true);
    answer = null;
    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP_REPORTS]).toBe(true);
    answer = false;
    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP_REPORTS]).toBe(false);
  });

  it("looks again right after a decision, and not outside the signed in pages", async () => {
    const state = new AttentionState();
    let answer = 2;
    const load = vi.fn(async () => answer);
    state.again();
    expect(load).not.toHaveBeenCalled();
    const stop = state.start([Permission.IEP_MANAGE], { [AttentionKey.IEP_REPORTS]: source([Permission.IEP_MANAGE], load) });
    await vi.waitFor(() => expect(state.flags[AttentionKey.IEP_REPORTS]).toBe(2));
    answer = 1;
    state.again();
    await vi.waitFor(() => expect(state.flags[AttentionKey.IEP_REPORTS]).toBe(1));
    stop();
    state.again();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not ask for someone who does not have the source", async () => {
    const state = new AttentionState();
    const load = vi.fn(async () => true);

    await state.refresh([Permission.IEP_WRITE], { [AttentionKey.IEP_REPORTS]: source([Permission.IEP_MANAGE], load) });

    expect(load).not.toHaveBeenCalled();
    expect(state.flags).toEqual({});
  });

  it("looks again every minute while the page is in view, and stops when told", async () => {
    vi.useFakeTimers();
    const state = new AttentionState();
    const load = vi.fn(async () => false);
    const stop = state.start([Permission.IEP_MANAGE], { [AttentionKey.IEP_REPORTS]: source([Permission.IEP_MANAGE], load) });
    expect(load).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(load).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

describe("the dot on a menu item", () => {
  it("is drawn by the menu item and named for a screen reader", async () => {
    const { attention } = await import("#lib/stores/attention.svelte.ts");
    const { default: NavItemLink } = await import("#lib/components/layout/NavItemLink.svelte");
    const reports = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.REPORTS)!;

    attention.set(AttentionKey.IEP_REPORTS, false);
    const first = render(NavItemLink, { item: reports, active: false });
    expect(screen.queryByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeNull();
    first.unmount();

    attention.set(AttentionKey.IEP_REPORTS, true);
    render(NavItemLink, { item: reports, active: false });
    expect(screen.getByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeInTheDocument();
    attention.set(AttentionKey.IEP_REPORTS, false);
  });

  it("draws the number, and folded to its icon a dot with the number in the name", async () => {
    const { attention } = await import("#lib/stores/attention.svelte.ts");
    const { default: NavItemLink } = await import("#lib/components/layout/NavItemLink.svelte");
    const reports = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.REPORTS)!;
    attention.set(AttentionKey.IEP_REPORTS, 3);
    const open = render(NavItemLink, { item: reports, active: false });
    expect(screen.getByRole("link", { name: "Reports, 3 waiting for you" })).toHaveTextContent("3");
    expect(screen.queryByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeNull();
    open.unmount();
    render(NavItemLink, { item: reports, active: false, collapsed: true });
    expect(screen.getByRole("link", { name: "Reports, 3 waiting for you" })).not.toHaveTextContent("3");
    expect(screen.getByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeInTheDocument();
    attention.set(AttentionKey.IEP_REPORTS, 0);
  });
});
