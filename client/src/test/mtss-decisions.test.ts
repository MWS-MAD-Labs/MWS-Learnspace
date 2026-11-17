import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mtssCaseDecisionsPath, mtssCasePath, mtssDecisionActionPath, mtssDecisionsPath } from "#lib/constants/api.ts";
import { MtssDecisionCopy, MtssText } from "#lib/constants/copy.ts";
import { MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, MtssTier } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { decisionEffect, decisionOptions, decisionResult, emptyProposeForm, hasErrors, proposeBody, proposeErrors } from "#lib/utils/mtss.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CASE_ID, DECISION_ID, decision, mtssCase, paging } from "./mtss-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
vi.mock("$app/state", () => ({ page: { params: { id: "7c000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/mtss") } }));

const { default: CasePage } = await import("../routes/(app)/mtss/cases/[id]/+page.svelte");
const { default: MtssPage } = await import("../routes/(app)/mtss/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const TODAY = "2026-11-16";

const list = (items: unknown[]) => ok({ items });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);
const bodyOf = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String(calls(fetch, method)[0]![1]!.body));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the rules of a decision", () => {
  it("leads each decision to the tier and status the server leads it to", () => {
    expect(decisionResult(MtssDecisionType.START_TARGETED, null)).toEqual({ tier: MtssTier.TIER_2, status: MtssCaseStatus.PLANNING });
    expect(decisionResult(MtssDecisionType.FADE, MtssTier.TIER_3)).toEqual({ tier: MtssTier.TIER_2, status: MtssCaseStatus.MONITORING });
    expect(decisionResult(MtssDecisionType.CLOSE, MtssTier.TIER_2)).toEqual({ tier: MtssTier.TIER_2, status: MtssCaseStatus.CLOSED });
    expect(decisionResult(MtssDecisionType.FADE, null)).toBeNull();
    expect(decisionResult(MtssDecisionType.INTENSIFY, MtssTier.TIER_3)).toBeNull();
  });

  it("offers only the decisions that fit the tier of the case", () => {
    const types = (tier: MtssTier | null) => decisionOptions(tier).map((option) => option.value);

    expect(types(null)).toEqual([MtssDecisionType.CONTINUE_TIER_1, MtssDecisionType.START_TARGETED, MtssDecisionType.INTENSIFY, MtssDecisionType.CLOSE]);
    expect(types(MtssTier.TIER_2)).toEqual([MtssDecisionType.CHANGE_SUPPORT, MtssDecisionType.INTENSIFY, MtssDecisionType.FADE, MtssDecisionType.CLOSE]);
    expect(types(MtssTier.TIER_3)).toEqual([MtssDecisionType.CHANGE_SUPPORT, MtssDecisionType.FADE, MtssDecisionType.CLOSE]);
  });

  it("says what approval would do", () => {
    expect(decisionEffect(MtssDecisionType.START_TARGETED, null)).toBe("Not Decided to Tier 2, Planning");
    expect(decisionEffect(MtssDecisionType.CHANGE_SUPPORT, MtssTier.TIER_2)).toBe("Planning");
    expect(decisionEffect(MtssDecisionType.FADE, MtssTier.TIER_3)).toBe("Tier 3 to Tier 2, Monitoring");
  });

  it("wants a type, why, a review day after today and within a year, and a reason to close", () => {
    const form = { ...emptyProposeForm(), type: MtssDecisionType.START_TARGETED, rationale: "Data", review: "2026-12-14" };

    expect(Object.keys(proposeErrors(emptyProposeForm(), TODAY)).sort()).toEqual(["rationale", "type"]);
    expect(hasErrors(proposeErrors(form, TODAY))).toBe(false);
    expect(proposeErrors({ ...form, review: "" }, TODAY).review).toBe(MtssDecisionCopy.ERROR_REVIEW);
    expect(proposeErrors({ ...form, review: TODAY }, TODAY).review).toBe(MtssDecisionCopy.ERROR_REVIEW);
    expect(proposeErrors({ ...form, review: "2027-11-18" }, TODAY).review).toBe(MtssDecisionCopy.ERROR_REVIEW_FAR);
    expect(hasErrors(proposeErrors({ ...form, review: "2027-11-17" }, TODAY))).toBe(false);
    expect(proposeErrors({ ...form, type: MtssDecisionType.CLOSE, review: "" }, TODAY).closure).toBe(MtssDecisionCopy.ERROR_CLOSURE);
    expect(proposeErrors({ ...form, type: MtssDecisionType.CLOSE, review: "", closure: "Met" }, TODAY).review).toBeUndefined();
  });

  it("sends a review day for a decision and a reason for closing, never both", () => {
    const form = { ...emptyProposeForm(), rationale: " Data ", review: "2026-12-14", closure: " Met " };

    expect(proposeBody({ ...form, type: MtssDecisionType.FADE })).toEqual({ type: "FADE", rationale: "Data", next_review_at: "2026-12-14", closure_reason: null });
    expect(proposeBody({ ...form, type: MtssDecisionType.CLOSE })).toEqual({ type: "CLOSE", rationale: "Data", next_review_at: null, closure_reason: "Met" });
    expect(proposeBody(emptyProposeForm())).toBeNull();
  });
});

