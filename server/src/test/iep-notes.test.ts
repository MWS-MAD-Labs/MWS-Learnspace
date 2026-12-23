import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { IepDesignResponse, IepQueueCountsResponse, IepStudentListResponse } from "../model/iep-model";
import { DIRECTOR, iepWorld, MANAGER, READER, SECONDARY, WRITER } from "./iep-world";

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
  it("finds students by part of the name, whatever the case, and refuses a search that is too long", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect(names(await list(cookie, "?search=aNa"))).toEqual(["Ana"]);
    expect(names(await list(cookie, "?search=zzz"))).toEqual([]);
    expect((await list(cookie, `?search=${"a".repeat(101)}`)).status).toBe(400);
  });

  it("lists every student with the state of the plan and its open notes, a draft plan waiting for nobody", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);
    const ana = await api.draftPlan("ana", world.teacherOne);
    await api.readyPlan("dee", world.teacherTwo);
    await addNote(ana.planId, cookie, { text: "Open" });

    const rows = (await list(cookie, "?queue=ALL")).body.data!.items;

    expect(rows.map((row) => [row.student.full_name, row.plan_status, row.open_note_count])).toEqual([["Ana", "DRAFT", 1], ["Cy", "NOT_STARTED", 0], ["Dee", "READY", 0]]);
    expect((await counts(cookie)).body.data).toEqual({ all: 3, reports_to_review: 0, attention: false });
  });

  it("keeps the counts to those who review, each for the students they reach", async () => {
    expect((await counts(await signIn(world.director, DIRECTOR))).body.data).toEqual({ all: 3, reports_to_review: 0, attention: false });
    expect((await counts(await signIn(world.teacherOne, WRITER))).status).toBe(403);
    expect((await counts(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).body.data).toEqual({ all: 1, reports_to_review: 0, attention: false });
  });

  it("refuses a queue it does not know, and the old awaiting_review", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect((await list(cookie, "?queue=maybe")).status).toBe(400);
    expect((await list(cookie, "?queue=READY_TO_MARK")).status).toBe(400);
    expect((await list(cookie, "?awaiting_review=true")).status).toBe(400);
  });
});
