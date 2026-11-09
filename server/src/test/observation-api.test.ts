import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { AuthErrorMessage } from "../constants/auth";
import { ObservationErrorMessage } from "../constants/observation";
import { FedcRating, ObservationStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AssignmentDetailResponse, AssignmentListResponse, AssignmentResponse, DefinitionResponse, FedcObservationResponse, ObservationHistoryItem } from "../model/observation-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { addDays, today } from "./attendance-fixtures";
import { centralClass, deleteAllTestData, findTestClasses, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, testLabel, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const coordinator = people.create("obs-coordinator");
const seTeacher = people.create("obs-se");
const otherTeacher = people.create("obs-se-other");
const secondaryHead = people.create("obs-secondary-head");
const orgReader = people.create("obs-org-reader");
const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");

const MANAGE = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const SE = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD];
const RECORD_ONLY = [Permission.USE, Permission.OBSERVATION_RECORD];

const BODY = {
  milestones: [
    { id: 1, title: "Regulation", items: [{ id: "a", number: "1.1", text: "A" }, { id: "b", number: "1.2", text: "B" }] },
    { id: 2, title: "Engaging", items: [{ id: "c", number: "2.1", text: "C" }] },
  ],
};
const answers = (version: number, responses: unknown[], extra: Record<string, unknown> = {}) => ({
  expected_version: version,
  observation_date: today(),
  notes: null,
  responses,
  ...extra,
});
const ALL = [
  { item_id: "a", rating: FedcRating.ALWAYS },
  { item_id: "b", rating: FedcRating.SOMETIMES },
  { item_id: "c", rating: FedcRating.NEVER },
];

let studentId = "";
let secondaryStudentId = "";
let definitionId = "";
const key = testLabel("fedc");

async function signIn(person: TestPerson, permissions: Permission[], unit: string | null = PRIMARY) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await web.request(url, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }), origin: "http://localhost:5181" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const assignBody = (overrides: Record<string, unknown> = {}) => ({
  student_id: studentId,
  definition_id: definitionId,
  assigned_to_person_id: seTeacher.sub,
  due_date: addDays(today(), 7),
  notes: "First term",
  ...overrides,
});

async function assign(overrides: Record<string, unknown> = {}) {
  return call<AssignmentResponse>("POST", "/api/observation-assignments", await signIn(coordinator, MANAGE), assignBody(overrides));
}

async function cancelOpen() {
  await prismaClient.observationAssignment.updateMany({
    where: { student: { central_id: { in: [centralId("zara"), centralId("bima")] } }, status: { in: [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS] } },
    data: { status: ObservationStatus.CANCELLED },
  });
}

