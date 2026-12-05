import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { IepDesignResponse, IepQueueCountsResponse, IepStudentListResponse } from "../model/iep-model";
import { DIRECTOR, iepWorld, MANAGER, monday, READER, SECONDARY, WRITER } from "./iep-world";

const world = iepWorld("note");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const addNote = (planId: string, cookie: string, body: Record<string, unknown>) => call<IepDesignResponse>("POST", `/api/iep/plans/${planId}/notes`, cookie, body);
const resolveNote = (id: string, cookie: string) => call<IepDesignResponse>("PUT", `/api/iep/notes/${id}/resolve`, cookie);
const withdrawNote = (id: string, cookie: string) => call<IepDesignResponse>("DELETE", `/api/iep/notes/${id}`, cookie);
const list = (cookie: string, query = "") => call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
const counts = (cookie: string) => call<IepQueueCountsResponse>("GET", "/api/iep/queue-counts", cookie);
const names = (res: { body: { data?: IepStudentListResponse } }) => res.body.data!.items.map((item) => item.student.full_name);

describe("notes", () => {
  it("lets the coordinator write a note on the plan and on one goal, which everyone who reads the plan sees", async () => {
    const { planId, design: created } = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.coordinator, MANAGER);

    const onPlan = await addNote(planId, cookie, { goal_id: null, text: "Add a goal about turn taking" });
    const onGoal = await addNote(planId, cookie, { goal_id: created.goals[0]!.id, text: "Say how many greetings a day" });

    expect(onPlan.status).toBe(201);
    expect(onGoal.body.data!.version).toBeGreaterThan(created.version);
    const seen = (await api.plan(planId, await signIn(world.teacherOne, WRITER))).body.data!;
    expect(seen.open_note_count).toBe(2);
    expect(seen.notes.map((note) => [note.goal_id, note.text, note.author, note.resolved_at])).toEqual([
      [null, "Add a goal about turn taking", world.coordinator.email, null],
      [created.goals[0]!.id, "Say how many greetings a day", world.coordinator.email, null],
    ]);
    expect(await prismaClient.iepChange.count({ where: { action: "NOTE_ADDED", plan: { student_id: world.id("ana") } } })).toBe(2);
  });

  it("is the coordinator's to write: not the teacher, not a reader, not a coordinator of another unit", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne);

    expect((await addNote(planId, await signIn(world.teacherOne, WRITER), { text: "x" })).status).toBe(403);
    expect((await addNote(planId, await signIn(world.teacherOne, READER), { text: "x" })).status).toBe(403);
    expect((await addNote(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY), { text: "x" })).status).toBe(403);
    expect(await prismaClient.iepPlanNote.count()).toBe(0);
  });

  it("needs a plan, a goal of that plan, and a text of one to five hundred characters", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    expect((await addNote(crypto.randomUUID(), cookie, { text: "No plan" })).status).toBe(404);
    const { planId } = await api.draftPlan("ana", world.teacherOne);
    const other = await api.draftPlan("dee", world.teacherTwo);
    const otherGoal = other.design.goals[0]!.id;

    expect((await addNote(planId, cookie, { goal_id: otherGoal, text: "Wrong plan" })).status).toBe(404);
    expect((await addNote(planId, cookie, { goal_id: crypto.randomUUID(), text: "No goal" })).status).toBe(404);
    expect((await addNote(planId, cookie, { text: "  " })).status).toBe(400);
    expect((await addNote(planId, cookie, { text: "n".repeat(LIMITS.IEP_NOTE_MAX + 1) })).status).toBe(400);
    expect((await addNote(planId, cookie, { text: "n".repeat(LIMITS.IEP_NOTE_MAX) })).status).toBe(201);
    expect((await addNote(planId, cookie, { text: "x", surprise: true })).status).toBe(400);
  });

  it("keeps a plan from being marked ready while a note is open, and marks it once the teacher resolved it", async () => {
    const { planId, design: created } = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.coordinator, MANAGER);
    const noted = (await addNote(planId, cookie, { text: "Say it better" })).body.data!;

    expect(await api.readiness(planId, cookie, { expected_version: noted.version, readiness: "READY" })).toEqual({ status: 400, body: { errors: IepErrorMessage.PLAN_HAS_OPEN_NOTES } });
    const resolved = await resolveNote(noted.notes[0]!.id, await signIn(world.teacherOne, WRITER));

    expect(resolved.status).toBe(200);
    expect(resolved.body.data!).toMatchObject({ open_note_count: 0 });
    expect(resolved.body.data!.notes[0]!.resolved_at).not.toBeNull();
    expect(created.version).toBeLessThan(resolved.body.data!.version);
    expect((await api.readiness(planId, cookie, { expected_version: resolved.body.data!.version, readiness: "READY" })).status).toBe(200);
    expect(await prismaClient.iepChange.count({ where: { action: "NOTE_RESOLVED", plan: { student_id: world.id("ana") } } })).toBe(1);
  });

  it("lets only the SE teacher of the student resolve a note, and only once", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne);
    const id = (await addNote(planId, await signIn(world.coordinator, MANAGER), { text: "Say it better" })).body.data!.notes[0]!.id;

    expect((await resolveNote(id, await signIn(world.coordinator, MANAGER))).status).toBe(403);
    expect((await resolveNote(id, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await resolveNote(id, await signIn(world.teacherOne, READER))).status).toBe(403);
    expect((await resolveNote(crypto.randomUUID(), await signIn(world.teacherOne, WRITER))).status).toBe(404);
    expect((await resolveNote(id, await signIn(world.teacherOne, WRITER))).status).toBe(200);
    expect(await resolveNote(id, await signIn(world.teacherOne, WRITER))).toEqual({ status: 409, body: { errors: IepErrorMessage.NOTE_RESOLVED } });
  });

  it("lets the coordinator who wrote an open note take it back, and nobody else", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne);
    const id = (await addNote(planId, await signIn(world.coordinator, MANAGER), { text: "Say it better" })).body.data!.notes[0]!.id;

    expect(await withdrawNote(id, await signIn(world.coordinatorTwo, MANAGER))).toEqual({ status: 403, body: { errors: IepErrorMessage.NOTE_NOT_YOURS } });
    expect((await withdrawNote(id, await signIn(world.teacherOne, WRITER))).status).toBe(403);
    const gone = await withdrawNote(id, await signIn(world.coordinator, MANAGER));

    expect(gone.status).toBe(200);
    expect(gone.body.data!).toMatchObject({ notes: [], open_note_count: 0 });
    expect(await prismaClient.iepChange.count({ where: { action: "NOTE_WITHDRAWN", plan: { student_id: world.id("ana") } } })).toBe(1);
  });

  it("keeps a resolved note, which can no longer be taken back", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne);
    const noted = (await addNote(planId, await signIn(world.coordinator, MANAGER), { text: "Say it better" })).body.data!;
    await resolveNote(noted.notes[0]!.id, await signIn(world.teacherOne, WRITER));

    expect(await withdrawNote(noted.notes[0]!.id, await signIn(world.coordinator, MANAGER))).toEqual({ status: 409, body: { errors: IepErrorMessage.NOTE_RESOLVED } });
  });

  it("takes the notes of a goal away with the goal", async () => {
    const { planId, design: created } = await api.draftPlan("ana", world.teacherOne);
    await addNote(planId, await signIn(world.coordinator, MANAGER), { goal_id: created.goals[0]!.id, text: "About the goal" });
    await addNote(planId, await signIn(world.coordinator, MANAGER), { text: "About the plan" });

    const removed = await api.deleteGoal(created.goals[0]!.id, await signIn(world.teacherOne, WRITER));

    expect(removed.status).toBe(200);
    expect(removed.body.data!.notes.map((note) => note.text)).toEqual(["About the plan"]);
  });
});

