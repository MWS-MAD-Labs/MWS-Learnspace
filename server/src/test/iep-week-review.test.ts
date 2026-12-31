import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage } from "../constants/iep";
import { ReviewBlock, ReviewKind } from "../constants/iep-narrative";
import { prismaClient } from "../lib/prisma";
import type { IepEvidenceResponse } from "../model/iep-evidence-model";
import type { IepQueueCountsResponse, IepStudentListResponse } from "../model/iep-model";
import { Permission } from "../permissions";
import { phaseSelect, ReviewChainService } from "../service/review-chain-service";
import { iepWorld, MANAGER, PRIMARY, WEEK_NOTES, WRITER } from "./iep-world";
import { seedPhoto, type TestPerson } from "./test-utils";

const world = iepWorld("wr");
const { api, signIn, call, teacherOne: teacher, coordinator, coordinatorTwo, coordinatorWide } = world;
// Signing in rewrites the permissions kept of a person, so whoever sets the reviewers is nobody's reviewer.
const setter = world.people.create("wr-setup");
const WEEK = "2026-09-07";
const BOTH = [...new Set([...WRITER, ...MANAGER])];
const SETUP = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];

const clearPhases = () => prismaClient.unitReviewPhase.deleteMany({ where: { unit: { central_id: PRIMARY } } });
const unitId = async () => (await prismaClient.unit.findFirstOrThrow({ where: { central_id: PRIMARY }, select: { id: true } })).id;
const counts = async (who: TestPerson, permissions = MANAGER) => (await call<IepQueueCountsResponse>("GET", "/api/iep/queue-counts", await signIn(who, permissions))).body.data!;
// A person exists for Learnspace once they have used it.
const userId = async (who: TestPerson, permissions = MANAGER) => {
  await counts(who, permissions);
  return (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: who.sub } })).id;
};
const setReviewers = async (...phases: string[][]) => call<{ phases: { name: string }[] }>("PUT", `/api/units/${await unitId()}/review-chain`, await signIn(setter, SETUP), { kind: "IEP_WEEKLY", phases: phases.map((reviewer_ids) => ({ reviewer_ids })) });
const decide = async (who: TestPerson, decision: "APPROVE" | "REVISE" = "APPROVE", permissions = MANAGER) =>
  call<{ done: string[]; skipped: { reason: string }[] }>("POST", "/api/iep/week-review/decision", await signIn(who, permissions), { week_starting: WEEK, student_ids: [world.id("ana")], decision, ...(decision === "REVISE" ? { note: "Say more." } : {}) });