describe("the decisions on a case", () => {
  const open = (permissions: string[], item = mtssCase(), decisions: unknown[] = [], routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({ [mtssCasePath(CASE_ID)]: [ok(item)], [mtssCaseDecisionsPath(CASE_ID)]: [list(decisions)], ...routes });
    session.user = validMe({ permissions });
    render(CasePage);
    return fetch;
  };

  it("says there is no decision yet, and offers Propose Decision to the team", async () => {
    open(WRITER);

    expect(await screen.findByText(MtssDecisionCopy.NONE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MtssDecisionCopy.PROPOSE })).toBeInTheDocument();
  });

  it("offers no proposal to someone who cannot propose, or while one waits", async () => {
    open(READER, mtssCase({ can_propose: false }));
    await screen.findByText(MtssDecisionCopy.NONE);

    expect(screen.queryByRole("button", { name: MtssDecisionCopy.PROPOSE })).not.toBeInTheDocument();
  });

  it("proposes a decision with its review day, showing what it would do", async () => {
    const created = decision();
    const fetch = open(WRITER, mtssCase(), [], { [mtssCaseDecisionsPath(CASE_ID)]: [list([]), { status: 201, body: { data: created } }, list([created])] });
    await userEvent.click(await screen.findByRole("button", { name: MtssDecisionCopy.PROPOSE }));
    const dialog = await screen.findByRole("dialog", { name: MtssDecisionCopy.PROPOSE_TITLE });
    const send = within(dialog).getByRole("button", { name: MtssDecisionCopy.SEND });
    expect(send).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("button", { name: /^Decision/ }));
    expect(screen.queryByRole("option", { name: "Fade Support" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: "Start Targeted Support" }));
    expect(within(dialog).getByText("Not Decided to Tier 2, Planning")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.RATIONALE_LABEL), "Data shows a gap");
    expect(send).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.REVIEW_LABEL), "2026-12-14");
    expect(send).toBeEnabled();
    await userEvent.click(send);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(bodyOf(fetch, "POST")).toEqual({ type: "START_TARGETED", rationale: "Data shows a gap", next_review_at: "2026-12-14", closure_reason: null });
    expect(toast.items.map((item) => item.message)).toContain(MtssDecisionCopy.PROPOSED_TOAST);
  });

  it("asks for a reason instead of a review day when the case is closed, and sends it", async () => {
    const fetch = open(WRITER, mtssCase(), [], { [mtssCaseDecisionsPath(CASE_ID)]: [list([]), { status: 201, body: { data: decision({ type: MtssDecisionType.CLOSE }) } }, list([])] });
    await userEvent.click(await screen.findByRole("button", { name: MtssDecisionCopy.PROPOSE }));
    const dialog = await screen.findByRole("dialog", { name: MtssDecisionCopy.PROPOSE_TITLE });

    await userEvent.click(within(dialog).getByRole("button", { name: /^Decision/ }));
    await userEvent.click(screen.getByRole("option", { name: "Close Case" }));
    expect(within(dialog).queryByLabelText(MtssDecisionCopy.REVIEW_LABEL)).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.RATIONALE_LABEL), "Goal met");
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.CLOSURE_LABEL), "All goals reached");
    await userEvent.click(within(dialog).getByRole("button", { name: MtssDecisionCopy.SEND }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(bodyOf(fetch, "POST")).toEqual({ type: "CLOSE", rationale: "Goal met", next_review_at: null, closure_reason: "All goals reached" });
  });

  it("shows the reason of the server and keeps the form when a decision already waits", async () => {
    open(WRITER, mtssCase(), [], { [mtssCaseDecisionsPath(CASE_ID)]: [list([]), { status: 409, body: { errors: "This case already has a decision waiting for a manager" } }, list([])] });
    await userEvent.click(await screen.findByRole("button", { name: MtssDecisionCopy.PROPOSE }));
    const dialog = await screen.findByRole("dialog", { name: MtssDecisionCopy.PROPOSE_TITLE });
    await userEvent.click(within(dialog).getByRole("button", { name: /^Decision/ }));
    await userEvent.click(screen.getByRole("option", { name: "Intensify Support" }));
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.RATIONALE_LABEL), "Needs more");
    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.REVIEW_LABEL), "2026-12-14");
    await userEvent.click(within(dialog).getByRole("button", { name: MtssDecisionCopy.SEND }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("This case already has a decision waiting for a manager");
  });

  it("lets a manager approve what waits, after asking, with its version, and reads the case again", async () => {
    const waiting = decision({ can_decide: true, can_withdraw: false, version: 4 });
    const fetch = open(MANAGER, mtssCase({ can_manage: true, can_propose: false }), [waiting], { [mtssDecisionActionPath(DECISION_ID, "approve")]: [ok(decision({ status: MtssDecisionStatus.APPROVED, version: 5 }))] });
    expect(await screen.findByText("Start Targeted Support")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: MtssDecisionCopy.WITHDRAW })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: MtssDecisionCopy.APPROVE }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    expect(confirm.request?.title).toBe(MtssDecisionCopy.APPROVE_TITLE);
    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toEqual({ expected_version: 4 });
    expect(toast.items.map((item) => item.message)).toContain(MtssDecisionCopy.APPROVED_TOAST);
    const caseReads = (fetch.mock.calls as unknown as [unknown][]).filter(([url]) => String(url).endsWith(mtssCasePath(CASE_ID))).length;
    expect(caseReads).toBeGreaterThanOrEqual(2);
  });

  it("refuses a decision only with a reason", async () => {
    const waiting = decision({ can_decide: true, can_withdraw: false, version: 2 });
    const fetch = open(MANAGER, mtssCase({ can_manage: true, can_propose: false }), [waiting], { [mtssDecisionActionPath(DECISION_ID, "reject")]: [ok(decision({ status: MtssDecisionStatus.REJECTED }))] });
    await userEvent.click(await screen.findByRole("button", { name: MtssDecisionCopy.REJECT }));
    const dialog = await screen.findByRole("dialog", { name: MtssDecisionCopy.REJECT_TITLE });
    const refuse = within(dialog).getByRole("button", { name: MtssDecisionCopy.REJECT });
    expect(refuse).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText(MtssDecisionCopy.NOTE_LABEL), "More data first");
    expect(refuse).toBeEnabled();
    await userEvent.click(refuse);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toEqual({ note: "More data first", expected_version: 2 });
  });

  it("lets only the proposer withdraw, and gives that person no approval", async () => {
    const waiting = decision({ can_decide: false, can_withdraw: true, version: 3 });
    const fetch = open(WRITER, mtssCase({ can_propose: false }), [waiting], { [mtssDecisionActionPath(DECISION_ID, "withdraw")]: [ok(decision({ status: MtssDecisionStatus.WITHDRAWN }))] });
    await screen.findByText("Start Targeted Support");
    expect(screen.queryByRole("button", { name: MtssDecisionCopy.APPROVE })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: MtssDecisionCopy.WITHDRAW }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toEqual({ expected_version: 3 });
  });

  it("shows decided decisions as history, with who proposed and who decided", async () => {
    open(READER, mtssCase({ can_propose: false }), [decision({ status: MtssDecisionStatus.APPROVED, decided_by: { person_id: "p-m", name: "Manager One" }, can_withdraw: false })]);

    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(screen.getByText(/Decided by: Manager One/)).toBeInTheDocument();
  });
});

