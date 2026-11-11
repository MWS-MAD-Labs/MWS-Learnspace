import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import {
  IepErrorMessage,
  IepOutstanding,
  IepPlanStatus,
} from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepAction, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type {
  IepDesignResponse,
  IepStudentListResponse,
} from "../model/iep-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import {
  centralClass,
  deleteAllTestData,
  syncTestYear,
} from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const teacherOne = people.create("iep-teacher-1");
const teacherTwo = people.create("iep-teacher-2");
const coordinator = people.create("iep-coordinator");
const coordinatorSecondary = people.create("iep-coordinator-b");
const coordinatorWide = people.create("iep-coordinator-wide");
const noIep = people.create("iep-none");

const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");
const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const WIDE = [...MANAGER, Permission.SCOPE_ORGANIZATION];

let ids: Record<string, string> = {};

async function signIn(
  person: TestPerson,
  permissions: Permission[],
  unit: string | null = PRIMARY,
) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(
  method: string,
  path: string,
  cookie: string,
  body: unknown = {},
) {
  const res = await web.request(path, {
    method,
    headers: {
      cookie,
      ...(method === "GET" ? {} : { "content-type": "application/json" }),
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: res.status,
    body: (await res.json()) as { data?: T; errors?: string },
  };
}

const goal = (overrides: Record<string, unknown> = {}) => ({
  goal_points: ["Greets a classmate by name"],
  strategy_points: ["Picture cards at the door"],
  criteria_points: ["Three greetings a day for two weeks"],
  effective_from: "2026-08-01",
  effective_to: "2027-06-30",
  ...overrides,
});

const addGoal = (
  student: string,
  cookie: string,
  body: Record<string, unknown> = goal(),
) =>
  call<IepDesignResponse>(
    "POST",
    `/api/iep/students/${ids[student]}/goals`,
    cookie,
    body,
  );
const design = (student: string, cookie: string) =>
  call<IepDesignResponse>("GET", `/api/iep/students/${ids[student]}`, cookie);
const reviseGoal = (
  goalId: string,
  cookie: string,
  body: Record<string, unknown>,
) =>
  call<IepDesignResponse>(
    "POST",
    `/api/iep/goals/${goalId}/versions`,
    cookie,
    body,
  );
const reopen = (
  goalId: string,
  cookie: string,
  body: Record<string, unknown>,
) =>
  call<IepDesignResponse>(
    "POST",
    `/api/iep/goals/${goalId}/reopen`,
    cookie,
    body,
  );
const readiness = (
  student: string,
  cookie: string,
  body: Record<string, unknown>,
) =>
  call<IepDesignResponse>(
    "PUT",
    `/api/iep/students/${ids[student]}/readiness`,
    cookie,
    body,
  );
const list = (cookie: string, query = "") =>
  call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
const names = (res: { body: { data?: IepStudentListResponse } }) =>
  res.body.data!.items.map((item) => item.student.full_name);

describe("IEP design", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b", {
        unit_id: SECONDARY,
        unit_name: "Secondary",
        grade_id: centralId("grade-7"),
        grade_name: "Grade 7",
      }),
    ]);
    await ClassSyncService.syncClasses();
    const inB = { current_class_id: centralId("b"), current_class: "Class b" };
    FakeCentral.students([
      centralStudent("ana", { full_name: "Ana" }),
      centralStudent("cy", { full_name: "Cy" }),
      centralStudent("dee", { full_name: "Dee" }),
      centralStudent("bo", { full_name: "Bo", ...inB }),
    ]);
    FakeCentral.specialEducation([
      centralSpecialEducation("ana", { need_types: ["LEARNING"], learning_support_summary: "Uses visual prompts.", accommodations: "Additional processing time." }),
      centralSpecialEducation("cy", { need_types: ["COMMUNICATION"], learning_support_summary: "Needs short instructions." }),
      centralSpecialEducation("dee", { need_types: ["SENSORY"] }),
      centralSpecialEducation("bo", { need_types: ["PHYSICAL"], current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();
    const supportBy = (student: string, teacher: TestPerson) => {
      const member = {
        ...centralSupport(student, `iep-${student}`).workforce_member,
        person_id: teacher.sub,
        email: teacher.email,
      };
      return centralSupport(student, `iep-${student}`, {
        workforce_member: member,
      });
    };
    // Cy is eligible but has no support teacher yet.
    FakeCentral.supports([
      supportBy("ana", teacherOne),
      supportBy("dee", teacherTwo),
      supportBy("bo", teacherTwo),
    ]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({
      where: {
        central_id: {
          in: ["ana", "cy", "dee", "bo"].map((label) => centralId(label)),
        },
      },
    });
    ids = Object.fromEntries(
      students.map((student) => [student.nick_name, student.id]),
    );
  });

  beforeEach(async () => {
    await prismaClient.iepPlan.deleteMany({
      where: { student_id: { in: Object.values(ids) } },
    });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetSupports();
    FakeCentral.resetClasses();
    await prismaClient.iepPlan.deleteMany({
      where: { student_id: { in: Object.values(ids) } },
    });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("who sees what", () => {
    it("shows a teacher the students they support, and a manager the students of their unit", async () => {
      expect(names(await list(await signIn(teacherOne, READER)))).toEqual([
        "Ana",
      ]);
      expect(names(await list(await signIn(teacherTwo, READER)))).toEqual([
        "Bo",
        "Dee",
      ]);
      expect(names(await list(await signIn(coordinator, MANAGER)))).toEqual([
        "Ana",
        "Cy",
        "Dee",
      ]);
      expect(
        names(
          await list(await signIn(coordinatorSecondary, MANAGER, SECONDARY)),
        ),
      ).toEqual(["Bo"]);
      expect(
        names(await list(await signIn(coordinatorWide, WIDE, null))),
      ).toEqual(["Ana", "Bo", "Cy", "Dee"]);
    });

    it("lists an eligible student without a support teacher for managers", async () => {
      const response = await list(await signIn(coordinatorWide, WIDE, null));
      const everyone = names(response);

      expect(everyone).toContain("Cy");
      expect(response.body.data!.items.find((item) => item.student.full_name === "Cy")?.outstanding_actions).toContain(IepOutstanding.NO_SUPPORT_TEACHER);
    });

    it("refuses someone without iep.read, and someone not signed in", async () => {
      expect(
        await list(
          await signIn(noIep, [Permission.USE, Permission.OBSERVATION_READ]),
        ),
      ).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
      expect((await list("")).status).toBe(401);
    });

    it("opens the IEP of a student in reach and refuses one out of reach", async () => {
      expect(
        (await design("ana", await signIn(teacherOne, READER))).status,
      ).toBe(200);
      expect(await design("dee", await signIn(teacherOne, READER))).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
      expect(
        (await design("bo", await signIn(coordinator, MANAGER))).status,
      ).toBe(403);
      const cy = await design("cy", await signIn(coordinatorWide, WIDE, null));
      expect(cy.status).toBe(200);
      expect(cy.body.data).toMatchObject({ can_write: false, can_manage: false, supports: [] });
      expect(
        (
          await call(
            "GET",
            "/api/iep/students/2d3b0000-0000-4000-8000-000000000000",
            await signIn(coordinatorWide, WIDE, null),
          )
        ).status,
      ).toBe(404);
    });

    it("tells what the person may do with it", async () => {
      expect(
        (await design("ana", await signIn(teacherOne, READER))).body.data,
      ).toMatchObject({ can_write: false, can_manage: false });
      expect(
        (await design("ana", await signIn(teacherOne, WRITER))).body.data,
      ).toMatchObject({ can_write: true, can_manage: false });
      expect(
        (await design("ana", await signIn(coordinator, MANAGER))).body.data,
      ).toMatchObject({ can_write: true, can_manage: true });
    });

    it("offers only the support teachers of the student as responsible teachers", async () => {
      const data = (await design("ana", await signIn(teacherOne, READER))).body
        .data!;

      expect(data.supports.map((person) => person.email)).toEqual([
        teacherOne.email,
      ]);
    });
  });

  describe("a student without a plan", () => {
    it("is not started, with nothing to read and one thing to do", async () => {
      const cookie = await signIn(coordinator, MANAGER);

      expect((await design("ana", cookie)).body.data).toMatchObject({
        plan_status: IepPlanStatus.NOT_STARTED,
        version: 0,
        goals: [],
      });
      const item = (await list(cookie)).body.data!.items.find(
        (row) => row.student.full_name === "Ana",
      )!;
      expect(item).toMatchObject({
        plan_status: IepPlanStatus.NOT_STARTED,
        active_goal_count: 0,
        outstanding_actions: [IepOutstanding.NO_PLAN],
        owners: [],
        updated_at: null,
      });
    });
  });

  describe("adding a goal", () => {
    it("makes the plan with the first goal, as a draft, with its first version and the responsible teacher", async () => {
      const res = await addGoal("ana", await signIn(teacherOne, WRITER));

      expect(res.status).toBe(201);
      const data = res.body.data!;
      expect(data).toMatchObject({
        plan_status: IepPlanStatus.DRAFT,
        version: 1,
      });
      expect(data.goals).toHaveLength(1);
      expect(data.goals[0]).toMatchObject({
        status: "ACTIVE",
        lifecycle_version: 1,
        achieved_at: null,
        history: [],
      });
      expect(data.goals[0]!.current).toMatchObject({
        version: 1,
        goal_points: ["Greets a classmate by name"],
        strategy_points: ["Picture cards at the door"],
        criteria_points: ["Three greetings a day for two weeks"],
        effective_from: "2026-08-01",
        effective_to: "2027-06-30",
        owners: [
          {
            person_id: teacherOne.sub,
            name: expect.any(String),
            email: teacherOne.email,
          },
        ],
        created_by: teacherOne.email,
      });
    });

    it("raises the version of the plan with every goal", async () => {
      const cookie = await signIn(teacherOne, WRITER);

      await addGoal("ana", cookie);
      const second = await addGoal(
        "ana",
        cookie,
        goal({ goal_points: ["Asks for a break"] }),
      );

      expect(second.body.data).toMatchObject({ version: 2 });
      expect(second.body.data!.goals).toHaveLength(2);
    });

    it("lets a manager write for a student of the unit, and a teacher only for their own", async () => {
      expect(
        (
          await addGoal(
            "dee",
            await signIn(coordinator, MANAGER),
            goal(),
          )
        ).status,
      ).toBe(201);
      expect(
        (await addGoal("dee", await signIn(teacherOne, WRITER))).status,
      ).toBe(403);
      expect(
        (
          await addGoal(
            "ana",
            await signIn(coordinatorSecondary, MANAGER, SECONDARY),
          )
        ).status,
      ).toBe(403);
    });

    it("refuses someone who may only read", async () => {
      expect(await addGoal("ana", await signIn(teacherOne, READER))).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
    });

    it("gives the goal to the SE teacher of the student, whoever writes it", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));
      await addGoal("dee", await signIn(coordinator, MANAGER));

      const owned = async (student: string) =>
        (await design(student, await signIn(coordinatorWide, WIDE, null))).body.data!.goals[0]!.current.owners.map((owner) => owner.person_id);
      expect(await owned("ana")).toEqual([teacherOne.sub]);
      expect(await owned("dee")).toEqual([teacherTwo.sub]);
    });

    it("tells a goal nobody is responsible for, one from before owners were automatic, as something left to do", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));
      await prismaClient.iepGoalOwner.deleteMany({ where: { version: { goal: { plan: { student_id: ids.ana } } } } });

      const item = (
        await list(await signIn(coordinator, MANAGER))
      ).body.data!.items.find((row) => row.student.full_name === "Ana")!;
      expect(item.outstanding_actions).toEqual([
        IepOutstanding.GOAL_WITHOUT_OWNER,
        IepOutstanding.NOT_READY,
      ]);
    });

    it("refuses a body that names the responsible teachers, since they are not chosen", async () => {
      const res = await addGoal("ana", await signIn(teacherOne, WRITER), goal({ owner_person_ids: [teacherOne.sub] }));

      expect(res.status).toBe(400);
      expect(await prismaClient.iepPlan.count({ where: { student_id: ids.ana } })).toBe(0);
    });

    it.each([
      ["no goal points", { goal_points: undefined }],
      ["an empty list of goal points", { goal_points: [] }],
      ["a blank goal point", { goal_points: ["  "] }],
      ["a goal point over the limit", { goal_points: ["g".repeat(LIMITS.IEP_POINT_MAX + 1)] }],
      ["a goal point of two lines", { goal_points: ["one\ntwo"] }],
      ["too many goal points", { goal_points: Array.from({ length: LIMITS.IEP_POINTS_MAX + 1 }, (_, i) => `Point ${i}`) }],
      ["a strategy point over the limit", { strategy_points: ["s".repeat(LIMITS.IEP_POINT_MAX + 1)] }],
      ["no strategy points", { strategy_points: [] }],
      ["a criteria point over the limit", { criteria_points: ["c".repeat(LIMITS.IEP_POINT_MAX + 1)] }],
      ["no criteria points", { criteria_points: [] }],
      ["the goal as one text, the way it was before points", { goal_text: "Greets a classmate" }],
      ["a date that is not a date", { effective_from: "2026-02-30" }],
      [
        "an end before the start",
        { effective_from: "2026-09-01", effective_to: "2026-08-31" },
      ],
      ["a field it does not know", { status: "ACHIEVED" }],
    ])("refuses %s", async (_label, change) => {
      const res = await addGoal("ana", await signIn(teacherOne, WRITER), {
        ...goal(),
        ...change,
      });

      expect(res.status).toBe(400);
      expect(
        await prismaClient.iepPlan.count({ where: { student_id: ids.ana } }),
      ).toBe(0);
    });

    it("needs an end, and accepts the same day for start and end", async () => {
      const cookie = await signIn(teacherOne, WRITER);

      for (const effective_to of [null, undefined, ""]) {
        const open = await addGoal("ana", cookie, goal({ effective_to }));
        expect(open.status).toBe(400);
      }
      expect((await addGoal("ana", cookie, goal({ effective_to: null }))).body.errors).toBe(IepErrorMessage.EFFECTIVE_TO_REQUIRED);
      expect(
        (
          await addGoal(
            "ana",
            cookie,
            goal({ effective_from: "2026-09-01", effective_to: "2026-09-01" }),
          )
        ).status,
      ).toBe(201);
    });

    it("refuses a body that is not JSON", async () => {
      const res = await web.request(`/api/iep/students/${ids.ana}/goals`, {
        method: "POST",
        headers: {
          cookie: await signIn(teacherOne, WRITER),
          "content-type": "application/json",
        },
        body: "{",
      });

      expect(res.status).toBe(400);
    });

    it("writes the plan and the goal to the log", async () => {
      await addGoal("ana", await signIn(teacherOne, WRITER));

      const changes = await prismaClient.iepChange.findMany({
        where: { plan: { student_id: ids.ana } },
        orderBy: { created_at: "asc" },
      });
      expect(changes.map((change) => change.action)).toEqual([
        IepAction.PLAN_CREATED,
        IepAction.GOAL_ADDED,
      ]);
    });
  });

  describe("a new version of a goal", () => {
    const start = async () => {
      const cookie = await signIn(teacherOne, WRITER);
      const created = (await addGoal("ana", cookie)).body.data!;
      return { cookie, goalId: created.goals[0]!.id };
    };

    it("keeps the old version as history, and makes the new one current", async () => {
      const { cookie, goalId } = await start();

      const res = await reviseGoal(goalId, cookie, {
        ...goal({ goal_points: ["Greets three classmates"] }),
        expected_lifecycle_version: 1,
      });

      expect(res.status).toBe(200);
      const [changed] = res.body.data!.goals;
      expect(changed).toMatchObject({ lifecycle_version: 2 });
      expect(changed!.current).toMatchObject({
        version: 2,
        goal_points: ["Greets three classmates"],
      });
      expect(
        changed!.history.map((version) => [version.version, version.goal_points[0]]),
      ).toEqual([[1, "Greets a classmate by name"]]);
      expect(res.body.data!.version).toBe(2);
    });

    it("hands the new version to the SE teacher the student has now", async () => {
      const { goalId } = await start();
      await prismaClient.studentSupport.updateMany({
        where: { student_id: ids.ana },
        data: { member_person_id: teacherTwo.sub, member_name: "Teacher Two", member_email: teacherTwo.email },
      });

      const res = await reviseGoal(goalId, await signIn(coordinator, MANAGER), { ...goal(), expected_lifecycle_version: 1 });

      expect(res.status).toBe(200);
      expect(res.body.data!.goals[0]!.current.owners.map((owner) => owner.person_id)).toEqual([teacherTwo.sub]);
      expect(res.body.data!.goals[0]!.history[0]!.owners.map((owner) => owner.person_id)).toEqual([teacherOne.sub]);
      await prismaClient.studentSupport.updateMany({
        where: { student_id: ids.ana },
        data: { member_person_id: teacherOne.sub, member_name: "Teacher One", member_email: teacherOne.email },
      });
    });

    it("refuses a body that names the responsible teachers", async () => {
      const { cookie, goalId } = await start();

      const res = await reviseGoal(goalId, cookie, { ...goal({ owner_person_ids: [teacherOne.sub] }), expected_lifecycle_version: 1 });

      expect(res.status).toBe(400);
    });

    it("refuses a version made from an older read, and says to reload", async () => {
      const { cookie, goalId } = await start();
      await reviseGoal(goalId, cookie, {
        ...goal(),
        expected_lifecycle_version: 1,
      });

      expect(
        await reviseGoal(goalId, cookie, {
          ...goal(),
          expected_lifecycle_version: 1,
        }),
      ).toEqual({
        status: 409,
        body: { errors: IepErrorMessage.VERSION_CONFLICT },
      });
    });

    it("lets only one of two at the same time win", async () => {
      const { cookie, goalId } = await start();

      const results = await Promise.all(
        [1, 2].map((n) =>
          reviseGoal(goalId, cookie, {
            ...goal({ goal_points: [`Version ${n}`] }),
            expected_lifecycle_version: 1,
          }),
        ),
      );

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect(
        await prismaClient.iepGoalVersion.count({ where: { goal_id: goalId } }),
      ).toBe(2);
    });

    it("refuses a goal that was achieved, until it is reopened", async () => {
      const { cookie, goalId } = await start();
      await prismaClient.iepGoal.update({
        where: { id: goalId },
        data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() },
      });

      expect(
        await reviseGoal(goalId, cookie, {
          ...goal(),
          expected_lifecycle_version: 1,
        }),
      ).toEqual({
        status: 409,
        body: { errors: IepErrorMessage.GOAL_NOT_ACTIVE },
      });
    });

    it("is limited to the students a teacher supports, and to people who may write", async () => {
      const { goalId } = await start();
      const body = { ...goal(), expected_lifecycle_version: 1 };

      expect(
        (await reviseGoal(goalId, await signIn(teacherTwo, WRITER), body))
          .status,
      ).toBe(403);
      expect(
        (await reviseGoal(goalId, await signIn(teacherOne, READER), body))
          .status,
      ).toBe(403);
      expect(
        (await reviseGoal(goalId, await signIn(coordinator, MANAGER), body))
          .status,
      ).toBe(200);
    });

    it("says 404 for a goal that does not exist and 400 for a bad id", async () => {
      const cookie = await signIn(teacherOne, WRITER);

      expect(
        (
          await reviseGoal("2d3b0000-0000-4000-8000-000000000000", cookie, {
            ...goal(),
            expected_lifecycle_version: 1,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await reviseGoal("x", cookie, {
            ...goal(),
            expected_lifecycle_version: 1,
          })
        ).status,
      ).toBe(400);
    });

    it("needs the version it was read at", async () => {
      const { cookie, goalId } = await start();

      expect((await reviseGoal(goalId, cookie, goal())).status).toBe(400);
    });

    it("writes the new version to the log", async () => {
      const { cookie, goalId } = await start();
      await reviseGoal(goalId, cookie, {
        ...goal(),
        expected_lifecycle_version: 1,
      });

      expect(
        await prismaClient.iepChange.count({
          where: { goal_id: goalId, action: IepAction.GOAL_REVISED },
        }),
      ).toBe(1);
    });
  });

  describe("deleting a goal", () => {
    const remove = (goalId: string, cookie: string, version: number | string = 1) =>
      call<IepDesignResponse>("DELETE", `/api/iep/goals/${goalId}?expected_lifecycle_version=${version}`, cookie);
    const withGoal = async () => (await addGoal("ana", await signIn(teacherOne, WRITER))).body.data!;

    it("removes a goal nobody wrote evidence for, and keeps a note of it in the plan", async () => {
      const created = await withGoal();
      const goalId = created.goals[0]!.id;

      const res = await remove(goalId, await signIn(coordinator, MANAGER));

      expect(res.status).toBe(200);
      expect(res.body.data!.goals).toEqual([]);
      expect(await prismaClient.iepGoal.count({ where: { id: goalId } })).toBe(0);
      const note = await prismaClient.iepChange.findFirstOrThrow({ where: { plan: { student: { id: ids.ana } }, action: IepAction.GOAL_DELETED } });
      expect(note).toMatchObject({ goal_id: null, reason: "Deleted: Greets a classmate by name" });
    });

    it("keeps the other goals, and the version of the plan moves on", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);
      const two = (await addGoal("ana", cookie, goal({ goal_points: ["Second goal"] }))).body.data!;
      const second = two.goals.find((item) => item.current.goal_points[0] === "Second goal")!;

      const res = await remove(second.id, await signIn(coordinator, MANAGER));

      expect(res.body.data!.goals.map((item) => item.current.goal_points[0])).toEqual(["Greets a classmate by name"]);
      expect(res.body.data!.version).toBeGreaterThan(two.version);
    });

    it("offers deletion to the coordinator for a goal with no evidence, and to the SE teacher while the plan is a draft", async () => {
      await withGoal();

      expect((await design("ana", await signIn(coordinator, MANAGER))).body.data!.goals[0]!.can_delete).toBe(true);
      expect((await design("ana", await signIn(teacherOne, WRITER))).body.data!.goals[0]!.can_delete).toBe(true);
      expect((await design("ana", await signIn(teacherOne, READER))).body.data!.goals[0]!.can_delete).toBe(false);
    });

    it("lets the SE teacher delete one goal of a draft plan and keeps the others", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);
      const two = (await addGoal("ana", cookie, goal({ goal_points: ["Second goal"] }))).body.data!;
      const second = two.goals.find((item) => item.current.goal_points[0] === "Second goal")!;

      const res = await remove(second.id, cookie);

      expect(res.status).toBe(200);
      expect(res.body.data!.goals.map((item) => item.current.goal_points[0])).toEqual(["Greets a classmate by name"]);
    });

    it("keeps a goal of a ready plan from the SE teacher, who is told so, while the coordinator may still delete it", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);
      const two = (await addGoal("ana", cookie, goal({ goal_points: ["Second goal"] }))).body.data!;
      const coordinatorCookie = await signIn(coordinator, MANAGER);
      await readiness("ana", coordinatorCookie, { expected_version: two.version, readiness: "READY" });
      const second = (await design("ana", cookie)).body.data!.goals.find((item) => item.current.goal_points[0] === "Second goal")!;

      expect((await design("ana", cookie)).body.data!.goals.map((item) => item.can_delete)).toEqual([false, false]);
      expect(await remove(second.id, cookie)).toEqual({ status: 403, body: { errors: IepErrorMessage.GOAL_DELETE_DENIED } });
      expect((await remove(second.id, coordinatorCookie)).status).toBe(200);
    });

    it("refuses a teacher of another student and someone who may only read", async () => {
      const created = await withGoal();
      const goalId = created.goals[0]!.id;

      expect((await remove(goalId, await signIn(teacherTwo, WRITER))).status).toBe(403);
      expect((await remove(goalId, await signIn(teacherOne, READER))).status).toBe(403);
      expect(await prismaClient.iepGoal.count({ where: { id: goalId } })).toBe(1);
    });

    it("refuses a goal that has weekly evidence", async () => {
      const created = await withGoal();
      const goalId = created.goals[0]!.id;
      const author = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacherOne.sub } });
      const week = await prismaClient.iepWeeklyEvidence.create({ data: { student_id: ids.ana!, week_starting: new Date("2026-09-14T00:00:00Z"), author_id: author.id } });
      await prismaClient.iepEvidenceEntry.create({
        data: {
          evidence_id: week.id,
          goal_id: goalId,
          goal_version_id: created.goals[0]!.current.id,
          goal_lifecycle_version: 1,
          score: 3,
          strategy_support: "S",
          response_outcome: "O",
          strengths: "S",
          support_needs: "N",
          home_school_connection: "H",
          author_id: author.id,
        },
      });

      try {
        expect(await remove(goalId, await signIn(teacherOne, WRITER))).toEqual({ status: 409, body: { errors: IepErrorMessage.GOAL_HAS_EVIDENCE } });
        const res = await remove(goalId, await signIn(coordinator, MANAGER));

        expect(res).toEqual({ status: 409, body: { errors: IepErrorMessage.GOAL_HAS_EVIDENCE } });
        expect(await prismaClient.iepGoal.count({ where: { id: goalId } })).toBe(1);
        // The design says so beforehand, so the button is not offered.
        expect((await design("ana", await signIn(coordinator, MANAGER))).body.data!.goals[0]!.can_delete).toBe(false);
      } finally {
        // The evidence points at the goal, so it goes before the test data does.
        await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: ids.ana! } });
      }
    });

    it("refuses the last active goal of a ready IEP, and lets it go once the IEP is a draft again", async () => {
      const created = await withGoal();
      const manager = await signIn(coordinator, MANAGER);
      const ready = await readiness("ana", manager, { expected_version: created.version, readiness: "READY" });
      expect(ready.status).toBe(200);

      expect(await remove(created.goals[0]!.id, manager)).toEqual({ status: 409, body: { errors: IepErrorMessage.GOAL_LAST_ACTIVE } });
      expect((await design("ana", manager)).body.data!.goals[0]!.can_delete).toBe(false);

      await readiness("ana", manager, { expected_version: ready.body.data!.version, readiness: "DRAFT" });
      expect((await remove(created.goals[0]!.id, manager)).status).toBe(200);
    });

    it("lets a ready IEP lose a goal while another active goal with a teacher remains", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);
      const two = (await addGoal("ana", cookie, goal({ goal_points: ["Second goal"] }))).body.data!;
      const manager = await signIn(coordinator, MANAGER);
      await readiness("ana", manager, { expected_version: two.version, readiness: "READY" });

      expect((await remove(two.goals[1]!.id, manager)).status).toBe(200);
    });

    it("stays in the unit of the coordinator, and refuses an older read and a goal that is not there", async () => {
      const created = await withGoal();
      const goalId = created.goals[0]!.id;

      expect(await remove(goalId, await signIn(noIep, [Permission.USE, Permission.IEP_READ]))).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
      expect((await remove(goalId, await signIn(coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
      expect((await remove(goalId, await signIn(coordinator, MANAGER), 7)).status).toBe(409);
      expect((await remove(goalId, await signIn(coordinator, MANAGER), "x")).status).toBe(400);
      expect((await remove(crypto.randomUUID(), await signIn(coordinator, MANAGER))).status).toBe(404);
    });
  });

  describe("reopening a goal", () => {
    const achieved = async () => {
      const created = (await addGoal("ana", await signIn(teacherOne, WRITER)))
        .body.data!;
      const goalId = created.goals[0]!.id;
      await prismaClient.iepGoal.update({
        where: { id: goalId },
        data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() },
      });
      return goalId;
    };
    const body = {
      expected_lifecycle_version: 1,
      reason: "Needs more practice",
      confirmed: true,
    };

    it("makes it active again with the reason in the log, for a manager", async () => {
      const goalId = await achieved();

      const res = await reopen(
        goalId,
        await signIn(coordinator, MANAGER),
        body,
      );

      expect(res.status).toBe(200);
      expect(res.body.data!.goals[0]).toMatchObject({
        status: "ACTIVE",
        lifecycle_version: 2,
        achieved_at: null,
      });
      const change = await prismaClient.iepChange.findFirstOrThrow({
        where: { goal_id: goalId, action: IepAction.GOAL_REOPENED },
      });
      expect(change.reason).toBe("Needs more practice");
    });

    it("is for managers only, even for the teacher of the student", async () => {
      const goalId = await achieved();

      expect(
        await reopen(goalId, await signIn(teacherOne, WRITER), body),
      ).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
      expect(
        (
          await reopen(
            goalId,
            await signIn(coordinatorSecondary, MANAGER, SECONDARY),
            body,
          )
        ).status,
      ).toBe(403);
    });

    it.each([
      ["no reason", { reason: undefined }],
      ["a blank reason", { reason: "  " }],
      [
        "a reason over the limit",
        { reason: "r".repeat(LIMITS.IEP_REASON_MAX + 1) },
      ],
      ["no confirmation", { confirmed: undefined }],
      ["a confirmation that is false", { confirmed: false }],
    ])("refuses %s", async (_label, change) => {
      const goalId = await achieved();

      expect(
        (
          await reopen(goalId, await signIn(coordinator, MANAGER), {
            ...body,
            ...change,
          })
        ).status,
      ).toBe(400);
    });

    it("refuses a goal that is not achieved, and an older read", async () => {
      const goalId = await achieved();
      const cookie = await signIn(coordinator, MANAGER);

      expect(
        (
          await reopen(goalId, cookie, {
            ...body,
            expected_lifecycle_version: 7,
          })
        ).status,
      ).toBe(409);
      await reopen(goalId, cookie, body);
      expect(
        await reopen(goalId, cookie, {
          ...body,
          expected_lifecycle_version: 2,
        }),
      ).toEqual({
        status: 409,
        body: { errors: IepErrorMessage.GOAL_NOT_ACHIEVED },
      });
    });
  });

  describe("readiness", () => {
    // A goal made the usual way, with its teacher; `owned = false` strips the teacher, as a goal from before owners were automatic.
    const withGoal = async (owned = true) => {
      await addGoal("ana", await signIn(teacherOne, WRITER));
      if (!owned) await prismaClient.iepGoalOwner.deleteMany({ where: { version: { goal: { plan: { student_id: ids.ana } } } } });
      return signIn(coordinator, MANAGER);
    };

    it("makes the IEP ready when an active goal has someone responsible, and says so in the list", async () => {
      const cookie = await withGoal();

      const res = await readiness("ana", cookie, {
        expected_version: 1,
        readiness: "READY",
      });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        plan_status: IepPlanStatus.READY,
        version: 2,
      });
      const item = (await list(cookie)).body.data!.items.find(
        (row) => row.student.full_name === "Ana",
      )!;
      expect(item).toMatchObject({
        plan_status: IepPlanStatus.READY,
        active_goal_count: 1,
        outstanding_actions: [],
        owners: [expect.any(String)],
      });
    });

    it("refuses a plan that has no active goal with someone responsible", async () => {
      const cookie = await withGoal(false);

      expect(
        await readiness("ana", cookie, {
          expected_version: 1,
          readiness: "READY",
        }),
      ).toEqual({
        status: 409,
        body: { errors: IepErrorMessage.NOT_READY_YET },
      });
    });

    it("goes back to a draft, and the list follows", async () => {
      const cookie = await withGoal();
      await readiness("ana", cookie, {
        expected_version: 1,
        readiness: "READY",
      });

      const res = await readiness("ana", cookie, {
        expected_version: 2,
        readiness: "DRAFT",
      });

      expect(res.body.data).toMatchObject({
        plan_status: IepPlanStatus.DRAFT,
        version: 3,
      });
    });

    it("changes nothing, and logs nothing, when it is already so", async () => {
      const cookie = await withGoal();

      const res = await readiness("ana", cookie, {
        expected_version: 1,
        readiness: "DRAFT",
      });

      expect(res.body.data).toMatchObject({
        plan_status: IepPlanStatus.DRAFT,
        version: 1,
      });
      expect(
        await prismaClient.iepChange.count({
          where: {
            plan: { student_id: ids.ana },
            action: IepAction.READINESS_CHANGED,
          },
        }),
      ).toBe(0);
    });

    it("refuses a version from an older read: something changed since", async () => {
      const cookie = await withGoal();
      await addGoal(
        "ana",
        await signIn(teacherOne, WRITER),
        goal({ goal_points: ["Another"] }),
      );

      expect(
        await readiness("ana", cookie, {
          expected_version: 1,
          readiness: "READY",
        }),
      ).toEqual({
        status: 409,
        body: { errors: IepErrorMessage.VERSION_CONFLICT },
      });
    });

    it("refuses a student with no plan", async () => {
      expect(
        await readiness("ana", await signIn(coordinator, MANAGER), {
          expected_version: 1,
          readiness: "READY",
        }),
      ).toEqual({ status: 409, body: { errors: IepErrorMessage.NO_PLAN } });
    });

    it("is for managers of the unit only", async () => {
      await withGoal();

      expect(
        (
          await readiness("ana", await signIn(teacherOne, WRITER), {
            expected_version: 1,
            readiness: "READY",
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await readiness(
            "ana",
            await signIn(coordinatorSecondary, MANAGER, SECONDARY),
            { expected_version: 1, readiness: "READY" },
          )
        ).status,
      ).toBe(403);
    });

    it.each([
      ["no version", { expected_version: undefined }],
      ["version zero", { expected_version: 0 }],
      ["a state it does not know", { readiness: "DONE" }],
      ["a field it does not know", { extra: 1 }],
    ])("refuses %s", async (_label, change) => {
      const cookie = await withGoal();

      expect(
        (
          await readiness("ana", cookie, {
            expected_version: 1,
            readiness: "READY",
            ...change,
          })
        ).status,
      ).toBe(400);
    });

    it("writes the change to the log", async () => {
      const cookie = await withGoal();
      await readiness("ana", cookie, {
        expected_version: 1,
        readiness: "READY",
      });

      expect(
        await prismaClient.iepChange.count({
          where: {
            plan: { student_id: ids.ana },
            action: IepAction.READINESS_CHANGED,
          },
        }),
      ).toBe(1);
    });
  });

  describe("the list", () => {
    it("filters by the state of the plan", async () => {
      const cookie = await signIn(coordinator, MANAGER);
      await addGoal("ana", await signIn(teacherOne, WRITER));
      await signIn(coordinator, MANAGER);

      expect(
        names(await list(cookie, `?plan_status=${IepPlanStatus.DRAFT}`)),
      ).toEqual(["Ana"]);
      expect(
        names(await list(cookie, `?plan_status=${IepPlanStatus.NOT_STARTED}`)),
      ).toEqual(["Cy", "Dee"]);
      expect(
        names(await list(cookie, `?plan_status=${IepPlanStatus.READY}`)),
      ).toEqual([]);
    });

    it("pages by the size asked for, and refuses bad queries", async () => {
      const cookie = await signIn(coordinatorWide, WIDE, null);

      const first = await list(cookie, "?size=2&page=1");
      const second = await list(cookie, "?size=2&page=2");

      expect(first.body.data!.items).toHaveLength(2);
      expect(second.body.data!.items).toHaveLength(2);
      expect(first.body.data!.paging).toEqual({
        page: 1,
        size: 2,
        total: 4,
        total_pages: 2,
      });
      for (const query of ["?page=0", "?size=101", "?plan_status=OPEN", "?x=1"])
        expect((await list(cookie, query)).status).toBe(400);
    });
  });
  describe("goals written in points", () => {
    it("keeps every point, in order, for the goal, the strategy and the criteria", async () => {
      const res = await addGoal(
        "ana",
        await signIn(teacherOne, WRITER),
        goal({ goal_points: ["Greets a classmate", "Waits for a turn"], strategy_points: ["Picture cards", "A short routine", "A reminder at the door"], criteria_points: ["Four days of five", "For two weeks"] }),
      );

      expect(res.status).toBe(201);
      expect(res.body.data!.goals[0]!.current).toMatchObject({
        goal_points: ["Greets a classmate", "Waits for a turn"],
        strategy_points: ["Picture cards", "A short routine", "A reminder at the door"],
        criteria_points: ["Four days of five", "For two weeks"],
      });
      const row = await prismaClient.iepGoalVersion.findFirstOrThrow({ where: { goal: { plan: { student_id: ids.ana } } } });
      expect(row).toMatchObject({ goal_text: "Greets a classmate\nWaits for a turn", strategy_support: "Picture cards\nA short routine\nA reminder at the door" });
    });

    it("trims each point and accepts the most points and the longest point", async () => {
      const longest = "p".repeat(LIMITS.IEP_POINT_MAX);
      const res = await addGoal(
        "ana",
        await signIn(teacherOne, WRITER),
        goal({ goal_points: ["  Trimmed  "], strategy_points: Array.from({ length: LIMITS.IEP_POINTS_MAX }, (_, i) => (i === 0 ? longest : `Point ${i}`)) }),
      );

      expect(res.status).toBe(201);
      expect(res.body.data!.goals[0]!.current.goal_points).toEqual(["Trimmed"]);
      expect(res.body.data!.goals[0]!.current.strategy_points).toHaveLength(LIMITS.IEP_POINTS_MAX);
    });

    it("reads a goal written before points as one point for each line, and lets it get a version in points", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      const created = (await addGoal("ana", cookie)).body.data!;
      const goalId = created.goals[0]!.id;
      await prismaClient.iepGoalVersion.updateMany({
        where: { goal_id: goalId },
        data: { goal_text: "A long paragraph written the old way, with commas, that is one point.", strategy_support: "First idea\nSecond idea" },
      });

      const old = (await design("ana", cookie)).body.data!.goals[0]!.current;
      expect(old.goal_points).toEqual(["A long paragraph written the old way, with commas, that is one point."]);
      expect(old.strategy_points).toEqual(["First idea", "Second idea"]);
      const res = await reviseGoal(goalId, cookie, { ...goal({ strategy_points: ["First idea", "Second idea", "Third idea"] }), expected_lifecycle_version: 1 });
      expect(res.status).toBe(200);
      expect(res.body.data!.goals[0]!.history[0]!.strategy_points).toEqual(["First idea", "Second idea"]);
    });

    it("puts the points of the goal on lines in the snapshot of a report, as text", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie, goal({ goal_points: ["Greets a classmate", "Waits for a turn"] }));
      const row = await prismaClient.iepGoalVersion.findFirstOrThrow({ where: { goal: { plan: { student_id: ids.ana } } } });

      expect(row.goal_text.split("\n")).toEqual(["Greets a classmate", "Waits for a turn"]);
    });
  });

  describe("the same goal twice", () => {
    it("refuses a goal with the same words over days that overlap one that is active, and says to change that one", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);

      const res = await addGoal("ana", cookie, goal({ effective_from: "2027-06-30", effective_to: "2027-12-31" }));

      expect(res).toEqual({ status: 400, body: { errors: IepErrorMessage.GOAL_DUPLICATE } });
      expect(await prismaClient.iepGoal.count({ where: { plan: { student_id: ids.ana } } })).toBe(1);
    });

    it("takes the same points in another order for the same goal", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie, goal({ goal_points: ["Greets a classmate", "Waits for a turn"] }));

      const res = await addGoal("ana", cookie, goal({ goal_points: ["waits for a TURN", "Greets a classmate"] }));

      expect(res).toEqual({ status: 400, body: { errors: IepErrorMessage.GOAL_DUPLICATE } });
      expect((await addGoal("ana", cookie, goal({ goal_points: ["Greets a classmate"] }))).status).toBe(201);
    });

    it("compares the words without capitals or extra spaces", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie);

      const res = await addGoal("ana", cookie, goal({ goal_points: ["  GREETS a   classmate by name "] }));

      expect(res.status).toBe(400);
    });

    it("lets a goal with other words, or on days that do not overlap, or after the first was achieved, be added", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      const first = (await addGoal("ana", cookie)).body.data!;

      expect((await addGoal("ana", cookie, goal({ goal_points: ["Asks for a break"] }))).status).toBe(201);
      expect((await addGoal("ana", cookie, goal({ effective_from: "2027-07-01", effective_to: "2027-12-31" }))).status).toBe(201);
      await prismaClient.iepGoal.update({ where: { id: first.goals[0]!.id }, data: { status: "ACHIEVED" } });
      expect((await addGoal("ana", cookie, goal({ effective_from: "2026-09-01", effective_to: "2026-09-30" }))).status).toBe(201);
    });

    it("lets only one of two identical goals sent at the same time in", async () => {
      const cookie = await signIn(teacherOne, WRITER);

      const results = await Promise.all([1, 2].map(() => addGoal("ana", cookie)));

      const statuses = results.map((result) => result.status).sort();
      expect(statuses[0]).toBe(201);
      expect(statuses[1] === 400 || statuses[1] === 409).toBe(true);
      expect(await prismaClient.iepGoal.count({ where: { plan: { student_id: ids.ana } } })).toBe(1);
    });

    it("refuses a new version that turns a goal into one that is already there, but not one that only keeps its own words", async () => {
      const cookie = await signIn(teacherOne, WRITER);
      const created = (await addGoal("ana", cookie)).body.data!;
      const second = (await addGoal("ana", cookie, goal({ goal_points: ["Asks for a break"] }))).body.data!.goals[1]!;

      expect((await reviseGoal(second.id, cookie, { ...goal({ goal_points: ["greets a classmate by name"] }), expected_lifecycle_version: 1 })).status).toBe(400);
      expect((await reviseGoal(created.goals[0]!.id, cookie, { ...goal({ strategy_points: ["Picture cards and a song"] }), expected_lifecycle_version: 1 })).status).toBe(200);
    });
  });

  describe("deleting a plan", () => {
    const remove = (student: string, cookie: string, version: number) => call<IepDesignResponse>("DELETE", `/api/iep/students/${ids[student]}/plan?expected_version=${version}`, cookie);
    const planned = async (ready = false) => {
      const created = (await addGoal("ana", await signIn(teacherOne, WRITER))).body.data!;
      if (!ready) return created.version;
      return (await readiness("ana", await signIn(coordinator, MANAGER), { expected_version: created.version, readiness: "READY" })).body.data!.version;
    };
    const write = async () => {
      const author = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacherOne.sub } });
      await prismaClient.iepWeeklyEvidence.create({ data: { student_id: ids.ana!, week_starting: new Date("2026-09-14T00:00:00Z"), author_id: author.id } });
    };

    it("lets the SE teacher delete a draft plan with all its goals, and the student starts again at no plan", async () => {
      const version = await planned();

      const res = await remove("ana", await signIn(teacherOne, WRITER), version);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ plan_status: IepPlanStatus.NOT_STARTED, version: 0, goals: [], can_delete_plan: false });
      expect(await prismaClient.iepPlan.count({ where: { student_id: ids.ana } })).toBe(0);
      expect(await prismaClient.iepGoal.count({ where: { plan: { student_id: ids.ana } } })).toBe(0);
    });

    it("keeps a note with the student, with the earlier log of the plan", async () => {
      const version = await planned();
      const coordinatorCookie = await signIn(coordinator, MANAGER);

      await remove("ana", coordinatorCookie, version);

      const notes = await prismaClient.iepChange.findMany({ where: { student_id: ids.ana }, orderBy: { created_at: "asc" } });
      expect(notes.map((note) => note.action)).toContain("PLAN_CREATED");
      const deleted = notes.find((note) => note.action === "PLAN_DELETED")!;
      expect(deleted).toMatchObject({ plan_id: null, reason: "Deleted a plan with 1 goal" });
    });

    it("lets the coordinator delete a plan that is ready, but not the teacher", async () => {
      const version = await planned(true);

      expect(await remove("ana", await signIn(teacherOne, WRITER), version)).toEqual({ status: 403, body: { errors: IepErrorMessage.PLAN_DELETE_DENIED } });
      expect((await remove("ana", await signIn(coordinator, MANAGER), version)).status).toBe(200);
    });

    it("says beforehand who may, and not for a plan that is ready for a teacher", async () => {
      await planned();
      expect((await design("ana", await signIn(teacherOne, WRITER))).body.data!.can_delete_plan).toBe(true);
      expect((await design("ana", await signIn(coordinator, MANAGER))).body.data!.can_delete_plan).toBe(true);
      expect((await design("ana", await signIn(teacherOne, READER))).body.data!.can_delete_plan).toBe(false);

      await readiness("ana", await signIn(coordinator, MANAGER), { expected_version: 1, readiness: "READY" });
      expect((await design("ana", await signIn(teacherOne, WRITER))).body.data!.can_delete_plan).toBe(false);
      expect((await design("ana", await signIn(coordinator, MANAGER))).body.data!.can_delete_plan).toBe(true);
    });

    it("refuses someone who may not write for the student", async () => {
      const version = await planned();

      expect((await remove("ana", await signIn(teacherTwo, WRITER), version)).status).toBe(403);
      expect((await remove("ana", await signIn(teacherOne, READER), version)).status).toBe(403);
      expect((await remove("ana", await signIn(coordinatorSecondary, MANAGER, SECONDARY), version)).status).toBe(403);
      expect(await prismaClient.iepPlan.count({ where: { student_id: ids.ana } })).toBe(1);
    });

    it("refuses once weekly evidence exists, for the coordinator too, and the design stops offering it", async () => {
      const version = await planned();
      await write();
      try {
        const coordinatorCookie = await signIn(coordinator, MANAGER);

        expect(await remove("ana", coordinatorCookie, version)).toEqual({ status: 409, body: { errors: IepErrorMessage.PLAN_HAS_ACTIVITY } });
        expect((await design("ana", coordinatorCookie)).body.data!.can_delete_plan).toBe(false);
        expect(await prismaClient.iepPlan.count({ where: { student_id: ids.ana } })).toBe(1);
      } finally {
        await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: ids.ana! } });
      }
    });

    it("refuses a plan read at an older version, a student with no plan, and a bad version", async () => {
      const version = await planned();
      const cookie = await signIn(teacherOne, WRITER);
      await addGoal("ana", cookie, goal({ goal_points: ["Asks for a break"] }));

      expect(await remove("ana", cookie, version)).toEqual({ status: 409, body: { errors: IepErrorMessage.VERSION_CONFLICT } });
      expect((await remove("ana", cookie, 0)).status).toBe(400);
      await prismaClient.iepPlan.deleteMany({ where: { student_id: ids.ana } });
      expect(await remove("ana", cookie, 1)).toEqual({ status: 404, body: { errors: IepErrorMessage.NO_PLAN } });
    });
  });
});
