import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepNotesPath, iepPlanReadPath, iepReadinessPath, iepStudentPath, iepStudentPlansPath, iepStudentsPath, IepQuery } from "#lib/constants/api.ts";
import { IepNoteText, IepReviewText, IepStepText, IepText } from "#lib/constants/copy.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IEP_STUDENTS_TAB, Route } from "#lib/constants/routes.ts";
import { mockApi as baseMockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepGoal, iepList, iepPlanInfo, iepStudent } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep/review/x") } }));

const { default: ReviewPage } = await import("../routes/(app)/iep/review/[id]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { toast } = await import("#lib/stores/toast.svelte.ts");
const { confirm } = await import("#lib/stores/confirm.svelte.ts");

const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const QUEUE = iepStudentsPath({ [IepQuery.QUEUE]: "READY_TO_MARK", [IepQuery.PAGE]: "1", [IepQuery.SIZE]: "100" });
const DESIGN = iepStudentPath(IEP_STUDENT_ID);
const PLANS = iepStudentPlansPath(IEP_STUDENT_ID);
const READINESS = iepReadinessPath(PLAN_ID);
const OTHER = "5d2c0000-0000-4000-8000-000000000002";
const THIRD = "5d2c0000-0000-4000-8000-000000000003";
const waiting = (id: string, name: string) => iepStudent({ ready_to_mark: true, student: { id, nis: null, full_name: name }, plan: iepPlanInfo({ period_start: "2026-11-23", period_end: "2026-11-30" }) });

// `after` is the queue as the server has it once the plan was marked: the plan is no longer in it.
function open(design = iepDesign({ can_manage: true, version: 3 }), items = [waiting(IEP_STUDENT_ID, "Alya"), waiting(OTHER, "Budi"), waiting(THIRD, "Citra")], extra: Record<string, ReturnType<typeof ok>[]> = {}, after: ReturnType<typeof waiting>[] | null = null, permissions = MANAGER) {
  session.user = validMe({ permissions });
  const fetch = baseMockApi({
    [PLANS]: Array(6).fill(ok({ items: [] })),
    [DESIGN]: [ok(design)],
    [iepPlanReadPath(PLAN_ID)]: [ok(design)],
    [QUEUE]: after ? [ok(iepList(items)), ok(iepList(after))] : [ok(iepList(items))],
    ...extra,
  });
  render(ReviewPage);
  return fetch;
}

beforeEach(() => {
  goto.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-23T03:00:00Z"));
});
afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.useRealTimers();
});

