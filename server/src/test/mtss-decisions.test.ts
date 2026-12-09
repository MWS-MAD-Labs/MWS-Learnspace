import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { MtssCaseStatus, MtssDecisionType, MtssTier } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { addDays } from "../utils/date";
import { decisionResult } from "../utils/mtss-decision";
import { deleteTestMtssData } from "./class-fixtures";
import { iepWorld, TEST_TODAY } from "./iep-world";

const world = iepWorld("md");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

type Person = { person_id: string; name: string };
type Decision = {
  id: string;
  case: { id: string; case_number: string };
  type: string;
  status: string;
  from_tier: string | null;
  to_tier: string | null;
  to_status: string;
  next_review_at: string | null;
  closure_reason: string | null;
  proposed_by: Person;
  decided_by: Person | null;
  decision_note: string | null;
  version: number;
  can_decide: boolean;
  can_withdraw: boolean;
};
type Case = { id: string; can_propose: boolean; status: string; tier: string | null; next_review_at: string | null; version: number; pending_decision: { id: string; type: string } | null };
type Page<T> = { items: T[]; paging: { total: number } };

// The server runs on the day the IEP world fixes, not on the day of the machine.
const today = TEST_TODAY;
const inDays = (days: number) => addDays(today, days);

const clear = { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false };
const open = (student: string, over: Record<string, unknown> = {}) => ({
  student_id: world.id(student),
  areas: ["LITERACY"],
  concern: "Reads well below the class",
  strengths: "Curious and kind",
  safety: clear,
  ...over,
});
const propose = (over: Record<string, unknown> = {}) => ({ type: "START_TARGETED", rationale: "Data shows a gap", next_review_at: inDays(30), ...over });

// A case of Ana opened by her teacher, with the teacher, the managers and the cookies the tests use.
async function setup() {
  const teacher = await signIn(world.teacherOne, WRITER);
  const manager = await signIn(world.coordinator, MANAGER);
  const second = await signIn(world.coordinatorTwo, MANAGER);
  const made = (await call<Case>("POST", "/api/mtss/cases", teacher, open("ana"))).body.data!;
  return { teacher, manager, second, caseId: made.id };
}
const propose_ = (caseId: string, cookie: string, over: Record<string, unknown> = {}) => call<Decision>("POST", `/api/mtss/cases/${caseId}/decisions`, cookie, propose(over));
const getCase = async (caseId: string, cookie: string) => (await call<Case>("GET", `/api/mtss/cases/${caseId}`, cookie)).body.data!;

beforeAll(() => world.setup());
afterAll(async () => {
  await deleteTestMtssData();
  await world.teardown();
});
beforeEach(() => deleteTestMtssData());

describe("what each decision does to a case", () => {
  it("leads each decision to one tier and status, and refuses it from a tier it does not fit", () => {
    const result = (type: MtssDecisionType, tier: MtssTier | null) => decisionResult(type, tier);

    expect(result("CONTINUE_TIER_1", null)).toEqual({ tier: "TIER_1", status: "MONITORING" });
    expect(result("START_TARGETED", "TIER_1")).toEqual({ tier: "TIER_2", status: "PLANNING" });
    expect(result("INTENSIFY", "TIER_2")).toEqual({ tier: "TIER_3", status: "PLANNING" });
    expect(result("CHANGE_SUPPORT", "TIER_3")).toEqual({ tier: "TIER_3", status: "PLANNING" });
    expect(result("FADE", "TIER_3")).toEqual({ tier: "TIER_2", status: "MONITORING" });
    expect(result("FADE", "TIER_2")).toEqual({ tier: "TIER_1", status: "MONITORING" });
    expect(result("CLOSE", "TIER_2")).toEqual({ tier: "TIER_2", status: "CLOSED" });
    expect(result("FADE", null)).toBeNull();
    expect(result("FADE", "TIER_1")).toBeNull();
    expect(result("CHANGE_SUPPORT", null)).toBeNull();
    expect(result("START_TARGETED", "TIER_2")).toBeNull();
    expect(result("INTENSIFY", "TIER_3")).toBeNull();
    expect(result("CONTINUE_TIER_1", "TIER_2")).toBeNull();
  });
});

