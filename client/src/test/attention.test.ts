import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { AttentionKey } from "#lib/constants/attention.ts";
import { NavLabel, ShellText } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { AttentionState } from "#lib/stores/attention.svelte.ts";
import { showsDot, sourcesFor, type AttentionSource } from "#lib/utils/attention.ts";
import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
import { iepQueueCountsPath, notificationReportAttentionPath } from "#lib/constants/api.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const source = (permissions: string[], load: () => Promise<boolean | null>): AttentionSource => ({ permissions, load });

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

describe("the IEP source", () => {
  const COUNTS = { all: 3, ready_to_mark: 1, reports_to_review: 0 };

  it("says what the server says of the lists of the person, and null when it cannot tell", async () => {
    mockApi({ [iepQueueCountsPath()]: [ok({ ...COUNTS, attention: true }), ok({ ...COUNTS, ready_to_mark: 0, attention: false }), { status: 503, body: {} }] });
    const load = ATTENTION_SOURCES[AttentionKey.IEP]!.load;

    expect(await load()).toBe(true);
    expect(await load()).toBe(false);
    expect(await load()).toBeNull();
  });
});

describe("the class report notification source", () => {
  it("shows the dot for people who can read reports when any report handoff is unread", async () => {
    expect(sourcesFor([Permission.REPORT_READ], ATTENTION_SOURCES)).toContain(AttentionKey.CLASS_REPORTS);
    mockApi({ [notificationReportAttentionPath]: [ok({ reports: true }), ok({ reports: false }), { status: 503, body: {} }] });
    const load = ATTENTION_SOURCES[AttentionKey.CLASS_REPORTS]!.load;
    expect(await load()).toBe(true);
    expect(await load()).toBe(false);
    expect(await load()).toBeNull();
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
});
