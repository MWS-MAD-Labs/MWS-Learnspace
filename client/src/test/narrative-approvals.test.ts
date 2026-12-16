import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NarrativeApprovals from "#lib/components/class-narrative/NarrativeApprovals.svelte";
import { narrativesApprovePath, narrativesWaitingPath } from "#lib/constants/api.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { NarrativeApprovalsState } from "#lib/stores/narrative-approvals.svelte.ts";
import { approvalHref, approvalKey, approvalPeriod, approvalPhase } from "#lib/utils/narrative-approvals.ts";
import type { WaitingNarrative } from "#lib/validation/class-narrative.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const A = "7c1e0000-0000-4000-8000-00000000000a";
const B = "7c1e0000-0000-4000-8000-00000000000b";
const SEM = "5e000000-0000-4000-8000-000000000001";
const monthly: WaitingNarrative = { class: { id: A, name: "1A", grade_name: "Grade 1" }, kind: NarrativeKind.MONTHLY, key: "2026-11", semester_name: null, version: 4, phase: 0, phases: 1, waiting_since: "2026-12-01T03:00:00.000Z" };
const mid: WaitingNarrative = { class: { id: B, name: "2B", grade_name: "Grade 2" }, kind: NarrativeKind.MID_SEMESTER, key: SEM, semester_name: "Semester 1", version: 7, phase: 1, phases: 2, waiting_since: "2026-12-02T03:00:00.000Z" };
const posted = (fetchMock: ReturnType<typeof mockApi>) => JSON.parse(String((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")![1]!.body));

describe("the narratives waiting for a reviewer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names each by its report and phase, and opens it in the Narrative look of its tab", () => {
    expect(approvalPeriod(monthly)).toBe("Monthly · November 2026");
    expect(approvalPeriod(mid)).toBe("Mid Semester · Semester 1");
    expect(approvalPhase(monthly)).toBe("Editor");
    expect(approvalPhase(mid)).toBe("Phase 2 of 2");
    expect(approvalHref(mid)).toBe(`/classes/${B}/mid-semester?semester=${SEM}&view=narrative`);
  });

  it("approves the chosen ones together after a confirmation, and keeps one that was not with why", async () => {
    const fetchMock = mockApi({
      [narrativesWaitingPath()]: [ok({ is_reviewer: true, items: [monthly, mid] }), ok({ is_reviewer: true, items: [mid] })],
      [narrativesApprovePath()]: [ok([{ class_id: A, kind: "MONTHLY", key: "2026-11", approved: true, error: null }, { class_id: B, kind: "MID_SEMESTER", key: SEM, approved: false, error: "Every student needs a formal photo" }])],
    });
    const approvals = new NarrativeApprovalsState();
    await approvals.load();
    render(NarrativeApprovals, { approvals });

    const approve = screen.getByRole("button", { name: "Approve Selected" });
    expect(approve).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select All" }));
    expect(approvals.selected.size).toBe(2);
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await userEvent.click(approve);
    ask.mockRestore();

    expect(posted(fetchMock)).toEqual({ items: [{ class_id: A, kind: "MONTHLY", key: "2026-11", expected_version: 4 }, { class_id: B, kind: "MID_SEMESTER", key: SEM, expected_version: 7 }] });
    await vi.waitFor(() => expect(screen.queryByRole("link", { name: "1A" })).toBeNull());
    const row = screen.getByRole("link", { name: "2B" }).closest("tr")!;
    expect(within(row).getByText("Every student needs a formal photo")).toBeInTheDocument();
    expect(approvals.failures[approvalKey(mid)]).toBe("Every student needs a formal photo");
  });

  it("approves nothing when the confirmation is cancelled", async () => {
    const fetchMock = mockApi({ [narrativesWaitingPath()]: [ok({ is_reviewer: true, items: [monthly] })] });
    const approvals = new NarrativeApprovalsState();
    await approvals.load();
    render(NarrativeApprovals, { approvals });
    await userEvent.click(screen.getByRole("checkbox", { name: /Select 1A/ }));
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
    await userEvent.click(screen.getByRole("button", { name: "Approve Selected" }));
    ask.mockRestore();
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("says when nothing waits", async () => {
    mockApi({ [narrativesWaitingPath()]: [ok({ is_reviewer: true, items: [] })] });
    const approvals = new NarrativeApprovalsState();
    await approvals.load();
    render(NarrativeApprovals, { approvals });
    expect(screen.getByText("No narrative is waiting for you")).toBeInTheDocument();
  });
});
