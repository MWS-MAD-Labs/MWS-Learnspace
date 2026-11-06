import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import type { SupportedStudentResponse } from "../model/student-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const SUPPORT_STUDENTS_URL = "/api/support-students/me";
const people = createPersonTracker();
const seTeacher = people.create("se-mine");

async function get(cookie?: string) {
  const res = await web.request(SUPPORT_STUDENTS_URL, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: SupportedStudentResponse[]; errors?: string } };
}

async function signIn(person: TestPerson, permissions: Permission[] = [Permission.USE]) {
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

// The teacher's Central email differs from the Hub email: matching is by person id.
const mine = (studentLabel: string) =>
  centralSupport(studentLabel, "se-mine", {
    workforce_member: { ...centralSupport(studentLabel, "se-mine").workforce_member, person_id: seTeacher.sub, email: "old@millennia21.id" },
  });

describe("GET /api/support-students/me", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();

    FakeCentral.students([centralStudent("zara", { full_name: "Zara" }), centralStudent("adi", { full_name: "Adi", current_class_id: null }), centralStudent("leaving")]);
    FakeCentral.specialEducation([centralSpecialEducation("zara"), centralSpecialEducation("leaving")]);
    await StudentSyncService.syncStudents();
    FakeCentral.supports([mine("zara"), mine("leaving")]);
    await SupportSyncService.syncSupports();
    // "leaving" leaves the school; their support row stays but they are no longer active.
    FakeCentral.students([centralStudent("zara", { full_name: "Zara" }), centralStudent("adi", { full_name: "Adi", current_class_id: null })]);
    FakeCentral.specialEducation([centralSpecialEducation("zara")]);
    await StudentSyncService.syncStudents();
  });

  afterAll(async () => {
    FakeCentral.resetSupports();
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("returns 401 without a Hub cookie", async () => {
    expect(await get()).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
  });

  it("returns 403 without learnspace access", async () => {
    expect((await get(await signIn(people.create("se-denied"), []))).status).toBe(403);
  });

  it("lists the active students the teacher supports, by name, matched by person id", async () => {
    const res = await get(await signIn(seTeacher));

    expect(res.status).toBe(200);
    expect(res.body.data!.map((student) => [student.full_name, student.class?.name ?? null])).toEqual([
      ["Zara", "Class a"],
    ]);
    expect(res.body.data![0]).toMatchObject({ email: "zara@millennia21.id", gender: "FEMALE", grade: { name: "Grade 1" } });
  });

  it("returns an empty list for someone who supports nobody", async () => {
    expect((await get(await signIn(people.create("se-nobody")))).body).toEqual({ data: [] });
  });

  it("does not expose Central ids", async () => {
    const res = await get(await signIn(seTeacher));
    expect(JSON.stringify(res.body)).not.toContain(centralId("zara"));
  });
});
