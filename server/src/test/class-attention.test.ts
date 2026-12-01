import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AttentionKind } from "../constants/class-attention";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassAttentionResponse } from "../model/class-attention-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { addDays, parseIsoDate, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("attention-homeroom");
const outsider = people.create("attention-outsider");

const signIn = (person: TestPerson, permissions: Permission[] = [Permission.ATTENDANCE_RECORD]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

let classId = "";
const students: Record<string, string> = {};
const attention = async (cookie: string) => {
  const res = await web.request(`/api/classes/${classId}/attention`, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: ClassAttentionResponse; errors?: string } };
};
const away = async (name: string, daysAgo: number, status: AttendanceStatus = AttendanceStatus.UNEXCUSED_ABSENCE) => {
  const recorder = await prismaClient.user.findFirstOrThrow({ where: { email: homeroom.email }, select: { id: true } });
  await prismaClient.attendanceRecord.create({ data: { student_id: students[name]!, class_id: classId, date: parseIsoDate(addDays(todayIn(SCHOOL_TIME_ZONE), -daysAgo)), status, recorded_by_id: recorder.id } });
};

describe("who in a class needs a look", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "attention-homeroom", homeroom.sub) })]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students(["ana", "budi", "citra"].map((name) => centralStudent(name, { current_class_id: centralId("1a"), full_name: `Student ${name}` })));
    await StudentSyncService.syncStudents();
    for (const row of await findTestStudents()) students[row.full_name.replace("Student ", "")] = row.id;
    // The first request makes the user who records the absences.
    await attention(await signIn(homeroom));
    // Ana: three unexcused absences lately. Budi: two, and one long ago. Citra: three sick days, which are not unexcused.
    for (const days of [1, 2, 3]) await away("ana", days);
    for (const days of [1, 2]) await away("budi", days);
    await away("budi", 80);
    for (const days of [1, 2, 3]) await away("citra", days, AttendanceStatus.SICK);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await prismaClient.attendanceRecord.deleteMany({ where: { class_id: classId } });
    await deleteAllTestData();
    await people.cleanup();
  });

  it("lists a student with several unexcused absences in the last days, and not one with few, old ones, or only sick days", async () => {
    const res = await attention(await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data!.students).toEqual([{ id: students.ana!, full_name: "Student ana", reasons: [{ kind: AttentionKind.ABSENCE, count: 3, detail: "3" }] }]);
  });

  it("says nothing of the levels or the interventions to someone who may read neither", async () => {
    const res = await attention(await signIn(homeroom, [Permission.ATTENDANCE_RECORD]));

    expect(res.body.data!.students.flatMap((student) => student.reasons.map((reason) => reason.kind))).toEqual([AttentionKind.ABSENCE]);
  });

  it("is refused to someone who does not see the class", async () => {
    expect((await attention(await signIn(outsider, []))).status).toBe(403);
  });
});
