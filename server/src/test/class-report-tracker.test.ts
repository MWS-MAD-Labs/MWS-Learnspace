import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ClassNarrativeStatus, ClassReportDeliveryState, ClassReportKind, ClassReportStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportTrackerItem, ClassReportTrackerResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { findTestYears } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("tracker-homeroom");
const coordinator = people.create("tracker-coordinator");
const principal = people.create("tracker-principal");
const outsider = people.create("tracker-outsider");
const writer = people.create("tracker-writer");
const COORDINATOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];

const signIn = (person: TestPerson, permissions: Permission[]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

async function tracker(person: TestPerson, permissions: Permission[], search = "?month=2026-12") {
  const res = await web.request(`/api/class-reports/tracker${search}`, { headers: { cookie: await signIn(person, permissions) } });
  return { status: res.status, body: (await res.json()) as { data?: ClassReportTrackerResponse; errors?: string } };
}

const ownItems = async (data?: ClassReportTrackerResponse) => {
  const ids = new Set((await findTestClasses()).map((row) => row.id));
  return data!.items.filter((item) => ids.has(item.class.id));
};
const byName = (items: ClassReportTrackerItem[], name: string) => items.find((item) => item.class.name === name)!;
const EMPTY = { narrative_status: null, delivery_state: null, send_on: null };

describe("the tracker of the reports of every class", () => {
  let semesterId = "";

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a"), centralClass("1b"), centralClass("1c")]);
    FakeCentral.assignments([centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "tracker-homeroom", homeroom.sub) })]);
    await ClassSyncService.syncClasses();
    const classes = await findTestClasses();
    const idOf = (name: string) => classes.find((row) => row.name === name)!.id;
    semesterId = (await findTestYears())[0]!.semesters[0]!.id;
    await tracker(coordinator, COORDINATOR);
    const by = (await prismaClient.user.findFirstOrThrow({ where: { email: coordinator.email }, select: { id: true } })).id;
    const december = new Date("2026-12-01T00:00:00.000Z");
    const semesterStart = new Date("2026-07-13T00:00:00.000Z");
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MONTHLY, month: december, status: ClassNarrativeStatus.EDITOR_REVIEW, created_by_id: by } });
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MID_SEMESTER, month: semesterStart, semester_id: semesterId, status: ClassNarrativeStatus.APPROVED, created_by_id: by } });
    await prismaClient.classReport.create({ data: { class_id: idOf("Class 1a"), kind: ClassReportKind.MID_SEMESTER, month: semesterStart, semester_id: semesterId, status: ClassReportStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT, send_on: new Date("2026-10-05T00:00:00.000Z"), created_by_id: by } });
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1b"), kind: ClassReportKind.MONTHLY, month: december, status: ClassNarrativeStatus.DRAFT, created_by_id: by } });
    // Another month of 1b is not in December.
    await prismaClient.classNarrative.create({ data: { class_id: idOf("Class 1b"), kind: ClassReportKind.MONTHLY, month: new Date("2026-11-01T00:00:00.000Z"), status: ClassNarrativeStatus.APPROVED, created_by_id: by } });
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("gives each class its monthly report of the month and the two reports of its semester, with the homeroom teachers", async () => {
    const { status, body } = await tracker(coordinator, COORDINATOR);
    expect(status).toBe(200);
    expect(body.data!.month).toBe("2026-12");
    const items = await ownItems(body.data);
    expect(items.map((item) => item.class.name)).toEqual(["Class 1a", "Class 1b", "Class 1c"]);
    const a = byName(items, "Class 1a");
    expect(a.class).toMatchObject({ grade_name: "Grade 1", unit_name: "Primary" });
    expect(a.homeroom).toHaveLength(1);
    expect(byName(items, "Class 1b").homeroom).toEqual([]);
    expect(a.semester).toEqual({ id: semesterId, name: "Semester 1" });
    expect(a.reports).toEqual({
      monthly: { narrative_status: ClassNarrativeStatus.EDITOR_REVIEW, delivery_state: null, send_on: null },
      mid_semester: { narrative_status: ClassNarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT, send_on: "2026-10-05" },
      semester: EMPTY,
    });
    expect(byName(items, "Class 1b").reports.monthly).toEqual({ narrative_status: ClassNarrativeStatus.DRAFT, delivery_state: null, send_on: null });
    expect(byName(items, "Class 1c").reports).toEqual({ monthly: EMPTY, mid_semester: EMPTY, semester: EMPTY });
  });

  it("reads another month by its own narratives", async () => {
    const items = await ownItems((await tracker(principal, PRINCIPAL, "?month=2026-11")).body.data);
    expect(byName(items, "Class 1b").reports.monthly.narrative_status).toBe(ClassNarrativeStatus.APPROVED);
    expect(byName(items, "Class 1a").reports.monthly).toEqual(EMPTY);
  });

  it("has no semester reports for a month outside every semester of the year", async () => {
    const items = await ownItems((await tracker(coordinator, COORDINATOR, "?month=2026-06")).body.data);
    expect(byName(items, "Class 1a").semester).toBeNull();
    expect(byName(items, "Class 1a").reports.mid_semester).toBeNull();
    expect(byName(items, "Class 1a").reports.semester).toBeNull();
  });

  it("takes the second semester for a month in it", async () => {
    const items = await ownItems((await tracker(coordinator, COORDINATOR, "?month=2027-02")).body.data);
    expect(byName(items, "Class 1a").semester?.name).toBe("Semester 2");
    expect(byName(items, "Class 1a").reports.mid_semester).toEqual(EMPTY);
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

  it("refuses someone who is not signed in, and a writer who reviews nothing", async () => {
    expect((await web.request("/api/class-reports/tracker?month=2026-12")).status).toBe(401);
    expect((await tracker(writer, [Permission.REPORT_READ, Permission.REPORT_WRITE])).status).toBe(403);
  });
});