describe("the decisions that wait for a manager", () => {
  const queuePath = mtssDecisionsPath({ status: "PROPOSED", page: "1", size: "10" });
  const open = (permissions: string[], routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({
      [mtssCasesPathDefault()]: [ok({ items: [], paging: paging(0) })],
      [queuePath]: [ok({ items: [decision()], paging: paging(1) })],
      ...routes,
    });
    session.user = validMe({ permissions });
    render(MtssPage);
    return fetch;
  };
  function mtssCasesPathDefault() {
    return "/api/mtss/cases?page=1&size=10";
  }

  it("has a Decisions view for a manager only", async () => {
    open(READER);
    await screen.findByRole("tab", { name: MtssText.TAB_CASES });
    expect(screen.queryByRole("tab", { name: MtssDecisionCopy.TAB })).not.toBeInTheDocument();
    cleanup();

    open(MANAGER);
    expect(await screen.findByRole("tab", { name: MtssDecisionCopy.TAB })).toBeInTheDocument();
  });

  it("lists what waits, with the student as a link to the case, and asks for the others when the filter changes", async () => {
    const fetch = open(MANAGER, { [mtssDecisionsPath({ status: "APPROVED", page: "1", size: "10" })]: [ok({ items: [], paging: paging(0) })] });
    await userEvent.click(await screen.findByRole("tab", { name: MtssDecisionCopy.TAB }));

    const table = await screen.findByRole("table", { name: MtssDecisionCopy.QUEUE_CAPTION });
    const cells = within(within(table).getAllByRole("row")[1]!).getAllByRole("cell").map((cell) => cell.textContent?.trim());
    expect(cells.slice(0, 3)).toEqual(["Ana Putri", "Start Targeted Support", "Lead Teacher"]);
    expect(within(table).getByRole("link", { name: "Ana Putri" })).toHaveAttribute("href", expect.stringContaining("/mtss/cases/"));

    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssDecisionCopy.STATUS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Approved" }));

    expect(await screen.findByText(MtssDecisionCopy.EMPTY_QUEUE_FILTERED)).toBeInTheDocument();
    expect((fetch.mock.calls as unknown as [unknown][]).some(([url]) => String(url).includes("status=APPROVED"))).toBe(true);
  });
});