describe("the queues", () => {
  it("tells a draft with a goal and no open note that it can be marked ready, and the list keeps its version", async () => {
    await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.coordinator, MANAGER);

    const item = (await list(cookie)).body.data!.items.find((row) => row.student.full_name === "Ana")!;

    expect(item).toMatchObject({ ready_to_mark: true, open_note_count: 0, plan_version: 2, plan_status: "DRAFT" });
    expect(item.plan).not.toBeNull();
    const marked = (await list(cookie)).body.data!.items.filter((row) => row.ready_to_mark);
    expect(marked.map((row) => row.student.full_name)).toEqual(["Ana"]);
  });

  it("does not mark a student ready who has an open note, a plan that is ready already, no plan, or no SE teacher", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    const ana = await api.draftPlan("ana", world.teacherOne);
    await api.readyPlan("dee", world.teacherTwo);
    await addNote(ana.planId, cookie, { text: "Open" });

    const rows = (await list(cookie)).body.data!.items;

    expect(rows.find((row) => row.student.full_name === "Ana")).toMatchObject({ ready_to_mark: false, open_note_count: 1 });
    expect(rows.find((row) => row.student.full_name === "Dee")).toMatchObject({ ready_to_mark: false, plan_status: "READY" });
    expect(rows.find((row) => row.student.full_name === "Cy")).toMatchObject({ ready_to_mark: false, plan_status: "NOT_STARTED", plan_version: 0, plan: null });
  });

  it("does not mark a draft whose goal nobody is responsible for", async () => {
    const { design } = await api.draftPlan("ana", world.teacherOne);
    await prismaClient.iepGoalOwner.deleteMany({ where: { version: { goal_id: design.goals[0]!.id } } });

    const item = (await list(await signIn(world.coordinator, MANAGER))).body.data!.items.find((row) => row.student.full_name === "Ana")!;

    expect(item.ready_to_mark).toBe(false);
  });

  it("finds students by part of the name, whatever the case, and refuses a search that is too long", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect(names(await list(cookie, "?search=aNa"))).toEqual(["Ana"]);
    expect(names(await list(cookie, "?search=zzz"))).toEqual([]);
    expect((await list(cookie, `?search=${"a".repeat(101)}`)).status).toBe(400);
  });

  it("lists only the students ready to be marked in that queue, and counts each queue", async () => {
    await api.draftPlan("ana", world.teacherOne);
    const dee = await api.draftPlan("dee", world.teacherTwo);
    const cookie = await signIn(world.coordinator, MANAGER);
    await addNote(dee.planId, cookie, { text: "Open" });

    expect(names(await list(cookie, "?queue=READY_TO_MARK"))).toEqual(["Ana"]);
    expect(names(await list(cookie, "?queue=ALL"))).toEqual(["Ana", "Cy", "Dee"]);
    expect((await counts(cookie)).body.data).toEqual({ all: 3, ready_to_mark: 1, reports_to_review: 0, attention: true });
  });

  it("counts a plan waiting in any week: a past or a coming one, and a student once however many plans wait", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    const june = await api.draftPlan("ana", world.teacherOne, { period_start: monday(-20) });
    const later = await api.draftPlan("ana", world.teacherOne, { period_start: monday(3) });
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(0) });

    const rows = (await list(cookie, "?queue=READY_TO_MARK")).body.data!.items;

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ready_plan_count: 3, ready_to_mark: true });
    expect(rows[0]!.plan!.id).toBe(june.planId);
    expect((await counts(cookie)).body.data).toMatchObject({ ready_to_mark: 1, attention: true });
    const dee = await api.draftPlan("dee", world.teacherTwo, { period_start: monday(-20) });
    await addNote(dee.planId, cookie, { text: "Open" });
    expect((await counts(cookie)).body.data).toMatchObject({ ready_to_mark: 1 });
    expect((await list(cookie, "?queue=ALL")).body.data!.items.find((row) => row.student.full_name === "Ana")).toMatchObject({ ready_plan_count: 0 });
    expect(later.planId).not.toBe(june.planId);
  });

  it("leaves the queue of students to mark ready to the coordinator, and keeps the counts to those who review", async () => {
    await api.draftPlan("ana", world.teacherOne);

    expect(names(await list(await signIn(world.teacherOne, WRITER), "?queue=READY_TO_MARK"))).toEqual([]);
    expect(names(await list(await signIn(world.director, DIRECTOR), "?queue=READY_TO_MARK"))).toEqual([]);
    expect((await counts(await signIn(world.director, DIRECTOR))).body.data).toEqual({ all: 3, ready_to_mark: 0, reports_to_review: 0, attention: false });
    expect((await counts(await signIn(world.teacherOne, WRITER))).status).toBe(403);
    expect((await counts(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).body.data).toEqual({ all: 1, ready_to_mark: 0, reports_to_review: 0, attention: false });
  });

  it("refuses a queue it does not know, and the old awaiting_review", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect((await list(cookie, "?queue=maybe")).status).toBe(400);
    expect((await list(cookie, "?awaiting_review=true")).status).toBe(400);
  });
});
