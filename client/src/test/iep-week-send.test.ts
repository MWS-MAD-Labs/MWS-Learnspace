import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekSendPath } from "#lib/constants/api.ts";
import { canSendWeek, countOf, sendStatus } from "#lib/utils/iep-week-send.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Send } = await import("#lib/components/iep/IepWeekSend.svelte");
const { confirm } = await import("#lib/stores/confirm.svelte.ts");

const A = "7f000000-0000-4000-8000-000000000001";
const P = "7f000000-0000-4000-8000-0000000000b1";
const week = "2026-12-07";
const row = (over: Record<string, unknown> = {}) => ({ student: { id: A, full_name: "Alya Putri" }, plan_id: P, goals: 2, scored: 2, written: 2, notes_ready: true, documents: 1, submitted: false, ready: true, ...over });

describe("the state of the week", () => {
  it("says ready, not ready or sent, and sends only when someone is ready", () => {
    expect(sendStatus({ ready: true, submitted: false }).label).toBe("Ready");
    expect(sendStatus({ ready: false, submitted: false }).label).toBe("Not Ready");
    expect(sendStatus({ ready: false, submitted: true }).label).toBe("Sent");
    expect(canSendWeek([{ ready: false }], false)).toBe(false);
    expect(canSendWeek([{ ready: true }], true)).toBe(false);
    expect(canSendWeek([{ ready: true }], false)).toBe(true);
    expect(countOf(1, 2)).toBe("1/2");
  });
});

describe("sending the week", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks first, sends the week and reads it again", async () => {
    const fetchMock = mockApi({
      [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row()] }), ok({ week_starting: week, items: [row({ submitted: true, ready: false })] })],
      [iepWeekSendPath()]: [{ status: 200, body: { data: { submitted: [A], skipped: [] } } }],
    });
    render(Send, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Send Week" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("Sent")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls.find(([, init]) => init?.method === "POST")![1].body))).toEqual({ week_starting: week });
  });

  it("keeps Send Week off when nobody is ready", async () => {
    mockApi({ [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row({ ready: false, scored: 0 })] })] });
    render(Send, { week });

    expect(await screen.findByRole("button", { name: "Send Week" })).toBeDisabled();
  });
});
