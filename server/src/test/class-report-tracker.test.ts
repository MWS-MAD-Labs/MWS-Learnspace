import { ReviewBlock, WaitingAct, WaitingRole } from "../constants/iep-narrative";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ClassNarrativeStatus, ClassReportDeliveryState, ClassReportKind, ClassReportStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportTrackerItem, ClassReportTrackerResponse, WaitingReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId, findTestYears } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("tracker-homeroom");
const homeroomB = people.create("tracker-homeroom-b");
const artTeacher = people.create("tracker-art");
const mentor = people.create("tracker-mentor");
const coordinator = people.create("tracker-coordinator");
const principal = people.create("tracker-principal");
const outsider = people.create("tracker-outsider");
const writer = people.create("tracker-writer");
const nobody = people.create("tracker-nobody");
const reviewer = people.create("tracker-reviewer");
const COORDINATOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.REPORT_READ, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];

const signIn = (person: TestPerson, permissions: Permission[]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

async function tracker(person: TestPerson, permissions: Permission[], search = "?month=2026-11") {
  const res = await web.request(`/api/class-reports/tracker${search}`, { headers: { cookie: await signIn(person, permissions) } });
  return { status: res.status, body: (await res.json()) as { data?: ClassReportTrackerResponse; errors?: string } };
}

const ownItems = async (data?: ClassReportTrackerResponse) => {
  const ids = new Set((await findTestClasses()).map((row) => row.id));
  return data!.items.filter((item) => ids.has(item.class.id));
};
const byName = (items: ClassReportTrackerItem[], name: string) => items.find((item) => item.class.name === name)!;
const NO_HISTORY = { late: false, signed_off: false, waiting_for_me: false, trail: [] };
const EMPTY = { narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null, waiting_for: WaitingRole.HOMEROOM, ...NO_HISTORY };
const userId = async (person: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { email: person.email }, select: { id: true } })).id;

