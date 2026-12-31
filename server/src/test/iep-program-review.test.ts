import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IEP_PROGRAM_REQUIRED_SECTIONS, IepProgramCommand, IepProgramErrorMessage, IepProgramSection } from "../constants/iep-program";
import { IepNarrativeErrorMessage, ReviewBlock, ReviewKind } from "../constants/iep-narrative";
import { prismaClient } from "../lib/prisma";
import type { IepProgramResponse } from "../model/iep-program-model";
import type { IepQueueCountsResponse } from "../model/iep-model";
import type { WaitingIepReportResponse } from "../model/iep-report-tracker-model";
import { emptySections } from "../model/iep-program-model";
import { Permission } from "../permissions";
import { phaseSelect, ReviewChainService } from "../service/review-chain-service";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { DIRECTOR, iepWorld, MANAGER, PRIMARY, THIS_MONDAY, WRITER } from "./iep-world";
import type { TestPerson } from "./test-utils";

const world = iepWorld("pr", { programs: false });
const { call, signIn, teacherOne: teacher, coordinator, coordinatorTwo, director } = world;
// Signing in rewrites the permissions kept of a person, so whoever sets the reviewers is nobody's reviewer.
const setter = world.people.create("pr-setup");
const BOTH = [...new Set([...WRITER, ...MANAGER])];
const SETUP = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PLAN = ReviewKind.IEP_PROGRAM;

const clearPhases = () => prismaClient.unitReviewPhase.deleteMany({ where: { unit: { central_id: PRIMARY } } });
const unitId = async () => (await prismaClient.unit.findFirstOrThrow({ where: { central_id: PRIMARY }, select: { id: true } })).id;
const attention = async (who: TestPerson, permissions = MANAGER) => (await call<IepQueueCountsResponse>("GET", "/api/iep/queue-counts", await signIn(who, permissions))).body.data!.attention;
const userId = async (who: TestPerson, permissions = MANAGER) => {
  await call("GET", "/api/iep/students", await signIn(who, permissions));
  return (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: who.sub } })).id;
};
const setPhases = async (...phases: string[][]) => call("PUT", `/api/units/${await unitId()}/review-chain`, await signIn(setter, SETUP), { kind: PLAN, phases: phases.map((reviewer_ids) => ({ reviewer_ids })) });
const setup = async () => {
  const unit = await prismaClient.unit.findUniqueOrThrow({ where: { id: await unitId() }, select: { review_phases: phaseSelect } });
  const { missing, waiting } = ReviewChainService.chains(unit.review_phases, (await ReviewChainService.gapsOf([await unitId()])).get(await unitId())).find((row) => row.kind === PLAN)!;
  return { missing, waiting: waiting.reduce((sum, row) => sum + row.count, 0) };
};

let id = "";
const read = async (who: TestPerson, permissions = MANAGER) => (await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, await signIn(who, permissions))).body.data!;
const version = async () => (await prismaClient.iepProgram.findUniqueOrThrow({ where: { id } })).version;
const command = async (who: TestPerson, name: IepProgramCommand, permissions = MANAGER, reason?: string) =>
  call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, await signIn(who, permissions), { expected_version: await version(), command: name, ...(reason ? { reason } : {}) });
const approve = (who: TestPerson, permissions = MANAGER) => command(who, IepProgramCommand.APPROVE, permissions);
const addPoint = async (who: TestPerson, permissions = MANAGER) => call<IepProgramResponse>("POST", `/api/iep/programs/${id}/notes`, await signIn(who, permissions), { section: IepProgramSection.HOME, text: "Say how often" });
const goals = () => prismaClient.iepGoal.count({ where: { plan: { student_id: world.id("ana") } } });

beforeAll(() => world.setup());
beforeEach(async () => {
  await clearPhases();
  await world.reset();
  const semester = await prismaClient.semester.findFirstOrThrow({ orderBy: { position: "asc" } });
  const content = { ...emptySections(), GOALS: { goals: [{ id: crypto.randomUUID(), statement: "Reads alone", short_goals: [{ id: crypto.randomUUID(), statement: "Reads a page alone", strategies: [{ title: "Read aloud", description: "With the teacher" }] }] }], learning: [] } };
  id = (await prismaClient.iepProgram.create({ data: { student_id: world.id("ana"), semester_id: semester.id, content: content as never, status: "IN_REVIEW", submitted_at: new Date(), done_sections: IEP_PROGRAM_REQUIRED_SECTIONS, created_by_id: await userId(teacher, WRITER) } })).id;
});
afterAll(async () => {
  await clearPhases();
  await world.teardown();
});

