import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { AuthErrorMessage } from "../constants/auth";
import { FedcRating, ObservationAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AssignmentResponse, DefinitionResponse, ObservationAuditResponse } from "../model/observation-model";
import type { AuditSummaryResponse } from "../model/audit-summary-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { addDays, today } from "./attendance-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, testLabel, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const coordinator = people.create("oaud-coordinator");
const teacher = people.create("oaud-teacher");
const reader = people.create("oaud-reader");
const auditor = people.create("oaud-auditor");
const secondaryAuditor = people.create("oaud-auditor-b");
const orgAuditor = people.create("oaud-auditor-org");
const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");

const MANAGE = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const TEACHER = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD];
const AUDIT = [Permission.USE, Permission.AUDIT_READ];
const MANAGE_ALL = [...MANAGE, Permission.SCOPE_ORGANIZATION];
const BODY = { milestones: [{ id: 1, title: "M", items: [{ id: "a", number: "1", text: "A" }] }] };
const key = testLabel("audit-fedc");

let zara = "";
let bima = "";
let definitionId = "";

async function signIn(person: TestPerson, permissions: Permission[], unit: string | null = PRIMARY) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(method: string, url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, {
    method,
    headers: { cookie, origin: "http://localhost:5181", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const range = () => `from=${addDays(today(), -2)}&to=${today()}`;
const audit = async (cookie: string, extra = "") => call<ObservationAuditResponse>("GET", `/api/observation-audit?${range()}${extra}`, cookie);
const ownItems = (res: { body: { data?: ObservationAuditResponse } }) => res.body.data!.items.filter((item) => [zara, bima].includes(item.student.id));

async function assign(studentId: string, person: TestPerson) {
  const res = await call<AssignmentResponse>(
    "POST",
    "/api/observation-assignments",
    await signIn(coordinator, MANAGE_ALL, null),
    { student_id: studentId, definition_id: definitionId, assigned_to_person_id: person.sub, due_date: addDays(today(), 5), notes: null },
  );
  expect(res.status).toBe(201);
  return res.body.data!.id;
}

describe("observation audit log", () => {
  let zaraAssignment = "";

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("zara"), centralStudent("bima", { current_class_id: centralId("b"), current_class: "Class b" })]);
    FakeCentral.specialEducation([centralSpecialEducation("zara"), centralSpecialEducation("bima")]);
    await StudentSyncService.syncStudents();
    const member = { ...centralSupport("zara", "oaud-se").workforce_member, person_id: teacher.sub, email: teacher.email };
    FakeCentral.supports([centralSupport("zara", "oaud-se", { workforce_member: member }), centralSupport("bima", "oaud-se", { workforce_member: member })]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("zara"), centralId("bima")] } } });
    zara = students.find((student) => student.central_id === centralId("zara"))!.id;
    bima = students.find((student) => student.central_id === centralId("bima"))!.id;

    const cookie = await signIn(coordinator, MANAGE_ALL, null);
    definitionId = (await call<DefinitionResponse>("POST", "/api/observation-definitions", cookie, { key, type: "FEDC", title: "FEDC", body: BODY })).body.data!.id;
    await call("POST", `/api/observation-definitions/${definitionId}/publish`, cookie);

    zaraAssignment = await assign(zara, teacher);
    await assign(bima, teacher);
    const teacherCookie = await signIn(teacher, TEACHER);
    const answers = { expected_version: 0, observation_date: today(), notes: null, responses: [{ item_id: "a", rating: FedcRating.ALWAYS }] };
    expect((await call("PUT", `/api/observation-assignments/${zaraAssignment}/fedc`, teacherCookie, answers)).status).toBe(200);
    expect((await call("POST", `/api/observation-assignments/${zaraAssignment}/fedc/complete`, teacherCookie, { ...answers, expected_version: 1 })).status).toBe(200);
  });

  afterAll(async () => {
    FakeCentral.resetSupports();
    FakeCentral.specialEducation([]);
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("who may read it", () => {
    it("returns 401 without a cookie", async () => {
      const res = await web.request(`/api/observation-audit?${range()}`);
      expect([res.status, ((await res.json()) as { errors: string }).errors]).toEqual([401, AuthErrorMessage.UNAUTHORIZED]);
    });

    it("needs the audit permission, not an observation one", async () => {
      expect((await audit(await signIn(coordinator, MANAGE, null))).status).toBe(403);
      expect((await audit(await signIn(auditor, [Permission.USE, Permission.OBSERVATION_READ]))).status).toBe(403);
      expect((await audit(await signIn(teacher, [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD]))).status).toBe(403);
      expect((await audit(await signIn(auditor, AUDIT))).status).toBe(200);
    });

    it("lets an auditor read it without any right to read the answers", async () => {
      const cookie = await signIn(auditor, AUDIT);
      expect((await call("GET", `/api/observation-assignments/${zaraAssignment}`, cookie)).status).toBe(403);
      expect(ownItems(await audit(cookie)).length).toBeGreaterThan(0);
    });
  });

  describe("what it holds", () => {
    it("summarizes attendance and observation audit activity by week without exposing rows", async () => {
      const res = await call<AuditSummaryResponse>("GET", "/api/audit-summary", await signIn(auditor, AUDIT));
      expect(res.status).toBe(200);
      expect(res.body.data!.attendance).toHaveLength(8);
      expect(res.body.data!.observations).toHaveLength(8);
      expect(res.body.data!.observations.reduce((sum, week) => sum + week.assigned + week.draft_saved + week.completed, 0)).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(res.body.data)).not.toContain("zara");
    });

    it("keeps audit summary to the auditor unit unless scope.organization is present", async () => {
      const primary = (await call<AuditSummaryResponse>("GET", "/api/audit-summary", await signIn(auditor, AUDIT, PRIMARY))).body.data!;
      const all = (await call<AuditSummaryResponse>("GET", "/api/audit-summary", await signIn(orgAuditor, [...AUDIT, Permission.SCOPE_ORGANIZATION], null))).body.data!;
      const total = (data: AuditSummaryResponse) => data.observations.reduce((sum, week) => sum + week.assigned, 0);
      expect(total(all)).toBeGreaterThan(total(primary));
    });

    it("lists each step with who, which student and which instrument, newest first", async () => {
      const items = ownItems(await audit(await signIn(auditor, AUDIT), `&size=100`)).filter((item) => item.student.id === zara);

      expect(items.map((item) => item.action).reverse()).toEqual([ObservationAction.ASSIGNED, ObservationAction.DRAFT_SAVED, ObservationAction.COMPLETED]);
      expect(items[0]).toMatchObject({ changed_by: teacher.email, assignment_id: zaraAssignment, student: { id: zara }, definition: { title: "FEDC", version: 1 } });
      expect(items.find((item) => item.action === ObservationAction.ASSIGNED)!.changed_by).toBe(coordinator.email);
    });

    it("logs someone else reading the answers, once within a few minutes", async () => {
      await prismaClient.studentSupport.updateMany({ where: { student_id: zara }, data: { member_person_id: reader.sub } });
      try {
        const cookie = await signIn(reader, TEACHER);
        for (let n = 0; n < 3; n += 1) expect((await call("GET", `/api/observation-assignments/${zaraAssignment}`, cookie)).status).toBe(200);
        expect((await call("GET", `/api/students/${zara}/fedc-observations`, cookie)).status).toBe(200);
      } finally {
        await prismaClient.studentSupport.updateMany({ where: { student_id: zara }, data: { member_person_id: teacher.sub } });
      }

      const views = ownItems(await audit(await signIn(auditor, AUDIT), `&action=VIEWED&search=${reader.email}`));
      expect(views).toHaveLength(1);
      expect(views[0]).toMatchObject({ action: ObservationAction.VIEWED, changed_by: reader.email, student: { id: zara } });
    });

    it("does not log the teacher reading their own answers, nor a draft nobody else can see", async () => {
      const before = await prismaClient.observationChange.count({ where: { action: ObservationAction.VIEWED, changed_by: { email: teacher.email } } });
      const cookie = await signIn(teacher, TEACHER);
      await call("GET", `/api/observation-assignments/${zaraAssignment}`, cookie);
      await call("GET", `/api/students/${zara}/fedc-observations`, cookie);
      const bimaRow = await prismaClient.observationAssignment.findFirstOrThrow({ where: { student_id: bima } });
      await call("GET", `/api/observation-assignments/${bimaRow.id}`, await signIn(coordinator, MANAGE_ALL, null));

      expect(await prismaClient.observationChange.count({ where: { action: ObservationAction.VIEWED, changed_by: { email: teacher.email } } })).toBe(before);
      expect(await prismaClient.observationChange.count({ where: { assignment_id: bimaRow.id, action: ObservationAction.VIEWED } })).toBe(0);
    });
  });

  describe("filters, paging and reach", () => {
    it("filters by action and searches all related data", async () => {
      const cookie = await signIn(auditor, AUDIT);
      expect(ownItems(await audit(cookie, "&action=ASSIGNED")).every((item) => item.action === ObservationAction.ASSIGNED)).toBe(true);
      const byTeacher = ownItems(await audit(cookie, `&search=${teacher.email.toUpperCase()}`));
      expect(byTeacher.length).toBeGreaterThan(0);
      expect(ownItems(await audit(cookie, "&search=Student+zara")).every((item) => item.student.id === zara)).toBe(true);
      expect(ownItems(await audit(cookie, "&search=Class+b")).every((item) => item.student.id === bima)).toBe(true);
      expect(ownItems(await audit(cookie, "&search=FEDC")).length).toBeGreaterThan(0);
      expect(ownItems(await audit(cookie, "&search=completed")).every((item) => item.action === ObservationAction.COMPLETED)).toBe(true);
      expect(ownItems(await audit(cookie, "&search=nobody-at-all"))).toEqual([]);
    });

    it("searches the actor's Central name", async () => {
      await prismaClient.user.update({ where: { central_person_id: teacher.sub }, data: { full_name: "Support Teacher" } });
      const items = ownItems(await audit(await signIn(auditor, AUDIT), "&search=Support+Teacher"));

      expect(items.length).toBeGreaterThan(0);
      expect(items.every((item) => item.changed_by_name === "Support Teacher")).toBe(true);
    });

    it("pages", async () => {
      const res = await audit(await signIn(auditor, AUDIT), "&size=1&page=2");
      expect(res.body.data!.items).toHaveLength(1);
      expect(res.body.data!.paging).toMatchObject({ page: 2, size: 1 });
      expect(res.body.data!.paging.total).toBeGreaterThan(2);
    });

    it("keeps an auditor to the students of their unit, and scope.organization to none", async () => {
      expect([...new Set(ownItems(await audit(await signIn(auditor, AUDIT, PRIMARY), "&size=100")).map((item) => item.student.id))]).toEqual([zara]);
      expect([...new Set(ownItems(await audit(await signIn(secondaryAuditor, AUDIT, SECONDARY), "&size=100")).map((item) => item.student.id))]).toEqual([bima]);
      const all = ownItems(await audit(await signIn(orgAuditor, [...AUDIT, Permission.SCOPE_ORGANIZATION], null), "&size=100"));
      expect(new Set(all.map((item) => item.student.id))).toEqual(new Set([zara, bima]));
    });

    it("only covers the range asked for", async () => {
      const old = `from=${addDays(today(), -40)}&to=${addDays(today(), -30)}`;
      const res = await call<ObservationAuditResponse>("GET", `/api/observation-audit?${old}`, await signIn(auditor, AUDIT));
      expect(ownItems(res)).toEqual([]);
    });

    it.each([
      ["a bad action", `${"from=" + addDays(today(), -1)}&to=${today()}&action=NOPE`],
      ["a range that is backwards", `from=${today()}&to=${addDays(today(), -1)}`],
      ["a range longer than three months", `from=${addDays(today(), -120)}&to=${today()}`],
      ["a page that is not a number", `${range()}&page=x`],
      ["an unknown field", `${range()}&student_id=1`],
    ])("refuses %s", async (_label, query) => {
      expect((await call("GET", `/api/observation-audit?${query}`, await signIn(auditor, AUDIT))).status).toBe(400);
    });
  });
});