describe("observations", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("zara"),
      centralStudent("bima", { current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    FakeCentral.specialEducation([centralSpecialEducation("zara"), centralSpecialEducation("bima")]);
    await StudentSyncService.syncStudents();
    FakeCentral.supports([
      centralSupport("zara", "obs-se", { workforce_member: { ...centralSupport("zara", "obs-se").workforce_member, person_id: seTeacher.sub, email: seTeacher.email } }),
      centralSupport("bima", "obs-se", { workforce_member: { ...centralSupport("bima", "obs-se").workforce_member, person_id: seTeacher.sub, email: seTeacher.email } }),
    ]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("zara"), centralId("bima")] } } });
    studentId = students.find((student) => student.central_id === centralId("zara"))!.id;
    secondaryStudentId = students.find((student) => student.central_id === centralId("bima"))!.id;
    expect((await findTestClasses()).length).toBe(2);

    const created = await call<DefinitionResponse>("POST", "/api/observation-definitions", await signIn(coordinator, MANAGE), { key, type: "FEDC", title: "FEDC", body: BODY });
    definitionId = created.body.data!.id;
    expect((await call("POST", `/api/observation-definitions/${definitionId}/publish`, await signIn(coordinator, MANAGE))).status).toBe(200);
  });

  afterAll(async () => {
    FakeCentral.resetSupports();
    FakeCentral.specialEducation([]);
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("access", () => {
    it("returns 401 without a cookie", async () => {
      expect(await call("GET", "/api/observation-assignments")).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
    });

    it("needs a permission to list at all", async () => {
      expect((await call("GET", "/api/observation-assignments", await signIn(otherTeacher, [Permission.USE]))).status).toBe(403);
    });

    it("lets only managers assign, create instruments and cancel", async () => {
      const cookie = await signIn(seTeacher, SE);
      expect((await call("POST", "/api/observation-assignments", cookie, assignBody())).status).toBe(403);
      expect((await call("POST", "/api/observation-definitions", cookie, { key: testLabel("x"), type: "FEDC", title: "X", body: BODY })).status).toBe(403);
      expect((await call("POST", `/api/observation-definitions/${definitionId}/publish`, cookie)).status).toBe(403);
    });

    it("lets only the recording permission fill in", async () => {
      expect((await call("PUT", `/api/observation-assignments/${studentId}/fedc`, await signIn(coordinator, MANAGE), answers(0, []))).status).toBe(403);
    });
  });

  describe("instruments", () => {
    it("numbers versions of a key and lists only published ones to others", async () => {
      const second = await call<DefinitionResponse>("POST", "/api/observation-definitions", await signIn(coordinator, MANAGE), { key, type: "FEDC", title: "FEDC v2", body: BODY });
      expect(second.status).toBe(201);
      expect(second.body.data!.version).toBe(2);
      expect(second.body.data!.published).toBe(false);

      const mine = (await call<DefinitionResponse[]>("GET", "/api/observation-definitions", await signIn(coordinator, MANAGE))).body.data!.filter((row) => row.key === key);
      expect(mine.map((row) => row.version)).toEqual([2, 1]);
      const others = (await call<DefinitionResponse[]>("GET", "/api/observation-definitions", await signIn(seTeacher, SE))).body.data!.filter((row) => row.key === key);
      expect(others.map((row) => row.version)).toEqual([1]);
    });

    it("refuses to change or publish a published version", async () => {
      const cookie = await signIn(coordinator, MANAGE);
      expect((await call("PUT", `/api/observation-definitions/${definitionId}`, cookie, { title: "Changed", body: BODY })).status).toBe(409);
      expect((await call("POST", `/api/observation-definitions/${definitionId}/publish`, cookie)).status).toBe(409);
    });

    it("changes a draft version until it is published", async () => {
      const cookie = await signIn(coordinator, MANAGE);
      const draft = (await call<DefinitionResponse>("POST", "/api/observation-definitions", cookie, { key: testLabel("draft"), type: "FEDC", title: "Draft", body: BODY })).body.data!;
      const changed = await call<DefinitionResponse>("PUT", `/api/observation-definitions/${draft.id}`, cookie, { title: "Renamed", body: BODY });
      expect([changed.status, changed.body.data!.title]).toEqual([200, "Renamed"]);
    });

    it("refuses questions with repeated ids and keeps a key to one type", async () => {
      const cookie = await signIn(coordinator, MANAGE);
      const repeated = { milestones: [{ id: 1, title: "M", items: [{ id: "a", number: "1", text: "A" }, { id: "a", number: "2", text: "B" }] }] };
      expect((await call("POST", "/api/observation-definitions", cookie, { key: testLabel("dup"), type: "FEDC", title: "Dup", body: repeated })).status).toBe(400);
      expect((await call("POST", "/api/observation-definitions", cookie, { key: testLabel("extra"), type: "FEDC", title: "E", body: { ...BODY, scores: 1 } })).status).toBe(400);
    });

    it("does not assign an instrument that is not published", async () => {
      const draft = (await call<DefinitionResponse>("POST", "/api/observation-definitions", await signIn(coordinator, MANAGE), { key: testLabel("unpub"), type: "FEDC", title: "U", body: BODY })).body.data!;
      const res = await assign({ definition_id: draft.id });
      expect([res.status, res.body.errors]).toEqual([409, ObservationErrorMessage.DEFINITION_NOT_PUBLISHED]);
    });
  });

  describe("assigning", () => {
    it("assigns a teacher who supports the student", async () => {
      const res = await assign();
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: ObservationStatus.PENDING,
        student: { id: studentId },
        assigned_to: { person_id: seTeacher.sub },
        definition: { id: definitionId, version: 1 },
        due_date: addDays(today(), 7),
      });
      await cancelOpen();
    });

    it("refuses a teacher who does not support the student", async () => {
      const res = await assign({ assigned_to_person_id: otherTeacher.sub });
      expect([res.status, res.body.errors]).toEqual([400, ObservationErrorMessage.NOT_SUPPORTED_BY_TEACHER]);
    });

    it("refuses a second open observation of the same instrument for a student", async () => {
      expect((await assign()).status).toBe(201);
      const again = await assign();
      expect([again.status, again.body.errors]).toEqual([409, ObservationErrorMessage.ALREADY_ASSIGNED]);
      await cancelOpen();
      expect((await assign()).status).toBe(201);
      await cancelOpen();
    });

    it("refuses a due date in the past and unknown fields", async () => {
      expect((await assign({ due_date: addDays(today(), -1) })).status).toBe(400);
      expect((await assign({ status: ObservationStatus.COMPLETED })).status).toBe(400);
    });

    it("keeps a manager to the students of their unit", async () => {
      const cookie = await signIn(secondaryHead, MANAGE, SECONDARY);
      const own = await call("POST", "/api/observation-assignments", cookie, assignBody({ student_id: secondaryStudentId }));
      expect(own.status).toBe(201);
      await cancelOpen();
      expect((await call("POST", "/api/observation-assignments", cookie, assignBody())).status).toBe(403);
    });

    it("lets scope.organization manage every unit", async () => {
      const cookie = await signIn(orgReader, [...MANAGE, Permission.SCOPE_ORGANIZATION], null);
      const res = await call("POST", "/api/observation-assignments", cookie, assignBody({ student_id: secondaryStudentId }));
      expect(res.status).toBe(201);
      await cancelOpen();
    });

    it("keeps a record of who assigned", async () => {
      const row = (await assign()).body.data!;
      const changes = await prismaClient.observationChange.findMany({ where: { assignment_id: row.id } });
      expect(changes.map((change) => change.action)).toEqual(["ASSIGNED"]);
      await cancelOpen();
    });
  });

  describe("filling in", () => {
    let assignmentId = "";
    const url = () => `/api/observation-assignments/${assignmentId}/fedc`;

    beforeAll(async () => {
      await cancelOpen();
      assignmentId = (await assign()).body.data!.id;
    });

    it("saves a partial draft, moves to in progress and works out the points on the server", async () => {
      const cookie = await signIn(seTeacher, SE);
      const res = await call<FedcObservationResponse>("PUT", url(), cookie, answers(0, [ALL[0]!]));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ version: 1, total_score: 3, max_score: 9, milestone_scores: { "1": 3, "2": 0 } });
      const detail = (await call<AssignmentDetailResponse>("GET", `/api/observation-assignments/${assignmentId}`, cookie)).body.data!;
      expect([detail.status, detail.fedc?.version]).toEqual([ObservationStatus.IN_PROGRESS, 1]);
      expect(detail.definition.body.milestones).toHaveLength(2);
      expect(detail.can_record).toBe(true);
      expect((await call<AssignmentDetailResponse>("GET", `/api/observation-assignments/${assignmentId}`, await signIn(coordinator, MANAGE))).body.data!.can_record).toBe(false);
    });

    it("refuses points sent by the client", async () => {
      const cookie = await signIn(seTeacher, SE);
      const res = await call("PUT", url(), cookie, answers(1, [{ item_id: "a", rating: FedcRating.ALWAYS, score: 99 }]));
      expect(res.status).toBe(400);
    });

    it("refuses a stale version and keeps the newer draft", async () => {
      const cookie = await signIn(seTeacher, SE);
      const stale = await call("PUT", url(), cookie, answers(0, [ALL[2]!]));
      expect([stale.status, stale.body.errors]).toEqual([409, ObservationErrorMessage.VERSION_CONFLICT]);
      const fresh = await call<FedcObservationResponse>("PUT", url(), cookie, answers(1, [ALL[0]!, ALL[1]!]));
      expect([fresh.status, fresh.body.data!.version, fresh.body.data!.total_score]).toEqual([200, 2, 5]);
    });

    it("refuses another teacher, even one who may record", async () => {
      const res = await call("PUT", url(), await signIn(otherTeacher, SE), answers(2, ALL));
      expect([res.status, res.body.errors]).toEqual([403, ObservationErrorMessage.NOT_YOURS]);
    });

    it("hides the draft from everyone but its teacher", async () => {
      const detail = (await call<AssignmentDetailResponse>("GET", `/api/observation-assignments/${assignmentId}`, await signIn(coordinator, MANAGE))).body.data!;
      expect([detail.status, detail.fedc]).toEqual([ObservationStatus.IN_PROGRESS, null]);
    });

    it("refuses an unknown question, a repeated one and a future date", async () => {
      const cookie = await signIn(seTeacher, SE);
      expect((await call("PUT", url(), cookie, answers(2, [{ item_id: "nope", rating: FedcRating.ALWAYS }]))).status).toBe(400);
      expect((await call("PUT", url(), cookie, answers(2, [ALL[0]!, ALL[0]!]))).status).toBe(400);
      expect((await call("PUT", url(), cookie, answers(2, [ALL[0]!], { observation_date: addDays(today(), 3) }))).status).toBe(400);
    });

    it("refuses to complete with a question left out", async () => {
      const res = await call("POST", `${url()}/complete`, await signIn(seTeacher, SE), answers(2, [ALL[0]!, ALL[1]!]));
      expect([res.status, res.body.errors]).toEqual([400, ObservationErrorMessage.INCOMPLETE]);
    });

    it("completes, locks the answer and shows it in the history of the student", async () => {
      const cookie = await signIn(seTeacher, RECORD_ONLY.concat(Permission.OBSERVATION_READ));
      const done = await call<FedcObservationResponse>("POST", `${url()}/complete`, cookie, answers(2, ALL, { notes: "Calm today" }));
      expect(done.status).toBe(200);
      expect(done.body.data).toMatchObject({ total_score: 6, max_score: 9, notes: "Calm today", milestone_scores: { "1": 5, "2": 1 } });
      expect(done.body.data!.completed_at).not.toBeNull();

      const again = await call("PUT", url(), cookie, answers(3, ALL));
      expect([again.status, again.body.errors]).toEqual([409, ObservationErrorMessage.NOT_OPEN]);
      expect((await call("POST", `${url()}/complete`, cookie, answers(3, ALL))).status).toBe(409);

      const history = await call<ObservationHistoryItem[]>("GET", `/api/students/${studentId}/fedc-observations`, await signIn(coordinator, MANAGE));
      expect(history.body.data!.map((item) => item.fedc.total_score)).toEqual([6]);
      const detail = (await call<AssignmentDetailResponse>("GET", `/api/observation-assignments/${assignmentId}`, await signIn(coordinator, MANAGE))).body.data!;
      expect([detail.status, detail.fedc?.total_score]).toEqual([ObservationStatus.COMPLETED, 6]);
    });

    it("records every step", async () => {
      const changes = await prismaClient.observationChange.findMany({ where: { assignment_id: assignmentId }, orderBy: { created_at: "asc" } });
      // The coordinator read the finished answers (history and detail), logged once within the dedupe window.
      expect(changes.map((change) => change.action)).toEqual(["ASSIGNED", "DRAFT_SAVED", "DRAFT_SAVED", "COMPLETED", "VIEWED"]);
    });

    it("lets a stale first save lose to the one that came first", async () => {
      await cancelOpen();
      const fresh = (await assign()).body.data!;
      const cookie = await signIn(seTeacher, SE);
      const target = `/api/observation-assignments/${fresh.id}/fedc`;
      const results = await Promise.all([call("PUT", target, cookie, answers(0, [ALL[0]!])), call("PUT", target, cookie, answers(0, [ALL[1]!]))]);
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      await cancelOpen();
    });
  });

  describe("cancelling", () => {
    it("needs a reason and ends the assignment", async () => {
      await cancelOpen();
      const row = (await assign()).body.data!;
      const cookie = await signIn(coordinator, MANAGE);
      expect((await call("POST", `/api/observation-assignments/${row.id}/cancel`, cookie, { reason: "" })).status).toBe(400);
      const res = await call<AssignmentResponse>("POST", `/api/observation-assignments/${row.id}/cancel`, cookie, { reason: "Student left" });
      expect(res.body.data).toMatchObject({ status: ObservationStatus.CANCELLED, cancellation_reason: "Student left" });
      expect((await call("POST", `/api/observation-assignments/${row.id}/cancel`, cookie, { reason: "Again" })).status).toBe(409);
      const fill = await call("PUT", `/api/observation-assignments/${row.id}/fedc`, await signIn(seTeacher, SE), answers(0, [ALL[0]!]));
      expect(fill.status).toBe(409);
    });

    it("keeps a manager of another unit out", async () => {
      await cancelOpen();
      const row = (await assign()).body.data!;
      expect((await call("POST", `/api/observation-assignments/${row.id}/cancel`, await signIn(secondaryHead, MANAGE, SECONDARY), { reason: "No" })).status).toBe(403);
      await cancelOpen();
    });
  });

  describe("listing and reading", () => {
    beforeAll(async () => {
      await cancelOpen();
      await assign();
    });

    const list = async (cookie: string, query = "") => (await call<AssignmentListResponse>("GET", `/api/observation-assignments${query}`, cookie)).body.data!;
    const ownItems = (page: AssignmentListResponse) => page.items.filter((item) => [studentId, secondaryStudentId].includes(item.student.id));

    it("shows a teacher their own assignments, with or without the read permission", async () => {
      for (const permissions of [SE, RECORD_ONLY]) {
        const page = await list(await signIn(seTeacher, permissions), `?status=${ObservationStatus.PENDING}`);
        expect(ownItems(page).every((item) => item.assigned_to.person_id === seTeacher.sub)).toBe(true);
        expect(ownItems(page).length).toBeGreaterThan(0);
      }
    });

    it("shows nothing to a teacher without any assignment", async () => {
      expect(ownItems(await list(await signIn(otherTeacher, RECORD_ONLY)))).toEqual([]);
    });

    it("shows a reader the unit only, and every unit with scope.organization", async () => {
      const ofStudent = `?student_id=${studentId}&status=${ObservationStatus.PENDING}`;
      expect((await list(await signIn(secondaryHead, MANAGE, SECONDARY), ofStudent)).items).toEqual([]);
      expect((await list(await signIn(orgReader, [...MANAGE, Permission.SCOPE_ORGANIZATION], null), ofStudent)).items).toHaveLength(1);
      expect((await list(await signIn(coordinator, MANAGE), ofStudent)).items).toHaveLength(1);
    });

    it("hides an assignment of another unit when read by id", async () => {
      const row = ownItems(await list(await signIn(coordinator, MANAGE)))[0]!;
      const res = await call("GET", `/api/observation-assignments/${row.id}`, await signIn(secondaryHead, MANAGE, SECONDARY));
      expect(res.status).toBe(404);
    });

    it("keeps the history of a student to people who may read the student", async () => {
      expect((await call("GET", `/api/students/${studentId}/fedc-observations`, await signIn(secondaryHead, MANAGE, SECONDARY))).status).toBe(403);
      expect((await call("GET", `/api/students/${studentId}/fedc-observations`, await signIn(seTeacher, RECORD_ONLY))).status).toBe(403);
      expect((await call("GET", `/api/students/${studentId}/fedc-observations`, await signIn(seTeacher, SE))).status).toBe(200);
      expect((await call("GET", `/api/students/${centralId("none")}/fedc-observations`, await signIn(coordinator, MANAGE))).status).toBe(400);
    });

    it("lists the teachers who support a student, for managers of the unit only", async () => {
      const url = `/api/students/${studentId}/support-teachers`;
      const ok = await call<{ person_id: string; name: string; email: string }[]>("GET", url, await signIn(coordinator, MANAGE));
      expect(ok.body.data!.map((teacher) => teacher.person_id)).toEqual([seTeacher.sub]);
      expect((await call("GET", url, await signIn(secondaryHead, MANAGE, SECONDARY))).status).toBe(403);
      expect((await call("GET", url, await signIn(seTeacher, SE))).status).toBe(403);
    });

    it("filters by status and pages", async () => {
      const cookie = await signIn(coordinator, MANAGE);
      expect((await call("GET", "/api/observation-assignments?status=NOPE", cookie)).status).toBe(400);
      const page = await list(cookie, `?status=${ObservationStatus.PENDING}&size=1&page=1`);
      expect(page.items.length).toBeLessThanOrEqual(1);
      expect(page.paging.size).toBe(1);
    });
  });
});
