import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReadinessPath, iepStudentsPath, IepQuery } from "#lib/constants/api.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { Route } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepGoal, iepList, iepPlanInfo, iepStudent } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: Ribbon } = await import("#lib/components/iep/IepReviewRibbon.svelte");
const { IepDesignState } = await import("#lib/stores/iep-design.svelte.ts");
const { toast } = await import("#lib/stores/toast.svelte.ts");

const QUEUE = iepStudentsPath({ [IepQuery.QUEUE]: "READY_TO_MARK", [IepQuery.PAGE]: "1", [IepQuery.SIZE]: "100" });
const OTHER = "5d2c0000-0000-4000-8000-000000000002";
const THIRD = "5d2c0000-0000-4000-8000-000000000003";
const waiting = (id: string, name: string) => iepStudent({ ready_to_mark: true, student: { id, nis: null, full_name: name }, plan: iepPlanInfo({ period_start: "2026-11-23", period_end: "2026-11-30" }) });
const READINESS = iepReadinessPath(PLAN_ID);

// `after` is the queue as the server has it once the plan was marked: the plan is no longer in it.
function open(design = iepDesign({ can_manage: true, version: 3 }), items = [waiting(IEP_STUDENT_ID, "Alya"), waiting(OTHER, "Budi"), waiting(THIRD, "Citra")], extra: Record<string, ReturnType<typeof ok>[]> = {}, after: ReturnType<typeof waiting>[] | null = null) {
  const fetch = mockApi({ [QUEUE]: after ? [ok(iepList(items)), ok(iepList(after))] : [ok(iepList(items))], ...extra });
  const student = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-23");
  student.design = design;
  student.planId = PLAN_ID;
  render(Ribbon, { student });
  return { fetch, student };
}

beforeEach(() => goto.mockClear());
afterEach(cleanup);

describe("the review of the plans that wait", () => {
  it("says where the plan is among those that wait, and goes to the next with the review kept", async () => {
    open();

    expect(await screen.findByText("Reviewing 1 of 3 waiting")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(goto).toHaveBeenCalledWith(`/iep/students/${OTHER}/plan?week=2026-11-23&review=queue`);
  });

  it("goes to the one after this plan in the queue, not to the first", async () => {
    open(iepDesign({ can_manage: true }), [waiting(OTHER, "Budi"), waiting(IEP_STUDENT_ID, "Alya"), waiting(THIRD, "Citra")]);
    await screen.findByText("Reviewing 2 of 3 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(goto).toHaveBeenCalledWith(`/iep/students/${THIRD}/plan?week=2026-11-23&review=queue`);
  });

  it("goes round to the first of the others from the last one, and has no Next when nobody else waits", async () => {
    open(iepDesign({ can_manage: true }), [waiting(OTHER, "Budi"), waiting(IEP_STUDENT_ID, "Alya")]);
    await screen.findByText("Reviewing 2 of 2 waiting");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(goto).toHaveBeenCalledWith(`/iep/students/${OTHER}/plan?week=2026-11-23&review=queue`);
    cleanup();

    open(iepDesign({ can_manage: true }), [waiting(IEP_STUDENT_ID, "Alya")]);
    await screen.findByText("Reviewing 1 of 1 waiting");
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });

  it("marks the plan ready with the version it was read at, then goes to the next that waits", async () => {
    const { fetch } = open(
      iepDesign({ can_manage: true, version: 3 }),
      [waiting(OTHER, "Budi"), waiting(IEP_STUDENT_ID, "Alya"), waiting(THIRD, "Citra")],
      { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4, can_manage: true }))] },
      [waiting(OTHER, "Budi"), waiting(THIRD, "Citra")],
    );
    await screen.findByText("Reviewing 2 of 3 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Mark Ready" }));

    // The one that comes after this plan in the queue, not the first of the others.
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/students/${THIRD}/plan?week=2026-11-23&review=queue`));
    const put = (fetch.mock.calls as [unknown, RequestInit?][]).find(([, init]) => init?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 3, readiness: "READY" });
    expect(toast.items.length).toBeGreaterThan(0);
  });

  it("goes back to the list when the plan marked was the last that waited", async () => {
    open(iepDesign({ can_manage: true, version: 3 }), [waiting(IEP_STUDENT_ID, "Alya")], { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4, can_manage: true }))] });
    await screen.findByText("Reviewing 1 of 1 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Mark Ready" }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.IEP));
  });

  it("keeps Mark Ready off while a note is open or with no active goal", async () => {
    open(iepDesign({ can_manage: true, open_note_count: 1 }));
    await screen.findByText("Reviewing 1 of 3 waiting");
    expect(screen.getByRole("button", { name: "Mark Ready" })).toBeDisabled();
    cleanup();

    open(iepDesign({ can_manage: true, goals: [] }));
    await screen.findByText("Reviewing 1 of 3 waiting");
    expect(screen.getByRole("button", { name: "Mark Ready" })).toBeDisabled();
  });

  it("opens the note of the plan with Add Note", async () => {
    const { student } = open(iepDesign({ can_manage: true, goals: [iepGoal()] }));
    await screen.findByText("Reviewing 1 of 3 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Add Note" }));

    expect(student.noting).toEqual({ goalId: null });
  });

  it("says when the plan is not among those that wait, and shows nothing to someone who does not mark plans", async () => {
    open(iepDesign({ can_manage: true }), [waiting(OTHER, "Budi")]);
    expect(await screen.findByText("This plan is not waiting to be marked ready.")).toBeInTheDocument();
    cleanup();

    open(iepDesign({ can_manage: false }));
    expect(screen.queryByRole("region", { name: "Review of plans" })).toBeNull();
    expect(within(document.body).queryByRole("button", { name: "Mark Ready" })).toBeNull();
  });
});