describe("proposing a decision", () => {
  it("is done by the team, and leaves the case as it is while it waits", async () => {
    const { teacher, caseId } = await setup();

    const response = await propose_(caseId, teacher);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ type: "START_TARGETED", status: "PROPOSED", from_tier: null, to_tier: "TIER_2", to_status: "PLANNING", can_withdraw: true, can_decide: false, decided_by: null });
    expect(response.body.data!.proposed_by.person_id).toBe(world.teacherOne.sub);
    expect(response.body.data!.next_review_at).toBe(inDays(30));
    const current = await getCase(caseId, teacher);
    expect(current).toMatchObject({ status: "INTAKE", tier: null });
    expect(current.pending_decision).toMatchObject({ id: response.body.data!.id, type: "START_TARGETED" });
    expect(current.can_propose).toBe(false);
  });

  it("is offered to the team and the manager while the case is open and none waits, and to nobody else", async () => {
    const { teacher, manager, caseId } = await setup();

    expect((await getCase(caseId, teacher)).can_propose).toBe(true);
    expect((await getCase(caseId, manager)).can_propose).toBe(true);
    expect((await getCase(caseId, await signIn(world.teacherOne, READER))).can_propose).toBe(false);
  });

  it("is refused for someone out of reach, a reader, and a writer who is not on the team", async () => {
    const { caseId } = await setup();
    await signIn(world.teacherTwo, WRITER);

    expect((await propose_(caseId, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await propose_(caseId, await signIn(world.noIep, READER))).status).toBe(403);
    expect((await propose_("6a000000-0000-4000-8000-000000000001", await signIn(world.coordinator, MANAGER))).status).toBe(404);
  });

  it("wants a type that fits the tier, and a review date for everything but closing", async () => {
    const { teacher, caseId } = await setup();
    const post = (over: Record<string, unknown>) => propose_(caseId, teacher, over);

    expect((await post({ type: "FADE" })).status).toBe(409);
    expect((await post({ type: "CHANGE_SUPPORT" })).status).toBe(409);
    expect((await post({ type: "BOSS" })).status).toBe(400);
    expect((await post({ next_review_at: null })).status).toBe(400);
    expect((await post({ next_review_at: today })).status).toBe(400);
    expect((await post({ next_review_at: inDays(-3) })).status).toBe(400);
    expect((await post({ next_review_at: inDays(400) })).status).toBe(400);
    expect((await post({ next_review_at: "30/11/2026" })).status).toBe(400);
    expect((await post({ closure_reason: "Done" })).status).toBe(400);
    expect((await post({ rationale: "" })).status).toBe(400);
    expect((await post({ rationale: "x".repeat(2001) })).status).toBe(400);
    expect((await post({ extra: 1 })).status).toBe(400);
  });

  it("closes only with a reason and no review date", async () => {
    const { teacher, caseId } = await setup();
    const close = (over: Record<string, unknown>) => propose_(caseId, teacher, { type: "CLOSE", next_review_at: null, closure_reason: "The goal was met", ...over });

    expect((await close({ closure_reason: null })).status).toBe(400);
    expect((await close({ next_review_at: inDays(10) })).status).toBe(400);
    expect((await close({})).status).toBe(201);
  });

  it("lets one decision wait at a time", async () => {
    const { teacher, manager, caseId } = await setup();
    await propose_(caseId, teacher);

    expect((await propose_(caseId, teacher, { type: "INTENSIFY" })).status).toBe(409);
    expect((await propose_(caseId, manager, { type: "INTENSIFY" })).status).toBe(409);
  });
});

