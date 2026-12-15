import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportStatus } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportQueueResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroomA = people.create("queue-homeroom-a");
const homeroomB = people.create("queue-homeroom-b");
const coordinator = people.create("queue-coordinator");
const principal = people.create("queue-principal");
// Holds both stages: a person is signed in with one set of permissions in a test.
const bothStages = people.create("queue-both");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
// Reviewers of the unit of the test classes only, so reports other runs left in the database are not counted.
const COORDINATOR = [Permission.REPORT_READ, Permission.REPORT_MANAGE];
const PRINCIPAL = [Permission.REPORT_READ, Permission.REPORT_APPROVE];

const signIn = (person: TestPerson, permissions: Permission[]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

async function queue(person: TestPerson, permissions: Permission[], search = "") {
  const res = await web.request(`/api/class-reports/queue${search}`, { headers: { cookie: await signIn(person, permissions) } });
  return { status: res.status, body: (await res.json()) as { data?: ClassReportQueueResponse; errors?: string } };
}

const idOf = async (name: string) => (await findTestClasses()).find((row) => row.name === name)!.id;
const rows = (data?: ClassReportQueueResponse) => data!.items.map((item) => `${item.class.name} ${item.month} ${item.status}`);

describe("the queue of monthly reports of the classes", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a"), centralClass("1b")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroomA.email, "queue-homeroom-a", homeroomA.sub) }),
      centralAssignment("1b", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroomB.email, "queue-homeroom-b", homeroomB.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    for (const person of [coordinator, principal, bothStages]) FakeCentral.employeeUnit(person.sub, centralId("primary"));
    const cookieA = await signIn(homeroomA, WRITER);
    const cookieB = await signIn(homeroomB, WRITER);
    const open = (klass: string, month: string, cookie: string) => web.request(`/api/classes/${klass}/monthly-reports/${month}`, { headers: { cookie } });
    await open(await idOf("Class 1a"), "2026-10", cookieA);
    await open(await idOf("Class 1a"), "2026-11", cookieA);
    await open(await idOf("Class 1b"), "2026-11", cookieB);
    const set = async (name: string, month: string, status: ClassReportStatus) => prismaClient.classReport.updateMany({ where: { class_id: await idOf(name), month: new Date(`${month}-01T00:00:00.000Z`) }, data: { status } });
    await set("Class 1a", "2026-10", ClassReportStatus.APPROVED);
    await set("Class 1a", "2026-11", ClassReportStatus.COORDINATOR_REVIEW);
    await set("Class 1b", "2026-11", ClassReportStatus.DIRECTOR_REVIEW);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("gives the coordinator the reports waiting for the coordinator, and the principal those waiting for the principal", async () => {
    expect(rows((await queue(coordinator, COORDINATOR)).body.data)).toEqual(["Class 1a 2026-11 COORDINATOR_REVIEW"]);
    expect(rows((await queue(principal, PRINCIPAL)).body.data)).toEqual(["Class 1b 2026-11 DIRECTOR_REVIEW"]);
  });

  it("lists the approved ones, and every one that was sent", async () => {
    expect(rows((await queue(coordinator, COORDINATOR, "?queue=APPROVED")).body.data)).toEqual(["Class 1a 2026-10 APPROVED"]);
    expect((await queue(coordinator, COORDINATOR, "?queue=ALL")).body.data!.paging.total).toBe(3);
  });

  it("lets someone who holds both stages choose, and refuses a stage the person does not hold", async () => {
    const both = [...COORDINATOR, Permission.REPORT_APPROVE];
    const chosen = await queue(bothStages, both, "?stage=DIRECTOR");
    expect(rows(chosen.body.data)).toEqual(["Class 1b 2026-11 DIRECTOR_REVIEW"]);
    expect((await queue(coordinator, COORDINATOR, "?stage=DIRECTOR")).status).toBe(403);
  });

  it("pages, and refuses what is not a queue, a page or one of the fields", async () => {
    const page = await queue(coordinator, COORDINATOR, "?queue=ALL&page=2&size=2");
    expect(page.body.data!.items).toHaveLength(1);
    expect(page.body.data!.paging).toMatchObject({ page: 2, size: 2, total: 3, total_pages: 2 });
    for (const search of ["?queue=NOPE", "?page=0", "?size=101", "?extra=1"]) expect((await queue(coordinator, COORDINATOR, search)).status).toBe(400);
  });

  it("is for reviewers only", async () => {
    expect((await queue(homeroomA, WRITER)).status).toBe(403);
  });
});
