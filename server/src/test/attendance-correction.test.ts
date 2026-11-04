import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceErrorMessage, CorrectionErrorMessage } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { AttendanceCorrectionStatus, AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AttendanceDayResponse } from "../model/attendance-model";
import type { CorrectionCountsResponse, CorrectionListResponse } from "../model/attendance-correction-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { lastSchoolDay, syncYearAroundToday } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { APPROVER, decideCorrection, requestCorrection } from "./correction-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("corr-homeroom");
const homeroomOther = people.create("corr-homeroom-b");
const subjectTeacher = people.create("corr-subject");
const manager = people.create("corr-manager");
const approver = people.create("corr-approver");
const approverSecondary = people.create("corr-approver-b");
const approverWide = people.create("corr-approver-wide");
const reader = people.create("corr-reader");
const both = people.create("corr-both");

const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");
const SECONDARY_GRADE = { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" };
const TEACHER = [Permission.USE, Permission.ATTENDANCE_RECORD];
const MANAGE = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
// An approver whose reach is the unit on their Central profile.
const UNIT_APPROVER = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE];

// Someone who may ask (manage) and decide (approve), to show they can not decide their own.
const BOTH = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE, Permission.ATTENDANCE_APPROVE];

let classIds: Record<string, string> = {};
let studentIds: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[], unit?: string) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function get<T>(path: string, cookie?: string) {
  const res = await web.request(path, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

// A POST needs a JSON body (an empty object will do): without a content type the CSRF check treats it as a form.
const post = async <T>(path: string, cookie: string, body: unknown = {}) => {
  const res = await web.request(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
};

const list = (query: string, cookie: string) => get<CorrectionListResponse>(`/api/attendance/corrections?${query}`, cookie);
const counts = (cookie: string) => get<CorrectionCountsResponse>("/api/attendance/corrections/counts", cookie);
const dayOf = (label: string, cookie: string) => get<AttendanceDayResponse>(`/api/classes/${classIds[label]}/attendance?date=${lastSchoolDay()}`, cookie);

const sick = (student = "ana", reason = "Parent called later") => ({
  date: lastSchoolDay(),
  student_id: studentIds[student]!,
  status: AttendanceStatus.SICK,
  notes: "Flu",
  reason,
});

async function submitDay(label: string, student: string, teacher: TestPerson) {
  const cookie = await signIn(teacher, TEACHER, label === "a" ? PRIMARY : SECONDARY);
  const res = await web.request(`/api/classes/${classIds[label]}/attendance`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ date: lastSchoolDay(), expected_version: "0", records: [{ student_id: studentIds[student], status: AttendanceStatus.PRESENT }] }),
  });
  expect(res.status).toBe(200);
}

const record = (student: string) => prismaClient.attendanceRecord.findFirstOrThrow({ where: { student_id: studentIds[student] } });