let planId = "";
const read = async (who: TestPerson, permissions = MANAGER) => (await call<IepEvidenceResponse>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${WEEK}`, await signIn(who, permissions))).body.data!;
const stands = async (who: TestPerson, permissions = MANAGER) => {
  const { review_status, can_review, review_blocked } = await read(who, permissions);
  return { review_status, can_review, review_blocked };
};
const listed = async (who: TestPerson, permissions = MANAGER) => (await call<{ items: unknown[] }>("GET", `/api/iep/week-review?week_starting=${WEEK}`, await signIn(who, permissions))).body.data!.items.length;

beforeAll(() => world.setup());
beforeEach(async () => {
  await clearPhases();
  await world.reset();
  const { planId: id, design } = await api.readyPlan("ana", teacher, { period_start: WEEK });
  planId = id;
  const cookie = await signIn(teacher, WRITER);
  const body = { week_starting: WEEK, expected_version: 0, entries: [{ goal_id: design.goals[0]!.id, expected_goal_lifecycle_version: 1, score: 3, achievement_confirmed: false, strategy_support: "Picture cards", response_outcome: "Greeted two classmates" }], ...WEEK_NOTES };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  await seedPhoto(planId, WEEK);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
});
afterAll(async () => {
  await clearPhases();
  await world.teardown();
});

describe("who reviews the weeks of the IEP", () => {
  it("keeps the coordinators of the unit while no reviewers are set", async () => {
    expect(await stands(coordinator)).toEqual({ review_status: "IN_REVIEW", can_review: true, review_blocked: false });
    expect(await stands(teacher, WRITER)).toEqual({ review_status: "IN_REVIEW", can_review: false, review_blocked: false });
    expect([await listed(coordinator), await counts(coordinator)]).toMatchObject([1, { waiting: 1, attention: true }]);
    expect((await decide(coordinatorTwo)).body.data).toEqual({ done: [world.id("ana")], skipped: [] });
    expect(await stands(coordinator)).toEqual({ review_status: "APPROVED", can_review: false, review_blocked: false });
    expect(await counts(coordinator)).toMatchObject({ waiting: 0, attention: false });
  });

  it("is only for the reviewers set, and one of them is enough", async () => {
    const [first, wide] = [await userId(coordinator), await userId(coordinatorWide, [...MANAGER, Permission.SCOPE_ORGANIZATION])];
    const saved = await setReviewers([first, wide]);
    expect([saved.status, saved.body.data!.phases.map((phase) => phase.name)]).toEqual([200, ["Reviewer"]]);

    // Another coordinator of the unit still reads the week, with nothing to decide.
    expect(await stands(coordinatorTwo)).toEqual({ review_status: "IN_REVIEW", can_review: false, review_blocked: false });
    expect([await listed(coordinatorTwo), (await counts(coordinatorTwo)).attention]).toEqual([0, false]);
    const refused = await decide(coordinatorTwo);
    expect([refused.status, refused.body.errors]).toEqual([403, IepErrorMessage.WEEK_NOT_REVIEWER]);

    const reopened = await call("POST", `/api/iep/plans/${planId}/evidence/reopen`, await signIn(coordinatorTwo, MANAGER), { week_starting: WEEK, expected_version: 2, reason: "Mine to open", confirmed: true });
    expect([reopened.status, reopened.body.errors]).toEqual([403, IepErrorMessage.WEEK_NOT_REVIEWER]);

    const list = await call<IepStudentListResponse>("GET", "/api/iep/students?queue=REPORTS_TO_REVIEW", await signIn(coordinator, MANAGER));
    expect(list.body.data!.items.map((item) => [item.student.id, item.awaiting_review])).toEqual([[world.id("ana"), 1]]);
    expect((await decide(coordinator)).body.data!.done).toEqual([world.id("ana")]);
    expect((await stands(coordinator)).review_status).toBe("APPROVED");
    // The other one comes too late, and an approved week is not opened again.
    expect((await decide(coordinatorWide, "REVISE", [...MANAGER, Permission.SCOPE_ORGANIZATION])).body.data!.skipped).toEqual([{ student_id: world.id("ana"), reason: "NOT_IN_REVIEW" }] as never);
    expect((await stands(coordinator)).review_status).toBe("APPROVED");
  });

  it("goes back to the teacher with the words of a reviewer", async () => {
    await setReviewers([await userId(coordinator)]);
    expect((await decide(coordinator, "REVISE")).status).toBe(200);
    expect(await read(teacher, WRITER)).toMatchObject({ review_status: "REVISION_REQUESTED", review_note: "Say more.", can_write: true });
  });

  it("never lets whoever supports the student decide, and says so when nobody else is set", async () => {
    const own = await userId(teacher, BOTH);
    expect((await setReviewers([own])).status).toBe(200);
    expect(await stands(teacher, BOTH)).toEqual({ review_status: "IN_REVIEW", can_review: false, review_blocked: true });
    const refused = await decide(teacher, "APPROVE", BOTH);
    expect([refused.status, refused.body.errors]).toEqual([403, IepErrorMessage.WEEK_OWN_STUDENT]);
    // Another reviewer beside them, and the week that waited has someone at once.
    await setReviewers([own, await userId(coordinator)]);
    expect(await stands(coordinator)).toEqual({ review_status: "IN_REVIEW", can_review: true, review_blocked: false });
  });

  it("has one phase of people with iep.manage, and is complete without any", async () => {
    const [first, second] = [await userId(coordinator), await userId(coordinatorTwo)];
    expect((await setReviewers([first], [second])).status).toBe(400);
    const principal = await userId(world.director, [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE]);
    expect((await setReviewers([principal])).status).toBe(400);
    const missing = async () => {
      const unit = await prismaClient.unit.findUniqueOrThrow({ where: { id: await unitId() }, select: { review_phases: phaseSelect } });
      return ReviewChainService.chains(unit.review_phases).find((row) => row.kind === ReviewKind.IEP_WEEKLY)!.missing;
    };
    expect(await missing()).toBeNull();
    await setReviewers([first]);
    expect(await missing()).toBeNull();
    // Whoever is set and no longer holds iep.manage is nobody.
    await prismaClient.user.update({ where: { id: first }, data: { permissions: [Permission.USE, Permission.IEP_READ] } });
    expect(await missing()).toBe(ReviewBlock.NO_REVIEWER_LEFT);
  });
});