describe("approving and refusing", () => {
  it("is done by a manager other than the proposer, and the case takes the tier, the status and the review date", async () => {
    const { teacher, manager, caseId } = await setup();
    const proposed = (await propose_(caseId, teacher)).body.data!;
    const before = await getCase(caseId, teacher);

    const response = await call<Decision>("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 1 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "APPROVED", can_decide: false, can_withdraw: false });
    expect(response.body.data!.decided_by!.person_id).toBe(world.coordinator.sub);
    const after = await getCase(caseId, teacher);
    expect(after).toMatchObject({ status: "PLANNING", tier: "TIER_2", next_review_at: inDays(30), pending_decision: null });
    expect(after.version).toBe(before.version + 1);
  });

  it("shows the manager that a decision waits, and not the proposer", async () => {
    const { teacher, manager, caseId } = await setup();
    await propose_(caseId, teacher);

    const asManager = (await call<Page<Decision>>("GET", `/api/mtss/cases/${caseId}/decisions`, manager)).body.data!.items[0]!;
    const asTeacher = (await call<Page<Decision>>("GET", `/api/mtss/cases/${caseId}/decisions`, teacher)).body.data!.items[0]!;

    expect(asManager).toMatchObject({ can_decide: true, can_withdraw: false });
    expect(asTeacher).toMatchObject({ can_decide: false, can_withdraw: true });
  });

  it("is never the proposer's own, even for a manager", async () => {
    const { manager, second, caseId } = await setup();
    const proposed = (await propose_(caseId, manager)).body.data!;

    const own = await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 1 });
    const ownRefusal = await call("PUT", `/api/mtss/decisions/${proposed.id}/reject`, manager, { note: "No", expected_version: 1 });
    const other = await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, second, { expected_version: 1 });

    expect(own.status).toBe(403);
    expect(ownRefusal.status).toBe(403);
    expect(other.status).toBe(200);
  });

  it("is for a manager only, who reaches the student", async () => {
    const { teacher, caseId } = await setup();
    const proposed = (await propose_(caseId, teacher)).body.data!;

    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, teacher, { expected_version: 1 })).status).toBe(403);
    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, await signIn(world.coordinatorSecondary, MANAGER, "secondary"), { expected_version: 1 })).status).toBe(403);
    expect((await call("PUT", "/api/mtss/decisions/6a000000-0000-4000-8000-000000000001/approve", await signIn(world.coordinator, MANAGER), { expected_version: 1 })).status).toBe(404);
  });

  it("refuses a stale version, and a decision that was already decided", async () => {
    const { teacher, manager, caseId } = await setup();
    const proposed = (await propose_(caseId, teacher)).body.data!;

    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 7 })).status).toBe(409);
    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 1 })).status).toBe(200);
    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 2 })).status).toBe(409);
    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/reject`, manager, { note: "Late", expected_version: 2 })).status).toBe(409);
  });

  it("refuses with a reason, leaves the case alone, and lets a new decision be proposed", async () => {
    const { teacher, manager, caseId } = await setup();
    const proposed = (await propose_(caseId, teacher)).body.data!;

    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/reject`, manager, { note: "", expected_version: 1 })).status).toBe(400);
    const refused = await call<Decision>("PUT", `/api/mtss/decisions/${proposed.id}/reject`, manager, { note: "More data first", expected_version: 1 });

    expect(refused.status).toBe(200);
    expect(refused.body.data).toMatchObject({ status: "REJECTED", decision_note: "More data first" });
    expect(await getCase(caseId, teacher)).toMatchObject({ status: "INTAKE", tier: null, pending_decision: null });
    expect((await propose_(caseId, teacher, { rationale: "Now with data" })).status).toBe(201);
  });

  it("is taken back by whoever proposed it, and by nobody else", async () => {
    const { teacher, manager, caseId } = await setup();
    const proposed = (await propose_(caseId, teacher)).body.data!;

    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/withdraw`, manager, { expected_version: 1 })).status).toBe(403);
    const withdrawn = await call<Decision>("PUT", `/api/mtss/decisions/${proposed.id}/withdraw`, teacher, { expected_version: 1 });

    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.data!.status).toBe("WITHDRAWN");
    expect(await getCase(caseId, teacher)).toMatchObject({ status: "INTAKE", pending_decision: null });
    expect((await call("PUT", `/api/mtss/decisions/${proposed.id}/withdraw`, teacher, { expected_version: 2 })).status).toBe(409);
  });
});

describe("a case through its decisions", () => {
  const decide = async (caseId: string, proposer: string, approver: string, over: Record<string, unknown>) => {
    const proposed = await propose_(caseId, proposer, over);
    expect(proposed.status).toBe(201);
    const done = await call<Decision>("PUT", `/api/mtss/decisions/${proposed.body.data!.id}/approve`, approver, { expected_version: 1 });
    expect(done.status).toBe(200);
  };

  it("moves up to Tier 2 and Tier 3, and fades back down one tier at a time", async () => {
    const { teacher, manager, caseId } = await setup();

    await decide(caseId, teacher, manager, { type: "START_TARGETED" });
    expect(await getCase(caseId, teacher)).toMatchObject({ tier: "TIER_2", status: "PLANNING" });
    await decide(caseId, teacher, manager, { type: "INTENSIFY" });
    expect(await getCase(caseId, teacher)).toMatchObject({ tier: "TIER_3", status: "PLANNING" });
    await decide(caseId, teacher, manager, { type: "FADE" });
    expect(await getCase(caseId, teacher)).toMatchObject({ tier: "TIER_2", status: "MONITORING" });
    await decide(caseId, teacher, manager, { type: "FADE" });
    expect(await getCase(caseId, teacher)).toMatchObject({ tier: "TIER_1", status: "MONITORING" });
  });

  it("closes a case with its reason, takes no more decisions, and frees the area for a new case", async () => {
    const { teacher, manager, caseId } = await setup();

    await decide(caseId, teacher, manager, { type: "CLOSE", next_review_at: null, closure_reason: "The goal was met" });

    const closed = await getCase(caseId, teacher);
    expect(closed).toMatchObject({ status: "CLOSED", next_review_at: null });
    const row = await prismaClient.mtssCase.findUniqueOrThrow({ where: { id: caseId }, select: { closed_at: true, closure_reason: true } });
    expect(row.closure_reason).toBe("The goal was met");
    expect(row.closed_at).not.toBeNull();
    expect((await propose_(caseId, teacher)).status).toBe(409);
    expect((await call("POST", "/api/mtss/cases", teacher, open("ana"))).status).toBe(201);
  });

  it("notes who proposed, approved, refused and withdrew", async () => {
    const { teacher, manager, caseId } = await setup();
    const first = (await propose_(caseId, teacher)).body.data!;
    await call("PUT", `/api/mtss/decisions/${first.id}/reject`, manager, { note: "No", expected_version: 1 });
    const second = (await propose_(caseId, teacher)).body.data!;
    await call("PUT", `/api/mtss/decisions/${second.id}/withdraw`, teacher, { expected_version: 1 });
    await decide(caseId, teacher, manager, { type: "START_TARGETED" });

    const actions = (await prismaClient.mtssChange.findMany({ where: { case_id: caseId, action: { in: ["DECISION_PROPOSED", "DECISION_APPROVED", "DECISION_REJECTED", "DECISION_WITHDRAWN"] } }, orderBy: { created_at: "asc" }, select: { action: true } })).map((row) => row.action);

    expect(actions).toEqual(["DECISION_PROPOSED", "DECISION_REJECTED", "DECISION_PROPOSED", "DECISION_WITHDRAWN", "DECISION_PROPOSED", "DECISION_APPROVED"]);
    expect(MtssCaseStatus.CLOSED).toBe("CLOSED");
  });
});

describe("the decisions of a case and the queue of a manager", () => {
  it("lists a case's decisions, newest first, to those who reach the student", async () => {
    const { teacher, manager, caseId } = await setup();
    const first = (await propose_(caseId, teacher)).body.data!;
    await call("PUT", `/api/mtss/decisions/${first.id}/withdraw`, teacher, { expected_version: 1 });
    await propose_(caseId, teacher, { rationale: "Second try" });

    const list = await call<{ items: Decision[] }>("GET", `/api/mtss/cases/${caseId}/decisions`, manager);

    expect(list.body.data!.items.map((item) => item.status)).toEqual(["PROPOSED", "WITHDRAWN"]);
    expect((await call("GET", `/api/mtss/cases/${caseId}/decisions`, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
  });

  it("lists what waits for a manager of the unit, and what was decided on request", async () => {
    const { teacher, manager, caseId } = await setup();
    const dee = (await call<Case>("POST", "/api/mtss/cases", await signIn(world.teacherTwo, WRITER), open("dee"))).body.data!;
    await call("POST", `/api/mtss/cases/${dee.id}/decisions`, await signIn(world.teacherTwo, WRITER), propose());
    const proposed = (await propose_(caseId, teacher)).body.data!;
    await call("PUT", `/api/mtss/decisions/${proposed.id}/approve`, manager, { expected_version: 1 });

    const waiting = await call<Page<Decision>>("GET", "/api/mtss/decisions", manager);
    const approved = await call<Page<Decision>>("GET", "/api/mtss/decisions?status=APPROVED", manager);
    const other = await call<Page<Decision>>("GET", "/api/mtss/decisions", await signIn(world.coordinatorSecondary, MANAGER, "secondary"));

    expect(waiting.body.data!.items.map((item) => item.case.id)).toEqual([dee.id]);
    expect(approved.body.data!.items.map((item) => item.case.id)).toEqual([caseId]);
    expect(other.body.data!.items.map((item) => item.case.id)).not.toContain(dee.id);
    expect((await call("GET", "/api/mtss/decisions", teacher)).status).toBe(403);
    expect((await call("GET", "/api/mtss/decisions?status=BOSS", manager)).status).toBe(400);
  });
});