describe("attendance correction requests", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b", SECONDARY_GRADE)]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "hr", homeroom.sub) }),
      centralAssignment("a", { workforce_member: memberFor(subjectTeacher.email, "st", subjectTeacher.sub) }),
      centralAssignment("b", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroomOther.email, "hr-b", homeroomOther.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("bo", { current_class_id: centralId("b"), current_class: "Class b" })]);
    await StudentSyncService.syncStudents();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));
    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("ana"), centralId("bo")] } } });
    studentIds = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
  });

  beforeEach(async () => {
    await prismaClient.attendanceCorrectionRequest.deleteMany({ where: { record: { class_id: { in: Object.values(classIds) } } } });
    await prismaClient.attendanceRecord.deleteMany({ where: { class_id: { in: Object.values(classIds) } } });
    await submitDay("a", "ana", homeroom);
    await submitDay("b", "bo", homeroomOther);
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("asking", () => {
    it("is refused without a Hub cookie", async () => {
      expect(await requestCorrection(classIds.a!, sick(), "")).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
    });

    it("lets the homeroom ask, and the answer says what changes and who asked", async () => {
      const res = await requestCorrection(classIds.a!, sick(), await signIn(homeroom, TEACHER, PRIMARY));

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: AttendanceCorrectionStatus.PENDING,
        attendance_date: lastSchoolDay(),
        class: { id: classIds.a },
        student: { id: studentIds.ana },
        previous: { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null },
        proposed: { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" },
        reason: "Parent called later",
        requested_by: { email: homeroom.email },
        decided_by: null,
        can_cancel: true,
        can_decide: false,
      });
      expect((await record("ana")).status).toBe(AttendanceStatus.PRESENT);
    });

    it("lets a manager ask too", async () => {
      expect((await requestCorrection(classIds.a!, sick(), await signIn(manager, MANAGE))).status).toBe(201);
    });

    it("lets only one request wait for a record, until it is decided", async () => {
      const cookie = await signIn(homeroom, TEACHER, PRIMARY);
      const first = await requestCorrection(classIds.a!, sick(), cookie);

      expect(await requestCorrection(classIds.a!, sick("ana", "Again"), cookie)).toEqual({ status: 409, body: { errors: CorrectionErrorMessage.PENDING_EXISTS } });
      expect((await requestCorrection(classIds.a!, sick("ana", "Again"), await signIn(manager, MANAGE))).status).toBe(409);
      expect((await dayOf("a", cookie)).body.data!.records[0]).toMatchObject({ can_edit: false, pending_correction: first.body.data!.id });

      await decideCorrection(first.body.data!.id, "reject", await signIn(approver, UNIT_APPROVER, PRIMARY), { note: "No" });
      expect((await requestCorrection(classIds.a!, sick("ana", "Again"), cookie)).status).toBe(201);
    });

    it("lets a record be asked about again after an approval, and after a cancel", async () => {
      const cookie = await signIn(homeroom, TEACHER, PRIMARY);
      const first = await requestCorrection(classIds.a!, sick(), cookie);
      await decideCorrection(first.body.data!.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), {});
      const second = await requestCorrection(classIds.a!, { ...sick(), status: AttendanceStatus.PRESENT, notes: null, reason: "Back at school" }, cookie);
      expect(second.status).toBe(201);

      expect((await decideCorrection(second.body.data!.id, "cancel", cookie)).status).toBe(200);
      expect((await requestCorrection(classIds.a!, { ...sick(), status: AttendanceStatus.UNEXCUSED_ABSENCE, notes: null, reason: "Third" }, cookie)).status).toBe(201);
    });

    it("refuses a record that was never submitted, and values that match the saved ones", async () => {
      const cookie = await signIn(manager, MANAGE);
      await prismaClient.attendanceRecord.deleteMany({ where: { student_id: studentIds.ana } });

      expect(await requestCorrection(classIds.a!, sick(), cookie)).toEqual({ status: 400, body: { errors: CorrectionErrorMessage.NOT_SUBMITTED } });
      await submitDay("a", "ana", homeroom);
      expect(await requestCorrection(classIds.a!, { ...sick(), status: AttendanceStatus.PRESENT, notes: null }, cookie)).toEqual({
        status: 400,
        body: { errors: CorrectionErrorMessage.NO_CHANGE },
      });
    });

    it("refuses someone who does not teach the class or support the student", async () => {
      expect(await requestCorrection(classIds.a!, sick(), await signIn(subjectTeacher, TEACHER, PRIMARY))).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
      expect((await requestCorrection(classIds.a!, sick(), await signIn(homeroomOther, TEACHER, SECONDARY))).status).toBe(403);
      expect((await requestCorrection(classIds.a!, sick(), await signIn(reader, [Permission.USE, Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION]))).status).toBe(403);
    });

    it.each([
      ["no reason", { reason: undefined }],
      ["a blank reason", { reason: "   " }],
      ["a reason over the limit", { reason: "R".repeat(LIMITS.CORRECTION_REASON_MAX + 1) }],
      ["notes over the limit", { notes: "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1) }],
      ["Sick without notes", { notes: null }],
      ["minutes on a status that is not Late", { minutes_late: 5 }],
      ["a student that is not an id", { student_id: "x" }],
      ["a field it does not know", { extra: 1 }],
    ])("refuses %s", async (_label, change) => {
      const res = await requestCorrection(classIds.a!, { ...sick(), ...change }, await signIn(homeroom, TEACHER, PRIMARY));
      expect(res.status).toBe(400);
    });

    it("refuses a body that is not JSON", async () => {
      const res = await web.request(`/api/classes/${classIds.a}/attendance/corrections`, {
        method: "POST",
        headers: { cookie: await signIn(homeroom, TEACHER, PRIMARY), "content-type": "application/json" },
        body: "{",
      });
      expect(res.status).toBe(400);
    });
  });

  describe("deciding", () => {
    const ask = async (student = "ana", cookie?: string) =>
      (await requestCorrection(classIds[student === "ana" ? "a" : "b"]!, sick(student), cookie ?? (await signIn(student === "ana" ? homeroom : homeroomOther, TEACHER, student === "ana" ? PRIMARY : SECONDARY)))).body.data!;

    it("applies the request when it is approved: the record, the history with both people, and the decision", async () => {
      const asked = await ask();

      const res = await decideCorrection(asked.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), { note: "Seen the note" });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: AttendanceCorrectionStatus.APPROVED, decided_by: { email: approver.email }, decision_note: "Seen the note", can_cancel: false });
      expect(await record("ana")).toMatchObject({ status: AttendanceStatus.SICK, notes: "Flu" });
      const changes = await prismaClient.attendanceChange.findMany({ where: { record: { student_id: studentIds.ana } }, orderBy: { created_at: "asc" }, include: { changed_by: true, approved_by: true } });
      expect(changes).toHaveLength(2);
      expect(changes[1]).toMatchObject({ previous_status: AttendanceStatus.PRESENT, status: AttendanceStatus.SICK, reason: "Parent called later" });
      expect(changes[1]!.changed_by.email).toBe(homeroom.email);
      expect(changes[1]!.approved_by?.email).toBe(approver.email);
    });

    it("leaves the record alone when it is rejected, and needs a note for it", async () => {
      const asked = await ask();
      const cookie = await signIn(approver, UNIT_APPROVER, PRIMARY);

      expect((await decideCorrection(asked.id, "reject", cookie, {})).status).toBe(400);
      expect((await decideCorrection(asked.id, "reject", cookie, { note: "   " })).status).toBe(400);
      const res = await decideCorrection(asked.id, "reject", cookie, { note: "The student was there" });

      expect(res.body.data).toMatchObject({ status: AttendanceCorrectionStatus.REJECTED, decision_note: "The student was there" });
      expect((await record("ana")).status).toBe(AttendanceStatus.PRESENT);
      expect(await prismaClient.attendanceChange.count({ where: { record: { student_id: studentIds.ana } } })).toBe(1);
    });

    it("never lets someone decide their own request, even holding the permission", async () => {
      const cookie = await signIn(both, BOTH, PRIMARY);
      const own = (await requestCorrection(classIds.a!, sick(), cookie)).body.data!;

      expect(await decideCorrection(own.id, "approve", cookie, {})).toEqual({ status: 403, body: { errors: CorrectionErrorMessage.OWN_REQUEST } });
      expect((await decideCorrection(own.id, "reject", cookie, { note: "x" })).status).toBe(403);
    });

    it("needs attendance.approve, whatever else the person holds", async () => {
      const asked = await ask();

      for (const permissions of [TEACHER, MANAGE, [Permission.USE, Permission.AUDIT_READ]]) {
        const cookie = await signIn(reader, permissions, PRIMARY);
        expect(await decideCorrection(asked.id, "approve", cookie, {})).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
        expect((await decideCorrection(asked.id, "reject", cookie, { note: "x" })).status).toBe(403);
      }
      expect((await decideCorrection(asked.id, "approve", "", {})).status).toBe(401);
    });

    it("keeps an approver to the unit of their Central profile, unless they hold scope.organization", async () => {
      const asked = await ask();

      expect(await decideCorrection(asked.id, "approve", await signIn(approverSecondary, UNIT_APPROVER, SECONDARY), {})).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
      expect((await decideCorrection(asked.id, "approve", await signIn(approver, [...UNIT_APPROVER], undefined), {})).status).toBe(200);
      const other = await ask("bo");
      expect((await decideCorrection(other.id, "approve", await signIn(approverWide, APPROVER), {})).status).toBe(200);
    });

    it("refuses an unknown request, a bad id, and a request that was already decided or cancelled", async () => {
      const asked = await ask();
      const cookie = await signIn(approver, UNIT_APPROVER, PRIMARY);

      expect((await decideCorrection("2d3b0000-0000-4000-8000-000000000000", "approve", cookie, {})).status).toBe(404);
      expect((await decideCorrection("x", "approve", cookie, {})).status).toBe(400);
      await decideCorrection(asked.id, "approve", cookie, {});
      expect(await decideCorrection(asked.id, "approve", cookie, {})).toEqual({ status: 409, body: { errors: CorrectionErrorMessage.NOT_PENDING } });
      expect((await decideCorrection(asked.id, "reject", cookie, { note: "x" })).status).toBe(409);
      expect((await decideCorrection(asked.id, "cancel", await signIn(homeroom, TEACHER, PRIMARY))).status).toBe(409);
    });

    it("refuses to approve a request that went stale because the record changed", async () => {
      const asked = await ask();
      await prismaClient.attendanceRecord.update({ where: { id: (await record("ana")).id }, data: { notes: "Changed elsewhere", updated_at: new Date(Date.now() + 5000) } });

      const res = await decideCorrection(asked.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), {});

      expect(res).toEqual({ status: 409, body: { errors: CorrectionErrorMessage.STALE } });
      expect((await prismaClient.attendanceCorrectionRequest.findUniqueOrThrow({ where: { id: asked.id } })).status).toBe(AttendanceCorrectionStatus.PENDING);
      expect((await decideCorrection(asked.id, "reject", await signIn(approver, UNIT_APPROVER, PRIMARY), { note: "Ask again" })).status).toBe(200);
    });

    it("lets only the requester cancel", async () => {
      const asked = await ask();

      expect(await decideCorrection(asked.id, "cancel", await signIn(approver, UNIT_APPROVER, PRIMARY))).toEqual({ status: 403, body: { errors: CorrectionErrorMessage.NOT_YOURS } });
      const res = await decideCorrection(asked.id, "cancel", await signIn(homeroom, TEACHER, PRIMARY));

      expect(res.body.data).toMatchObject({ status: AttendanceCorrectionStatus.CANCELLED, can_cancel: false });
      expect((await record("ana")).status).toBe(AttendanceStatus.PRESENT);
    });

    it("changes the version of the day, so a save made before is refused", async () => {
      const asked = await ask();
      const before = (await dayOf("a", await signIn(homeroom, TEACHER, PRIMARY))).body.data!.version;

      await decideCorrection(asked.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), {});

      expect((await dayOf("a", await signIn(homeroom, TEACHER, PRIMARY))).body.data!.version).not.toBe(before);
    });
  });

  describe("saving a submitted record", () => {
    it("is refused for everyone, with or without the manage permission", async () => {
      const day = (await dayOf("a", await signIn(manager, MANAGE))).body.data!;
      const body = { date: lastSchoolDay(), expected_version: day.version, records: [{ student_id: studentIds.ana, status: AttendanceStatus.SICK, notes: "Flu" }] };

      for (const cookie of [await signIn(manager, MANAGE), await signIn(homeroom, TEACHER, PRIMARY)]) {
        const res = await web.request(`/api/classes/${classIds.a}/attendance`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
        expect(res.status).toBe(403);
        expect(((await res.json()) as { errors: string }).errors).toBe(AttendanceErrorMessage.ALREADY_SUBMITTED);
      }
      expect((await record("ana")).status).toBe(AttendanceStatus.PRESENT);
    });
  });

  describe("the lists", () => {
    it("shows my requests, pending and history, newest first in history", async () => {
      const cookie = await signIn(homeroom, TEACHER, PRIMARY);
      const first = (await requestCorrection(classIds.a!, sick(), cookie)).body.data!;
      await decideCorrection(first.id, "reject", await signIn(approver, UNIT_APPROVER, PRIMARY), { note: "No" });
      const second = (await requestCorrection(classIds.a!, sick("ana", "Again"), cookie)).body.data!;

      const pending = await list("scope=mine&view=pending", cookie);
      const history = await list("scope=mine&view=history", cookie);

      expect(pending.body.data!.items.map((item) => item.id)).toEqual([second.id]);
      expect(pending.body.data!.items[0]).toMatchObject({ can_cancel: true, can_decide: false });
      expect(history.body.data!.items.map((item) => [item.id, item.status])).toEqual([[first.id, AttendanceCorrectionStatus.REJECTED]]);
      expect(history.body.data!.paging).toEqual({ page: 1, size: LIMITS.AUDIT_PAGE_SIZE_DEFAULT, total: 1, total_pages: 1 });
    });

    it("shows nobody else's requests in my list", async () => {
      await requestCorrection(classIds.a!, sick(), await signIn(homeroom, TEACHER, PRIMARY));

      expect((await list("scope=mine&view=pending", await signIn(manager, MANAGE))).body.data!.items).toEqual([]);
    });

    it("shows an approver the requests of their unit that wait for them, never their own", async () => {
      await requestCorrection(classIds.a!, sick(), await signIn(homeroom, TEACHER, PRIMARY));
      await requestCorrection(classIds.b!, sick("bo"), await signIn(homeroomOther, TEACHER, SECONDARY));
      const own = await requestCorrection(classIds.a!, { ...sick("ana"), reason: "x" }, await signIn(both, BOTH, PRIMARY));
      expect(own.status).toBe(409);

      const unit = await list("scope=review&view=pending", await signIn(approver, UNIT_APPROVER, PRIMARY));
      const wide = await list("scope=review&view=pending", await signIn(approverWide, APPROVER));

      expect(unit.body.data!.items.map((item) => item.class.id)).toEqual([classIds.a!]);
      expect(unit.body.data!.items[0]).toMatchObject({ can_decide: true, can_cancel: false });
      expect(wide.body.data!.items.map((item) => item.class.id).sort()).toEqual([classIds.a!, classIds.b!].sort());
    });

    it("keeps a request I made out of my own review list", async () => {
      const cookie = await signIn(both, BOTH, PRIMARY);
      expect((await requestCorrection(classIds.a!, sick(), cookie)).status).toBe(201);

      expect((await list("scope=review&view=pending", cookie)).body.data!.items).toEqual([]);
      expect((await list("scope=mine&view=pending", cookie)).body.data!.items).toHaveLength(1);
    });

    it("refuses the review list without attendance.approve", async () => {
      expect(await list("scope=review", await signIn(manager, MANAGE))).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
    });

    it("pages the list and refuses bad queries", async () => {
      const cookie = await signIn(approver, UNIT_APPROVER, PRIMARY);
      await requestCorrection(classIds.a!, sick(), await signIn(homeroom, TEACHER, PRIMARY));

      expect((await list("scope=review&size=1&page=2", cookie)).body.data!.items).toEqual([]);
      for (const query of ["", "scope=other", "scope=mine&view=old", "scope=mine&page=0", "scope=mine&size=101", "scope=mine&x=1"]) {
        expect((await list(query, cookie)).status).toBe(400);
      }
    });
  });

  describe("the counts", () => {
    it("counts what waits for an approver and the decisions the requester has not seen", async () => {
      const teacher = await signIn(homeroom, TEACHER, PRIMARY);
      const asked = (await requestCorrection(classIds.a!, sick(), teacher)).body.data!;
      await requestCorrection(classIds.b!, sick("bo"), await signIn(homeroomOther, TEACHER, SECONDARY));

      expect((await counts(await signIn(approver, UNIT_APPROVER, PRIMARY))).body.data).toEqual({ to_review: 1, unseen_decided: 0 });
      expect((await counts(await signIn(approverWide, APPROVER))).body.data).toEqual({ to_review: 2, unseen_decided: 0 });
      expect((await counts(teacher)).body.data).toEqual({ to_review: 0, unseen_decided: 0 });

      await decideCorrection(asked.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), {});
      expect((await counts(teacher)).body.data).toEqual({ to_review: 0, unseen_decided: 1 });
      expect((await counts(await signIn(approver, UNIT_APPROVER, PRIMARY))).body.data).toEqual({ to_review: 0, unseen_decided: 0 });
    });

    it("stops counting a decision once the requester has seen the list", async () => {
      const teacher = await signIn(homeroom, TEACHER, PRIMARY);
      const asked = (await requestCorrection(classIds.a!, sick(), teacher)).body.data!;
      await decideCorrection(asked.id, "reject", await signIn(approver, UNIT_APPROVER, PRIMARY), { note: "No" });

      expect((await post<{ updated: number }>("/api/attendance/corrections/seen", teacher)).body.data).toEqual({ updated: 1 });

      expect((await counts(teacher)).body.data!.unseen_decided).toBe(0);
      expect((await list("scope=mine&view=history", teacher)).body.data!.items[0]!.seen).toBe(true);
      expect((await post<{ updated: number }>("/api/attendance/corrections/seen", teacher)).body.data).toEqual({ updated: 0 });
    });

    it("does not count a decision as seen for someone who did not make the request", async () => {
      const asked = (await requestCorrection(classIds.a!, sick(), await signIn(homeroom, TEACHER, PRIMARY))).body.data!;
      await decideCorrection(asked.id, "approve", await signIn(approver, UNIT_APPROVER, PRIMARY), {});

      await post("/api/attendance/corrections/seen", await signIn(manager, MANAGE));

      expect((await counts(await signIn(homeroom, TEACHER, PRIMARY))).body.data!.unseen_decided).toBe(1);
    });
  });
});