describe("the review of a Plan IEP", () => {
  it("stays with the coordinators, one approval being enough, while the unit has no phases set", async () => {
    expect(await setup()).toEqual({ missing: null, waiting: 0 });
    expect(await read(coordinatorTwo)).toMatchObject({ can_review: true, review: { phases: [], phase: null, blocked: null } });
    expect(await attention(coordinator)).toBe(true);
    expect((await approve(director, DIRECTOR)).status).toBe(403);
    expect((await approve(coordinatorTwo)).body.data).toMatchObject({ status: "APPROVED", can_review: false });
    expect(await attention(coordinator)).toBe(false);
  });

  it("goes phase by phase, everyone in one approving it, and is approved only by the sign-off", async () => {
    const [first, second, principal] = [await userId(coordinator), await userId(coordinatorTwo), await userId(director, DIRECTOR)];
    expect((await setPhases([first, second], [principal])).status).toBe(200);
    expect((await read(teacher, WRITER)).review).toMatchObject({ phase: 0, phases: [{ name: "Editor Review" }, { name: "Principal Sign-off" }] });

    // The plan of the year takes the goals of an approved IEP.
    await IepPlanAutomationService.run(THIS_MONDAY);

    // The principal waits for their turn.
    expect(await read(director, DIRECTOR)).toMatchObject({ can_review: false });
    expect((await approve(director, DIRECTOR)).body.errors).toBe(IepProgramErrorMessage.NOT_YOUR_PHASE);

    expect((await approve(coordinator)).body.data).toMatchObject({ status: "IN_REVIEW", can_review: false, review: { phase: 0 } });
    expect((await approve(coordinator)).body.errors).toBe(IepNarrativeErrorMessage.ALREADY_APPROVED);
    expect([await attention(coordinator), await attention(coordinatorTwo), await attention(director, DIRECTOR)]).toEqual([false, true, false]);
    expect((await approve(coordinatorTwo)).body.data).toMatchObject({ status: "IN_REVIEW", approved_by: null, review: { phase: 1 } });

    // The goals and the weekly work open with the last phase, not before.
    expect(await goals()).toBe(0);
    expect(await attention(director, DIRECTOR)).toBe(true);
    const signed = await approve(director, DIRECTOR);
    expect(signed.body.data).toMatchObject({ status: "APPROVED", approved_by: director.email, review: { phase: null } });
    expect(await goals()).toBe(1);
    // In the history an approval of a phase is not the approval of the IEP.
    expect((await prismaClient.iepProgramChange.groupBy({ by: ["action"], where: { program_id: id, action: { in: ["APPROVED", "PHASE_APPROVED"] } }, _count: true })).map((row) => [row.action, row._count] as const).sort()).toEqual([["APPROVED", 1], ["PHASE_APPROVED", 2]]);
  });

  it("goes back from any phase with the points of its reviewer, and starts over from the first phase", async () => {
    await setPhases([await userId(coordinator)], [await userId(director, DIRECTOR)]);
    expect((await addPoint(coordinatorTwo)).status).toBe(403);
    expect((await approve(coordinator)).status).toBe(200);
    expect((await addPoint(coordinator)).status).toBe(403);
    expect((await addPoint(director, DIRECTOR)).status).toBe(201);
    // Not known to the SE teacher until the revision is requested, and no approval passes over it.
    expect((await read(teacher, WRITER)).notes).toEqual([]);
    expect((await approve(director, DIRECTOR)).body.errors).toBe(IepProgramErrorMessage.POINTS_NOT_SENT);

    expect((await command(director, IepProgramCommand.REQUEST_REVISION, DIRECTOR)).body.data).toMatchObject({ status: "DRAFT", revision_requested: true, review: { phase: null } });
    // Sent back, it waits for the SE teacher until it is sent again.
    const revisions = async () => (await call<WaitingIepReportResponse[]>("GET", "/api/iep/report-waiting", await signIn(teacher, WRITER))).body.data!.length;
    expect(await revisions()).toBe(1);
    expect(await prismaClient.iepProgramApproval.count({ where: { program_id: id } })).toBe(0);
    const [point] = (await read(teacher, WRITER)).notes;
    await call("PUT", `/api/iep/program-notes/${point!.id}/resolve`, await signIn(teacher, WRITER), {});
    const again = await call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, await signIn(teacher, WRITER), { expected_version: await version(), command: IepProgramCommand.MARK_DONE, section: IepProgramSection.HOME });
    // The words of the home are empty in this IEP, so it is filled first.
    expect(again.body.errors).toBe(IepProgramErrorMessage.SECTION_NOT_FILLED);
    const row = await prismaClient.iepProgram.findUniqueOrThrow({ where: { id } });
    await prismaClient.iepProgram.update({ where: { id }, data: { content: { ...(row.content as object), HOME: { items: [{ title: "Focus", text: "Every evening" }] } } } });
    const sent = await call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, await signIn(teacher, WRITER), { expected_version: await version(), command: IepProgramCommand.MARK_DONE, section: IepProgramSection.HOME });
    expect(sent.body.data).toMatchObject({ status: "IN_REVIEW", review: { phase: 0 } });
    expect(await revisions()).toBe(0);
  });

  it("starts over when the SE teacher pulls it back after an approval", async () => {
    await setPhases([await userId(coordinator)], [await userId(director, DIRECTOR)]);
    await approve(coordinator);
    expect((await command(teacher, IepProgramCommand.PULL_BACK, WRITER)).body.data).toMatchObject({ status: "DRAFT" });
    expect(await prismaClient.iepProgram.findUniqueOrThrow({ where: { id }, select: { review_phase: true, approvals: true } })).toEqual({ review_phase: 0, approvals: [] });
  });

  it("is never decided by whoever supports the student, and says so when nobody else is set", async () => {
    const own = await userId(teacher, BOTH);
    await setPhases([own], [await userId(director, DIRECTOR)]);
    expect(await read(teacher, BOTH)).toMatchObject({ can_review: false, review: { blocked: ReviewBlock.NO_REVIEWER_LEFT } });
    expect((await approve(teacher, BOTH)).body.errors).toBe(IepProgramErrorMessage.OWN_STUDENT);
    expect((await addPoint(teacher, BOTH)).status).toBe(403);
    await setPhases([own, await userId(coordinator)], [await userId(director, DIRECTOR)]);
    expect((await approve(coordinator)).body.data).toMatchObject({ review: { phase: 1 } });
  });

  it("waits at the sign-off once nobody set may sign, says so in Report Setup, and goes on when someone is", async () => {
    const [first, principal] = [await userId(coordinator), await userId(director, DIRECTOR)];
    await setPhases([first], [principal]);
    await approve(coordinator);
    await prismaClient.user.update({ where: { id: principal }, data: { permissions: [Permission.USE, Permission.IEP_READ] } });
    expect(await setup()).toEqual({ missing: ReviewBlock.NO_SIGN_OFF, waiting: 1 });
    expect((await read(teacher, WRITER)).review.blocked).toBe(ReviewBlock.NO_SIGN_OFF);

    // The same review and a new principal: the approval given stays.
    const late = world.people.create("pr-principal");
    await setPhases([first], [await userId(late, DIRECTOR)]);
    expect((await read(late, DIRECTOR)).review.phase).toBe(1);
    expect((await approve(late, DIRECTOR)).body.data!.status).toBe("APPROVED");
  });

  it("clears the approvals from the first phase that changed", async () => {
    const principal = await userId(director, DIRECTOR);
    await setPhases([await userId(coordinator)], [principal]);
    await approve(coordinator);
    await setPhases([await userId(coordinatorTwo)], [principal]);
    expect(await read(coordinatorTwo)).toMatchObject({ can_review: true, review: { phase: 0 } });
    expect(await prismaClient.iepProgramApproval.count({ where: { program_id: id } })).toBe(0);
  });

  it("is reopened by the coordinator once approved, not by the principal", async () => {
    await setPhases([await userId(coordinator)], [await userId(director, DIRECTOR)]);
    await approve(coordinator);
    await approve(director, DIRECTOR);
    expect((await command(director, IepProgramCommand.REOPEN, DIRECTOR, "A change")).status).toBe(403);
    expect((await command(coordinator, IepProgramCommand.REOPEN, MANAGER, "A change")).body.data).toMatchObject({ status: "DRAFT" });
    expect(await prismaClient.iepProgramApproval.count({ where: { program_id: id } })).toBe(0);
  });
});
