import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { AttentionKey } from "#lib/constants/attention.ts";
import { NavLabel, ShellText } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { AttentionState } from "#lib/stores/attention.svelte.ts";
import { countLabel, showsDot, sourcesFor, waitingCount, workAttention, type Attention, type AttentionSource } from "#lib/utils/attention.ts";
import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
import { iepQueueCountsPath, notificationReportAttentionPath } from "#lib/constants/api.ts";
import { mockApi, ok } from "./academic-fixtures.ts";


const source = (permissions: string[], load: () => Promise<Attention | null>): AttentionSource => ({ permissions, load });

describe("who has something waiting", () => {
  it("asks a source only for the people who hold one of its permissions", () => {
    expect(sourcesFor([Permission.IEP_MANAGE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP]);
    expect(sourcesFor([Permission.IEP_APPROVE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP]);
    expect(sourcesFor([Permission.IEP_READ, Permission.IEP_WRITE], ATTENTION_SOURCES)).toEqual([AttentionKey.IEP_WORK]);
    expect(sourcesFor([Permission.IEP_READ], ATTENTION_SOURCES)).toEqual([]);
    expect(sourcesFor([Permission.USE], ATTENTION_SOURCES)).toEqual([]);
  });

  it("puts the dot on the IEP menu item only, and only while it is waiting", () => {
    const items = NAV_SECTIONS.flatMap((section) => section.items);
    expect(items.filter((item) => item.attention !== undefined).map((item) => item.label)).toEqual([NavLabel.CLASSES, NavLabel.IEP]);
    const iep = items.find((item) => item.label === NavLabel.IEP)!;
    expect(showsDot(iep, { [AttentionKey.IEP]: true })).toBe(true);
    expect(showsDot(iep, { [AttentionKey.IEP]: false })).toBe(false);
    expect(showsDot(iep, {})).toBe(false);
    expect(showsDot(items.find((item) => item.label === NavLabel.CLASSES)!, { [AttentionKey.IEP]: true })).toBe(false);
    expect(showsDot(items.find((item) => item.label === NavLabel.CLASSES)!, { [AttentionKey.CLASS_REPORTS]: true })).toBe(true);
  });
});

describe("the number on a menu item", () => {
  const iep = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.IEP)!;

  it("adds what its sources count, and leaves the dot for what waits without a number", () => {
    const look = (flags: Parameters<typeof waitingCount>[1]) => [waitingCount(iep, flags), showsDot(iep, flags)];
    expect(look({ [AttentionKey.IEP]: 2, [AttentionKey.IEP_WORK]: 1 })).toEqual([3, false]);
    expect(look({ [AttentionKey.IEP]: 2, [AttentionKey.IEP_WORK]: true })).toEqual([2, false]);
    expect(look({ [AttentionKey.IEP]: 0, [AttentionKey.IEP_WORK]: true })).toEqual([0, true]);
    expect(look({ [AttentionKey.IEP]: 0, [AttentionKey.IEP_WORK]: false, [AttentionKey.CLASS_REPORTS]: 4 })).toEqual([0, false]);
    expect([workAttention({ revisions: 2, attention: true }), workAttention({ revisions: 0, attention: true }), workAttention({ revisions: 0, attention: false })]).toEqual([2, true, false]);
    expect([countLabel(99), countLabel(100)]).toEqual(["99", "99+"]);
  });
});

describe("the IEP source", () => {
  const COUNTS = { all: 3, reports_to_review: 1 };

  it("says what the server says of the lists of the person, and null when it cannot tell", async () => {
    mockApi({ [iepQueueCountsPath()]: [ok({ ...COUNTS, waiting: 3, attention: true }), ok({ ...COUNTS, reports_to_review: 0, waiting: 0, attention: false }), { status: 503, body: {} }] });
    const load = ATTENTION_SOURCES[AttentionKey.IEP]!.load;

    expect([await load(), await load(), await load()]).toEqual([3, 0, null]);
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
    const sources = { [AttentionKey.IEP]: source([Permission.IEP_MANAGE], async () => answer) };

    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP]).toBe(true);
    answer = null;
    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP]).toBe(true);
    answer = false;
    await state.refresh([Permission.IEP_MANAGE], sources);
    expect(state.flags[AttentionKey.IEP]).toBe(false);
  });

  it("looks again right after a decision, and not outside the signed in pages", async () => {
    const state = new AttentionState();
    let answer = 2;
    const load = vi.fn(async () => answer);
    state.again();
    expect(load).not.toHaveBeenCalled();
    const stop = state.start([Permission.IEP_MANAGE], { [AttentionKey.IEP]: source([Permission.IEP_MANAGE], load) });
    await vi.waitFor(() => expect(state.flags[AttentionKey.IEP]).toBe(2));
    answer = 1;
    state.again();
    await vi.waitFor(() => expect(state.flags[AttentionKey.IEP]).toBe(1));
    stop();
    state.again();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not ask for someone who does not have the source", async () => {
    const state = new AttentionState();
    const load = vi.fn(async () => true);

    await state.refresh([Permission.IEP_WRITE], { [AttentionKey.IEP]: source([Permission.IEP_MANAGE], load) });

    expect(load).not.toHaveBeenCalled();
    expect(state.flags).toEqual({});
  });

  it("looks again every minute while the page is in view, and stops when told", async () => {
    vi.useFakeTimers();
    const state = new AttentionState();
    const load = vi.fn(async () => false);
    const stop = state.start([Permission.IEP_MANAGE], { [AttentionKey.IEP]: source([Permission.IEP_MANAGE], load) });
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
    const iep = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.IEP)!;

    attention.set(AttentionKey.IEP, false);
    const first = render(NavItemLink, { item: iep, active: false });
    expect(screen.queryByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeNull();
    first.unmount();

    attention.set(AttentionKey.IEP, true);
    render(NavItemLink, { item: iep, active: false });
    expect(screen.getByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeInTheDocument();
    attention.set(AttentionKey.IEP, false);
  });

  it("draws the number, and folded to its icon a dot with the number in the name", async () => {
    const { attention } = await import("#lib/stores/attention.svelte.ts");
    const { default: NavItemLink } = await import("#lib/components/layout/NavItemLink.svelte");
    const iep = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === NavLabel.IEP)!;
    attention.set(AttentionKey.IEP, 3);
    const open = render(NavItemLink, { item: iep, active: false });
    expect(screen.getByRole("link", { name: "IEP, 3 waiting for you" })).toHaveTextContent("3");
    expect(screen.queryByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeNull();
    open.unmount();
    render(NavItemLink, { item: iep, active: false, collapsed: true });
    expect(screen.getByRole("link", { name: "IEP, 3 waiting for you" })).not.toHaveTextContent("3");
    expect(screen.getByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeInTheDocument();
    attention.set(AttentionKey.IEP, 0);
  });
});