describe("the tracker of the reports of every class", () => {
  let semesterId = "";
  let unitId = "";
  let monthlyA = "";

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a"), centralClass("1b"), centralClass("1c")]);
    const placed = (name: string, pillar: string) => ({ subject: testSubject(name), subject_id: centralId(`tracker-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "tracker-homeroom", homeroom.sub) }),
      centralAssignment("1b", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroomB.email, "tracker-homeroom-b", homeroomB.sub) }),
      centralAssignment("1b", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(homeroomB.email, "tracker-homeroom-b", homeroomB.sub) }),
      centralAssignment("1b", { ...placed("Art", "ARTISTIC_ABILITY"), workforce_member: memberFor(artTeacher.email, "tracker-art", artTeacher.sub) }),
      centralAssignment("1b", { ...placed("Passion", "PASSION"), workforce_member: memberFor(mentor.email, "tracker-mentor", mentor.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    const classes = await findTestClasses();
    const idOf = (name: string) => classes.find((row) => row.name === name)!.id;
    unitId = (await prismaClient.class.findUniqueOrThrow({ where: { id: idOf("Class 1a") }, select: { grade: { select: { unit_id: true } } } })).grade.unit_id!;
    // The monthly report of 1b is opened by its homeroom teacher, which gives it its subjects.
    FakeCentral.grant(homeroomB.sub, { permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] });
    expect((await web.request(`/api/classes/${idOf("Class 1b")}/monthly-reports/2026-11`, { headers: { cookie: await hubCookie(homeroomB) } })).status).toBe(200);
    const subjectId = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) }, select: { id: true } })).id;
    semesterId = (await findTestYears())[0]!.semesters[0]!.id;
    await tracker(coordinator, COORDINATOR);
    const by = (await prismaClient.user.findFirstOrThrow({ where: { email: coordinator.email }, select: { id: true } })).id;
    const november = new Date("2026-11-01T00:00:00.000Z");
    const semesterStart = new Date("2026-07-13T00:00:00.000Z");
    monthlyA = (await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MONTHLY, month: november, status: ClassNarrativeStatus.EDITOR_REVIEW, review_phase: 1, created_by_id: by } })).id;
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MID_SEMESTER, month: semesterStart, semester_id: semesterId, status: ClassNarrativeStatus.APPROVED, created_by_id: by } });
    await prismaClient.classReport.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MID_SEMESTER, month: semesterStart, semester_id: semesterId, status: ClassReportStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT, send_on: new Date("2026-10-05T00:00:00.000Z"), created_by_id: by } });
    const monthlyB = await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1b"), kind: ClassReportKind.MONTHLY, month: november, status: ClassNarrativeStatus.DRAFT, created_by_id: by } });
    await prismaClient.classNarrativeSubject.create({ data: { narrative_id: monthlyB.id, subject_id: await subjectId("Math"), done_at: new Date() } });
    await prismaClient.classNarrativeSubject.create({ data: { narrative_id: monthlyB.id, subject_id: await subjectId("Art") } });
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1b"), kind: ClassReportKind.MID_SEMESTER, month: semesterStart, semester_id: semesterId, status: ClassNarrativeStatus.REVISION_REQUESTED, created_by_id: by } });
    await tracker(principal, PRINCIPAL);
    const phases = [[by], [await userId(principal)]];
    for (const [position, ids] of phases.entries()) await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: "CLASS_REPORT", position, updated_by_id: by, reviewers: { create: ids.map((user_id) => ({ user_id })) } } });
    // Another month of 1b is not in November.
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1b"), kind: ClassReportKind.MONTHLY, month: new Date("2026-10-01T00:00:00.000Z"), status: ClassNarrativeStatus.APPROVED, created_by_id: by } });
  });

  afterAll(async () => {
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId } });
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("gives each class the one report of the month, with the homeroom teachers: the monthly one in a month of its own", async () => {
    const { status, body } = await tracker(coordinator, COORDINATOR);
    expect(status).toBe(200);
    expect(body.data!.month).toBe("2026-11");
    const items = await ownItems(body.data);
    expect(items.map((item) => item.class.name)).toEqual(["Class 1a", "Class 1b", "Class 1c"]);
    const a = byName(items, "Class 1a");
    expect(a.class).toMatchObject({ grade_name: "Grade 1", unit_name: "Primary" });
    expect(a.homeroom).toHaveLength(1);
    expect(byName(items, "Class 1c").homeroom).toEqual([]);
    expect(a).toMatchObject({ kind: ClassReportKind.MONTHLY, semester: null });
    expect(a.report).toMatchObject({ narrative_status: ClassNarrativeStatus.EDITOR_REVIEW, delivery_state: null, send_on: null, progress: null });
    expect(byName(items, "Class 1b").report).toMatchObject({ narrative_status: ClassNarrativeStatus.DRAFT, review: null });
    expect(byName(items, "Class 1c").report).toEqual(EMPTY);
  });

  it("gives the Mid Semester report in the month the first half ends, and the Semester report in the month the semester ends", async () => {
    const mid = await ownItems((await tracker(coordinator, COORDINATOR, "?month=2026-09")).body.data);
    expect(byName(mid, "Class 1a")).toMatchObject({ kind: ClassReportKind.MID_SEMESTER, semester: { id: semesterId, name: "Semester 1" } });
    expect(byName(mid, "Class 1a").report).toEqual({ narrative_status: ClassNarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT, send_on: "2026-10-05", progress: null, review: null, waiting_for: null, ...NO_HISTORY });
    // A Mid Semester narrative has no summary.
    expect(byName(mid, "Class 1b").report.progress).toEqual({ done: 0, total: 3 });
    const end = await ownItems((await tracker(coordinator, COORDINATOR, "?month=2026-12")).body.data);
    expect(byName(end, "Class 1a")).toMatchObject({ kind: ClassReportKind.SEMESTER, semester: { id: semesterId } });
    expect(byName(end, "Class 1a").report).toEqual(EMPTY);
  });

  it("counts every subject with a writer, including Passion, and the monthly homeroom summary", async () => {
    const b = byName(await ownItems((await tracker(coordinator, COORDINATOR)).body.data), "Class 1b");
    // Math and Art, and the summary of the homeroom teacher; Math is done.
    expect(b.report.progress).toEqual({ done: 1, total: 5 });
  });

  it("tells the phase with the editor, who in it has still to approve, and whether it waits for the person asking", async () => {
    const forPrincipal = byName(await ownItems((await tracker(principal, PRINCIPAL)).body.data), "Class 1a").report.review!;
    expect(forPrincipal).toMatchObject({ phase: 1, phases: 2, waiting_for_me: true, version: expect.any(Number) });
    expect(forPrincipal.reviewers.map((reviewer) => reviewer.id)).toEqual([await userId(principal)]);
    expect(byName(await ownItems((await tracker(coordinator, COORDINATOR)).body.data), "Class 1a").report.review!.waiting_for_me).toBe(false);
  });

  it("counts for the menu what waits for the person, until they act and not until they look", async () => {
    const waits = async (person: TestPerson, permissions: Permission[]) => {
      const res = await web.request("/api/notifications/report-attention", { headers: { cookie: await signIn(person, permissions) } });
      return [res.status, ((await res.json()) as { data?: { reports: number } }).data?.reports];
    };
    const tabs = async (person: TestPerson, permissions: Permission[], classId: string) => ((await (await web.request(`/api/notifications/classes/${classId}/attention`, { headers: { cookie: await signIn(person, permissions) } })).json()) as { data: unknown }).data;
    const WRITES = [Permission.REPORT_READ, Permission.REPORT_WRITE];
    const classes = await findTestClasses();
    const [a, b] = ["Class 1a", "Class 1b"].map((name) => classes.find((row) => row.name === name)!.id);

    // The report stands at the sign-off: it waits for the principal, however often they open it.
    await tracker(principal, PRINCIPAL);
    expect(await waits(principal, PRINCIPAL)).toEqual([200, 1]);
    expect(await waits(principal, PRINCIPAL)).toEqual([200, 1]);
    expect(await tabs(principal, PRINCIPAL, a!)).toEqual({ MONTHLY: true, MID_SEMESTER: false, SEMESTER: false });
    // Not in their phase, or not allowed to read reports.
    expect(await waits(coordinator, COORDINATOR)).toEqual([200, 0]);
    expect((await waits(nobody, []))[0]).toBe(403);
    await prismaClient.classNarrativeApproval.create({ data: { narrative_id: monthlyA, phase: 1, user_id: await userId(principal) } });
    expect(await waits(principal, PRINCIPAL)).toEqual([200, 0]);
    await prismaClient.classNarrativeApproval.deleteMany({ where: { narrative_id: monthlyA } });

    // A report sent back waits for the writer of the point; a draft nobody sent back waits for no one.
    expect([await waits(homeroomB, WRITES), await waits(artTeacher, WRITES)]).toEqual([[200, 0], [200, 0]]);
    const art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") }, select: { id: true } })).id;
    const mid = await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: b!, kind: ClassReportKind.MID_SEMESTER }, select: { id: true, created_by_id: true } });
    const words = (status: string) => `__TARGETED_REVISION__${JSON.stringify({ comment: "", items: [{ target: { scope: "SUBJECT", subject_id: art }, comment: "Say more", status }] })}`;
    await prismaClient.classNarrative.update({ where: { id: mid.id }, data: { photos_done_at: new Date() } });
    const asked = await prismaClient.classNarrativeReview.create({ data: { narrative_id: mid.id, decision: "REVISION_REQUESTED", comment: words("OPEN"), narrative_version: 2, actor_id: mid.created_by_id } });
    expect([await waits(artTeacher, WRITES), await waits(homeroomB, WRITES), await waits(mentor, WRITES)]).toEqual([[200, 1], [200, 0], [200, 0]]);
    expect(await tabs(artTeacher, WRITES, b!)).toEqual({ MONTHLY: false, MID_SEMESTER: true, SEMESTER: false });
    // Answered, what is left to send it is for the homeroom teacher.
    await prismaClient.classNarrativeReview.update({ where: { id: asked.id }, data: { comment: words("RESOLVED") } });
    expect([await waits(artTeacher, WRITES), await waits(homeroomB, WRITES)]).toEqual([[200, 0], [200, 1]]);
    // An approved report put back to a draft waits for its writers as well.
    await prismaClient.classNarrative.update({ where: { id: mid.id }, data: { status: ClassNarrativeStatus.DRAFT } });
    expect(await waits(homeroomB, WRITES)).toEqual([200, 0]);
    const back = await prismaClient.classNarrativeReview.create({ data: { narrative_id: mid.id, decision: "RETURNED_TO_DRAFT", comment: "Again", narrative_version: 3, actor_id: mid.created_by_id } });
    expect(await waits(homeroomB, WRITES)).toEqual([200, 1]);
    await prismaClient.classNarrativeReview.deleteMany({ where: { id: { in: [asked.id, back.id] } } });
    await prismaClient.classNarrative.update({ where: { id: mid.id }, data: { status: ClassNarrativeStatus.REVISION_REQUESTED, photos_done_at: null } });
  });

  it("tells the history of a report, when it was late, and who it waits for", async () => {
    const by = (await prismaClient.classNarrative.findUniqueOrThrow({ where: { id: monthlyA }, select: { created_by_id: true } })).created_by_id;
    const event = (decision: "SUBMITTED" | "REVISION_REQUESTED" | "APPROVED" | "EDIT_REVISION_REQUESTED", at: string, phase: number | null = null) => ({ narrative_id: monthlyA, decision, phase, narrative_version: 1, actor_id: by, created_at: new Date(at) });
    // The last one is of single students and no part of the history.
    await prismaClient.classNarrativeReview.createMany({ data: [event("SUBMITTED", "2026-11-26T18:00:00Z"), event("REVISION_REQUESTED", "2026-11-27T03:00:00Z", 0), event("SUBMITTED", "2026-11-28T03:00:00Z"), event("APPROVED", "2026-11-29T03:00:00Z", 0), event("EDIT_REVISION_REQUESTED", "2026-11-29T04:00:00Z")] });
    const read = async (month = "2026-11") => (await tracker(principal, PRINCIPAL, `?month=${month}`)).body.data!;
    const reportOf = async () => byName(await ownItems(await read()), "Class 1a").report;
    expect((await read()).fill_deadline).toBeNull();
    expect(await reportOf()).toMatchObject({ late: false, signed_off: false, waiting_for: WaitingRole.PRINCIPAL, waiting_for_me: true });
    expect((await reportOf()).trail.map((row) => [row.decision, row.phase])).toEqual([["SUBMITTED", null], ["REVISION_REQUESTED", 0], ["SUBMITTED", null], ["APPROVED", 0]]);

    // Sent at 01:00 of the 27th at school: on time for the 27th, late for the 26th. The period of another month says nothing of this one.
    const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
    const period = await prismaClient.guardianAccessPeriod.create({ data: { name: "Tracker November", opens_on: day("2026-12-01"), closes_on: day("2026-12-05"), fill_deadline: day("2026-11-26"), covers_from: day("2026-11-01"), covers_to: day("2026-11-30"), created_by_id: by } });
    try {
      expect([(await read()).fill_deadline, (await reportOf()).late, (await read("2026-10")).fill_deadline]).toEqual(["2026-11-26", true, null]);
      await prismaClient.guardianAccessPeriod.update({ where: { id: period.id }, data: { fill_deadline: day("2026-11-27") } });
      expect((await reportOf()).late).toBe(false);
    } finally {
      await prismaClient.guardianAccessPeriod.delete({ where: { id: period.id } });
    }

    // Signed off only when the last approval was of a sign-off.
    await prismaClient.classNarrative.update({ where: { id: monthlyA }, data: { status: ClassNarrativeStatus.APPROVED } });
    expect(await reportOf()).toMatchObject({ signed_off: false, waiting_for: null, waiting_for_me: false });
    await prismaClient.classNarrativeReview.create({ data: event("APPROVED", "2026-11-30T03:00:00Z", 1) });
    expect((await reportOf()).signed_off).toBe(true);
    await prismaClient.classNarrative.update({ where: { id: monthlyA }, data: { status: ClassNarrativeStatus.EDITOR_REVIEW } });
  });

  it("lists what waits for the person of every month, and gives a teacher the classes they teach", async () => {
    const waiting = async (person: TestPerson, permissions: Permission[]) => {
      const res = await web.request("/api/class-reports/waiting", { headers: { cookie: await signIn(person, permissions) } });
      return { status: res.status, items: ((await res.json()) as { data: WaitingReportResponse[] }).data };
    };
    expect((await waiting(principal, PRINCIPAL)).items).toEqual([{ class: expect.objectContaining({ name: "Class 1a" }), kind: ClassReportKind.MONTHLY, month: "2026-11", semester: null, act: WaitingAct.SIGN_OFF, phase_name: "Principal Sign-off", points: 0, since: "2026-11-30T03:00:00.000Z" }]);
    expect((await waiting(nobody, [])).status).toBe(403);

    const WRITES = [Permission.REPORT_READ, Permission.REPORT_WRITE];
    const mid = await prismaClient.classNarrative.findFirstOrThrow({ where: { class: { name: "Class 1b" }, kind: ClassReportKind.MID_SEMESTER, semester_id: semesterId }, select: { id: true, created_by_id: true } });
    const art = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Art") }, select: { id: true } })).id;
    await prismaClient.classNarrative.update({ where: { id: mid.id }, data: { photos_done_at: new Date() } });
    const comment = `__TARGETED_REVISION__${JSON.stringify({ comment: "", items: [{ target: { scope: "SUBJECT", subject_id: art }, comment: "Say more", status: "OPEN" }] })}`;
    const asked = await prismaClient.classNarrativeReview.create({ data: { narrative_id: mid.id, decision: "REVISION_REQUESTED", comment, narrative_version: 2, actor_id: mid.created_by_id } });
    expect((await waiting(artTeacher, WRITES)).items).toMatchObject([{ class: { name: "Class 1b" }, month: "2026-09", semester: { id: semesterId }, act: WaitingAct.REVISE, points: 1 }]);
    const taught = await tracker(artTeacher, WRITES, "?month=2026-09");
    expect(taught.body.data!.items.map((item) => [item.class.name, item.report.waiting_for, item.report.waiting_for_me])).toEqual([["Class 1b", WaitingRole.SUBJECT_TEACHER, true]]);
    expect((await tracker(homeroomB, WRITES, "?month=2026-09")).body.data!.items.map((item) => item.report.waiting_for_me)).toEqual([false]);
    await prismaClient.classNarrativeReview.delete({ where: { id: asked.id } });
  });

  it("no longer waits for a reviewer who approved, and with no phases set waits for nobody", async () => {
    await prismaClient.classNarrativeApproval.create({ data: { narrative_id: monthlyA, phase: 1, user_id: await userId(principal) } });
    const approved = byName(await ownItems((await tracker(principal, PRINCIPAL)).body.data), "Class 1a").report.review!;
    expect(approved).toMatchObject({ reviewers: [], waiting_for_me: false });
    await prismaClient.classNarrativeApproval.deleteMany({ where: { narrative_id: monthlyA } });
    await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId } });
    const fallback = byName(await ownItems((await tracker(coordinator, COORDINATOR)).body.data), "Class 1a").report.review!;
    expect(fallback).toEqual({ phase: 0, phase_name: null, phases: 1, blocked: ReviewBlock.NO_PHASES, reviewers: [], waiting_for_me: false, version: expect.any(Number) });
    expect(byName(await ownItems((await tracker(principal, PRINCIPAL)).body.data), "Class 1a").report.review!.waiting_for_me).toBe(false);
  });

  it("reads another month by its own narratives", async () => {
    const items = await ownItems((await tracker(principal, PRINCIPAL, "?month=2026-10")).body.data);
    expect(byName(items, "Class 1b").report.narrative_status).toBe(ClassNarrativeStatus.APPROVED);
    expect(byName(items, "Class 1a").report).toEqual(EMPTY);
  });

  it("takes the second semester for its own months", async () => {
    expect(byName(await ownItems((await tracker(coordinator, COORDINATOR, "?month=2027-02")).body.data), "Class 1a")).toMatchObject({ kind: ClassReportKind.MONTHLY, semester: null });
    expect(byName(await ownItems((await tracker(coordinator, COORDINATOR, "?month=2027-03")).body.data), "Class 1a")).toMatchObject({ kind: ClassReportKind.MID_SEMESTER, semester: { name: "Semester 2" } });
  });

  it("opens no monthly report in the month of a Mid Semester or Semester report", async () => {
    const classId = (await findTestClasses()).find((row) => row.name === "Class 1b")!.id;
    for (const month of ["2026-09", "2026-12"]) {
      const res = await web.request(`/api/classes/${classId}/monthly-reports/${month}`, { headers: { cookie: await signIn(homeroomB, [Permission.REPORT_READ, Permission.REPORT_WRITE]) } });
      expect(res.status).toBe(409);
      expect(((await res.json()) as { errors: string }).errors).toBe(ClassReportErrorMessage.PERIOD_MONTH);
    }
  });

  it("shows only the classes in the unit of the reviewer", async () => {
    const { status, body } = await tracker(outsider, [Permission.REPORT_READ, Permission.REPORT_MANAGE]);
    expect(status).toBe(200);
    expect(await ownItems(body.data)).toEqual([]);
  });

  it.each([
    ["no month", ""],
    ["an empty month", "?month="],
    ["a month that is not one", "?month=2026-13"],
    ["a day instead of a month", "?month=2026-12-01"],
    ["a field it does not know", "?month=2026-12&page=1"],
  ])("refuses %s", async (_, search) => {
    const { status, body } = await tracker(coordinator, COORDINATOR, search);
    expect(status).toBe(400);
    if (search.startsWith("?month=2026-13")) expect(body.errors).toContain(ClassReportErrorMessage.INVALID_MONTH);
  });

  it("refuses someone who is not signed in or has no part in the reports, and gives a writer without a class none", async () => {
    expect((await web.request("/api/class-reports/tracker?month=2026-12")).status).toBe(401);
    expect((await tracker(nobody, [])).status).toBe(403);
    expect((await tracker(writer, [Permission.REPORT_READ, Permission.REPORT_WRITE])).body.data!.items).toEqual([]);
  });

  it("is open to a reviewer who only reviews, as the review of the class reports lives here", async () => {
    expect((await tracker(reviewer, [Permission.REPORT_READ, Permission.REPORT_REVIEW])).status).toBe(200);
  });
});