describe("/iep/review/[id]", () => {
  it("is a page of its own: where the plan is among those that wait, and a way back to the list", async () => {
    open();

    expect(await screen.findByText("1 of 3 waiting")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepReviewText.BACK_TO_LIST })).toHaveAttribute("href", IEP_STUDENTS_TAB);
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("goes to the one after this plan in the queue, with the one before it kept, and has none to go to where nobody is before or after", async () => {
    open(iepDesign({ can_manage: true }), [waiting(OTHER, "Budi"), waiting(IEP_STUDENT_ID, "Alya"), waiting(THIRD, "Citra")]);
    await screen.findByText("2 of 3 waiting");

    await userEvent.click(await screen.findByRole("button", { name: IepReviewText.NEXT }));
    expect(goto).toHaveBeenLastCalledWith(`/iep/review/${THIRD}?week=2026-11-23`);
    await userEvent.click(screen.getByRole("button", { name: IepReviewText.PREVIOUS }));
    expect(goto).toHaveBeenLastCalledWith(`/iep/review/${OTHER}?week=2026-11-23`);
    cleanup();

    open(iepDesign({ can_manage: true }), [waiting(IEP_STUDENT_ID, "Alya")]);
    await screen.findByText("1 of 1 waiting");
    expect(await screen.findByRole("button", { name: IepReviewText.PREVIOUS })).toBeDisabled();
    expect(screen.getByRole("button", { name: IepReviewText.NEXT })).toBeDisabled();
  });

  it("marks the plan ready with the version it was read at, then goes to the next that waits", async () => {
    const fetch = open(
      iepDesign({ can_manage: true, version: 3 }),
      [waiting(OTHER, "Budi"), waiting(IEP_STUDENT_ID, "Alya"), waiting(THIRD, "Citra")],
      { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4, can_manage: true }))] },
      [waiting(OTHER, "Budi"), waiting(THIRD, "Citra")],
    );
    await screen.findByText("2 of 3 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Mark Ready" }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/review/${THIRD}?week=2026-11-23`));
    const put = (fetch.mock.calls as [unknown, RequestInit?][]).find(([, init]) => init?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 3, readiness: "READY" });
  });

  it("goes back to the list when the plan marked was the last that waited", async () => {
    open(iepDesign({ can_manage: true, version: 3 }), [waiting(IEP_STUDENT_ID, "Alya")], { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4, can_manage: true }))] });
    await screen.findByText("1 of 1 waiting");

    await userEvent.click(screen.getByRole("button", { name: "Mark Ready" }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(IEP_STUDENTS_TAB));
  });

  it("keeps Mark Ready off and says why: no goal, no one responsible for it, or a note left open, and sends nothing", async () => {
    const why = [
      [iepDesign({ can_manage: true, plan_status: IepPlanStatus.DRAFT, goals: [] }), IepStepText.ADD_GOAL],
      [iepDesign({ can_manage: true, can_write: false, plan_status: IepPlanStatus.DRAFT, open_note_count: 1, goals: [iepGoal()] }), IepStepText.WAIT_FOR_NOTES],
    ] as const;
    for (const [design, message] of why) {
      const fetch = open(design);
      await screen.findByText("1 of 3 waiting");
      expect(screen.getByRole("button", { name: "Mark Ready" })).toBeDisabled();
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect((fetch.mock.calls as [unknown, RequestInit?][]).filter(([, init]) => init?.method === "PUT")).toHaveLength(0);
      cleanup();
    }
  });

  it("takes a ready plan back to a draft, and opens the note of the plan with Add Note", async () => {
    open(iepDesign({ can_manage: true, plan_status: IepPlanStatus.READY, goals: [iepGoal()] }));
    await screen.findByText("1 of 3 waiting");

    expect(screen.queryByRole("button", { name: "Mark Ready" })).toBeNull();
    expect(screen.getByRole("button", { name: "Back to Draft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepReviewText.ADD_NOTE })).toBeInTheDocument();
  });

  it("sends a note on the whole plan from Add Note, and shows the plan that comes back", async () => {
    const fetch = open(iepDesign({ can_manage: true, can_write: false, version: 3 }), undefined, { [iepNotesPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ can_manage: true, can_write: false, open_note_count: 1, notes: [{ id: "9b1e0000-0000-4000-8000-000000000002", goal_id: null, text: "Add a goal about turn taking", author: "coordinator@millennia21.id", created_at: "2026-11-23T02:00:00.000Z", resolved_at: null }] }) } }] });
    await screen.findByText("1 of 3 waiting");

    await userEvent.click(screen.getByRole("button", { name: IepReviewText.ADD_NOTE }));
    const dialog = screen.getByRole("dialog", { name: IepNoteText.TITLE });
    await fireEvent.input(within(dialog).getByLabelText(IepNoteText.LABEL), { target: { value: "Add a goal about turn taking" } });
    await userEvent.click(within(dialog).getByRole("button", { name: IepNoteText.SAVE }));

    await vi.waitFor(() => expect((fetch.mock.calls as [unknown, RequestInit?][]).filter(([, init]) => init?.method === "POST")).toHaveLength(1));
    const post = (fetch.mock.calls as [unknown, RequestInit?][]).find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ goal_id: null, text: "Add a goal about turn taking" });
    expect(await screen.findByText("Add a goal about turn taking")).toBeInTheDocument();
  });

  it("asks before taking a ready plan back to a draft and sends nothing when the answer is no, and sends the version it was read at when it is yes", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = open(iepDesign({ can_manage: true, plan_status: IepPlanStatus.READY, version: 4, goals: [iepGoal()] }), undefined, { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT, version: 5, can_manage: true, goals: [iepGoal()] }))] });
    await screen.findByText("1 of 3 waiting");
    const puts = () => (fetch.mock.calls as [unknown, RequestInit?][]).filter(([, init]) => init?.method === "PUT");

    await userEvent.click(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT }));
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepText.DRAFT_TITLE, message: IepText.DRAFT_MESSAGE }));
    expect(puts()).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT }));
    await vi.waitFor(() => expect(puts()).toHaveLength(1));
    expect(JSON.parse(String(puts()[0]![1]!.body))).toEqual({ expected_version: 4, readiness: "DRAFT" });
    expect(await screen.findByRole("button", { name: IepText.MARK_READY })).toBeInTheDocument();
  });

  it("asks nothing for Mark Ready", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    open(iepDesign({ can_manage: true, version: 3, goals: [iepGoal()] }), [waiting(IEP_STUDENT_ID, "Alya")], { [READINESS]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4, can_manage: true }))] });
    await screen.findByText("1 of 1 waiting");

    await userEvent.click(screen.getByRole("button", { name: IepText.MARK_READY }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    expect(ask).not.toHaveBeenCalled();
  });

  it("is not for someone who does not mark plans: it goes home", async () => {
    open(iepDesign({ can_manage: false }), undefined, {}, null, [Permission.USE, Permission.IEP_READ]);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(screen.queryByRole("button", { name: "Mark Ready" })).toBeNull();
  });
});
