import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { IepDesignResponse, IepQueueCountsResponse, IepStudentListResponse } from "../model/iep-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const teacherOne = people.create("note-teacher-1");
const teacherTwo = people.create("note-teacher-2");
const coordinator = people.create("note-coordinator");
const coordinatorTwo = people.create("note-coordinator-2");
const coordinatorSecondary = people.create("note-coordinator-b");
const director = people.create("note-director");

const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");
const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];

let ids: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[], unit: string = PRIMARY) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(method: string, path: string, cookie: string, body: unknown = {}) {
  const res = await web.request(path, {
    method,
    headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const goal = (over: Record<string, unknown> = {}) => ({
  goal_points: ["Greets a classmate"],
  strategy_points: ["Picture cards"],
  criteria_points: ["Four days of five"],
  effective_from: "2026-08-01",
  effective_to: "2027-06-30",
  ...over,
});
const addGoal = (student: string, cookie: string, over: Record<string, unknown> = {}) => call<IepDesignResponse>("POST", `/api/iep/students/${ids[student]}/goals`, cookie, goal(over));
const design = (student: string, cookie: string) => call<IepDesignResponse>("GET", `/api/iep/students/${ids[student]}`, cookie);
const addNote = (student: string, cookie: string, body: Record<string, unknown>) => call<IepDesignResponse>("POST", `/api/iep/students/${ids[student]}/notes`, cookie, body);
const resolveNote = (id: string, cookie: string) => call<IepDesignResponse>("PUT", `/api/iep/notes/${id}/resolve`, cookie);
const withdrawNote = (id: string, cookie: string) => call<IepDesignResponse>("DELETE", `/api/iep/notes/${id}`, cookie);
const ready = (student: string, cookie: string, version: number) => call<IepDesignResponse>("PUT", `/api/iep/students/${ids[student]}/readiness`, cookie, { expected_version: version, readiness: "READY" });
const list = (cookie: string, query = "") => call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
const counts = (cookie: string) => call<IepQueueCountsResponse>("GET", "/api/iep/queue-counts", cookie);
const names = (res: { body: { data?: IepStudentListResponse } }) => res.body.data!.items.map((item) => item.student.full_name);

describe("IEP notes and the queues of the coordinator", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a"), centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" })]);
    await ClassSyncService.syncClasses();
    const inB = { current_class_id: centralId("b"), current_class: "Class b" };
    FakeCentral.students([centralStudent("ana", { full_name: "Ana" }), centralStudent("cy", { full_name: "Cy" }), centralStudent("dee", { full_name: "Dee" }), centralStudent("bo", { full_name: "Bo", ...inB })]);
    FakeCentral.specialEducation([
      centralSpecialEducation("ana", { need_types: ["LEARNING"] }),
      centralSpecialEducation("cy", { need_types: ["COMMUNICATION"] }),
      centralSpecialEducation("dee", { need_types: ["SENSORY"] }),
      centralSpecialEducation("bo", { need_types: ["PHYSICAL"], current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();
    const supportBy = (student: string, teacher: TestPerson) =>
      centralSupport(student, `note-${student}`, { workforce_member: { ...centralSupport(student, `note-${student}`).workforce_member, person_id: teacher.sub, email: teacher.email } });
    // Cy is eligible but has no SE teacher.
    FakeCentral.supports([supportBy("ana", teacherOne), supportBy("dee", teacherTwo), supportBy("bo", teacherTwo)]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "cy", "dee", "bo"].map((label) => centralId(label)) } } });
    ids = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
  });

  beforeEach(async () => {
    await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetSupports();
    FakeCentral.resetClasses();
    await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("notes", () => {
    const planned = async () => (await addGoal("ana", await signIn(teacherOne, WRITER))).body.data!;

    it("lets the coordinator write a note on the plan and on one goal, which everyone who reads the plan sees", async () => {
      const created = await planned();
      const cookie = await signIn(coordinator, MANAGER);

      const onPlan = await addNote("ana", cookie, { goal_id: null, text: "Add a goal about turn taking" });
      const onGoal = await addNote("ana", cookie, { goal_id: created.goals[0]!.id, text: "Say how many greetings a day" });

      expect(onPlan.status).toBe(201);
      expect(onGoal.body.data!.version).toBeGreaterThan(created.version);
      const seen = (await design("ana", await signIn(teacherOne, WRITER))).body.data!;
      expect(seen.open_note_count).toBe(2);
      expect(seen.notes.map((note) => [note.goal_id, note.text, note.author, note.resolved_at])).toEqual([
        [null, "Add a goal about turn taking", coordinator.email, null],
        [created.goals[0]!.id, "Say how many greetings a day", coordinator.email, null],
      ]);
      expect(await prismaClient.iepChange.count({ where: { action: "NOTE_ADDED", plan: { student_id: ids.ana } } })).toBe(2);
    });

    it("is the coordinator's to write: not the teacher, not a reader, not a coordinator of another unit, and not for a student without an SE teacher", async () => {
      await planned();

      expect((await addNote("ana", await signIn(teacherOne, WRITER), { text: "x" })).status).toBe(403);
      expect((await addNote("ana", await signIn(teacherOne, READER), { text: "x" })).status).toBe(403);
      expect((await addNote("ana", await signIn(coordinatorSecondary, MANAGER, SECONDARY), { text: "x" })).status).toBe(403);
      expect((await addNote("cy", await signIn(coordinator, MANAGER), { text: "x" })).status).toBe(400);
      expect(await prismaClient.iepPlanNote.count()).toBe(0);
    });

    it("needs a plan, a goal of that plan, and a text of one to five hundred characters", async () => {
      const cookie = await signIn(coordinator, MANAGER);
      expect(await addNote("ana", cookie, { text: "Too early" })).toEqual({ status: 409, body: { errors: IepErrorMessage.NO_PLAN } });
      await planned();
      await addGoal("dee", await signIn(teacherTwo, WRITER));
      const otherGoal = (await design("dee", cookie)).body.data!.goals[0]!.id;

      expect((await addNote("ana", cookie, { goal_id: otherGoal, text: "Wrong plan" })).status).toBe(404);
      expect((await addNote("ana", cookie, { goal_id: crypto.randomUUID(), text: "No goal" })).status).toBe(404);
      expect((await addNote("ana", cookie, { text: "  " })).status).toBe(400);
      expect((await addNote("ana", cookie, { text: "n".repeat(LIMITS.IEP_NOTE_MAX + 1) })).status).toBe(400);
      expect((await addNote("ana", cookie, { text: "n".repeat(LIMITS.IEP_NOTE_MAX) })).status).toBe(201);
      expect((await addNote("ana", cookie, { text: "x", surprise: true })).status).toBe(400);
    });

    it("keeps a plan from being marked ready while a note is open, and marks it once the teacher resolved it", async () => {
      const created = await planned();
      const cookie = await signIn(coordinator, MANAGER);
      const noted = (await addNote("ana", cookie, { text: "Say it better" })).body.data!;

      expect(await ready("ana", cookie, noted.version)).toEqual({ status: 409, body: { errors: IepErrorMessage.PLAN_HAS_OPEN_NOTES } });
      const resolved = await resolveNote(noted.notes[0]!.id, await signIn(teacherOne, WRITER));

      expect(resolved.status).toBe(200);
      expect(resolved.body.data!).toMatchObject({ open_note_count: 0 });
      expect(resolved.body.data!.notes[0]!.resolved_at).not.toBeNull();
      expect(created.version).toBeLessThan(resolved.body.data!.version);
      expect((await ready("ana", cookie, resolved.body.data!.version)).status).toBe(200);
      expect(await prismaClient.iepChange.count({ where: { action: "NOTE_RESOLVED", plan: { student_id: ids.ana } } })).toBe(1);
    });

    it("lets only the SE teacher of the student resolve a note, and only once", async () => {
      await planned();
      const noted = (await addNote("ana", await signIn(coordinator, MANAGER), { text: "Say it better" })).body.data!;
      const id = noted.notes[0]!.id;

      expect((await resolveNote(id, await signIn(coordinator, MANAGER))).status).toBe(403);
      expect((await resolveNote(id, await signIn(teacherTwo, WRITER))).status).toBe(403);
      expect((await resolveNote(id, await signIn(teacherOne, READER))).status).toBe(403);
      expect((await resolveNote(crypto.randomUUID(), await signIn(teacherOne, WRITER))).status).toBe(404);
      expect((await resolveNote(id, await signIn(teacherOne, WRITER))).status).toBe(200);
      expect(await resolveNote(id, await signIn(teacherOne, WRITER))).toEqual({ status: 409, body: { errors: IepErrorMessage.NOTE_RESOLVED } });
    });

    it("lets the coordinator who wrote an open note take it back, and nobody else", async () => {
      await planned();
      const noted = (await addNote("ana", await signIn(coordinator, MANAGER), { text: "Say it better" })).body.data!;
      const id = noted.notes[0]!.id;

      expect(await withdrawNote(id, await signIn(coordinatorTwo, MANAGER))).toEqual({ status: 403, body: { errors: IepErrorMessage.NOTE_NOT_YOURS } });
      expect((await withdrawNote(id, await signIn(teacherOne, WRITER))).status).toBe(403);
      const gone = await withdrawNote(id, await signIn(coordinator, MANAGER));

      expect(gone.status).toBe(200);
      expect(gone.body.data!).toMatchObject({ notes: [], open_note_count: 0 });
      expect(await prismaClient.iepChange.count({ where: { action: "NOTE_WITHDRAWN", plan: { student_id: ids.ana } } })).toBe(1);
    });

    it("keeps a resolved note, which can no longer be taken back", async () => {
      await planned();
      const noted = (await addNote("ana", await signIn(coordinator, MANAGER), { text: "Say it better" })).body.data!;
      await resolveNote(noted.notes[0]!.id, await signIn(teacherOne, WRITER));

      expect(await withdrawNote(noted.notes[0]!.id, await signIn(coordinator, MANAGER))).toEqual({ status: 409, body: { errors: IepErrorMessage.NOTE_RESOLVED } });
    });

    it("takes the notes of a goal away with the goal", async () => {
      const created = await planned();
      await addNote("ana", await signIn(coordinator, MANAGER), { goal_id: created.goals[0]!.id, text: "About the goal" });
      await addNote("ana", await signIn(coordinator, MANAGER), { text: "About the plan" });

      const removed = await call<IepDesignResponse>("DELETE", `/api/iep/goals/${created.goals[0]!.id}?expected_lifecycle_version=1`, await signIn(teacherOne, WRITER));

      expect(removed.status).toBe(200);
      expect(removed.body.data!.notes.map((note) => note.text)).toEqual(["About the plan"]);
    });
  });

  describe("the queues", () => {
    it("tells a draft with a goal and no open note that it can be marked ready, and the list keeps its version", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));
      const cookie = await signIn(coordinator, MANAGER);

      const item = (await list(cookie)).body.data!.items.find((row) => row.student.full_name === "Ana")!;

      expect(item).toMatchObject({ ready_to_mark: true, open_note_count: 0, plan_version: 1, plan_status: "DRAFT" });
      const none = (await list(cookie)).body.data!.items.filter((row) => row.ready_to_mark);
      expect(none.map((row) => row.student.full_name)).toEqual(["Ana"]);
    });

    it("does not mark a student ready who has an open note, a plan that is ready already, no goal, no plan, or no SE teacher", async () => {
      const cookie = await signIn(coordinator, MANAGER);
      const created = (await addGoal("ana", await signIn(teacherOne, WRITER))).body.data!;
      await addGoal("dee", await signIn(teacherTwo, WRITER));
      const dee = (await design("dee", cookie)).body.data!;
      expect((await ready("dee", cookie, dee.version)).status).toBe(200);
      await addNote("ana", cookie, { text: "Open" });

      const rows = (await list(cookie)).body.data!.items;

      expect(rows.find((row) => row.student.full_name === "Ana")).toMatchObject({ ready_to_mark: false, open_note_count: 1 });
      expect(rows.find((row) => row.student.full_name === "Dee")).toMatchObject({ ready_to_mark: false, plan_status: "READY" });
      expect(rows.find((row) => row.student.full_name === "Cy")).toMatchObject({ ready_to_mark: false, plan_status: "NOT_STARTED", plan_version: 0 });
      expect(created.goals).toHaveLength(1);
    });

    it("does not mark a draft whose goal nobody is responsible for", async () => {
      const created = (await addGoal("ana", await signIn(teacherOne, WRITER))).body.data!;
      await prismaClient.iepGoalOwner.deleteMany({ where: { version: { goal_id: created.goals[0]!.id } } });

      const item = (await list(await signIn(coordinator, MANAGER))).body.data!.items.find((row) => row.student.full_name === "Ana")!;

      expect(item.ready_to_mark).toBe(false);
    });

    it("lists only the students ready to be marked in that queue, and counts each queue", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));
      await addGoal("dee", await signIn(teacherTwo, WRITER));
      const cookie = await signIn(coordinator, MANAGER);
      const dee = (await design("dee", cookie)).body.data!;
      await addNote("dee", cookie, { text: "Open" });

      expect(names(await list(cookie, "?queue=READY_TO_MARK"))).toEqual(["Ana"]);
      expect(names(await list(cookie, "?queue=ALL"))).toEqual(["Ana", "Cy", "Dee"]);
      expect((await counts(cookie)).body.data).toEqual({ all: 3, ready_to_mark: 1, reports_to_review: 0 });
      expect(dee.open_note_count).toBe(0);
    });

    it("leaves the queue of students to mark ready to the coordinator, and keeps the counts to those who review", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));

      expect(names(await list(await signIn(teacherOne, WRITER), "?queue=READY_TO_MARK"))).toEqual([]);
      expect(names(await list(await signIn(director, DIRECTOR), "?queue=READY_TO_MARK"))).toEqual([]);
      expect((await counts(await signIn(director, DIRECTOR))).body.data).toEqual({ all: 3, ready_to_mark: 0, reports_to_review: 0 });
      expect((await counts(await signIn(teacherOne, WRITER))).status).toBe(403);
      expect((await counts(await signIn(coordinatorSecondary, MANAGER, SECONDARY))).body.data).toEqual({ all: 1, ready_to_mark: 0, reports_to_review: 0 });
    });

    it("refuses a queue it does not know, and the old awaiting_review", async () => {
      const cookie = await signIn(coordinator, MANAGER);

      expect((await list(cookie, "?queue=maybe")).status).toBe(400);
      expect((await list(cookie, "?awaiting_review=true")).status).toBe(400);
    });
  });
});
