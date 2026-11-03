import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { Permission } from "../permissions";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { ClassResponse, SubjectResponse, TeachingAssignmentResponse } from "../model/class-model";
import { CLASSES_LIST_KEY } from "../service/class-service";
import { ClassSyncService } from "../service/class-sync-service";
import { SUBJECTS_LIST_KEY } from "../service/subject-service";
import { centralId } from "./academic-fixtures";
import {
  centralAssignment,
  centralClass,
  deleteAllTestData,
  findTestClasses,
  findTestSubjects,
  memberFor,
  syncTestYear,
  TEST_YEAR,
  testSubject,
} from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();

const CLASSES_URL = "/api/classes";
const SUBJECTS_URL = "/api/subjects";
const MINE_URL = "/api/teaching-assignments/me";

async function get<T>(url: string, cookie?: string) {
  const res = await web.request(url, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

async function signIn(person: TestPerson) {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, Permission.SCOPE_ORGANIZATION] });
  return hubCookie(person);
}

const teacher = people.create("teacher-mine");
const secondary = { unit_id: centralId("secondary"), unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" };

// Other rows in the database are ignored; only this run's classes are checked.
async function ownClasses(classes: ClassResponse[] = []) {
  const ownIds = new Set((await findTestClasses()).map((klass) => klass.id));
  return classes.filter((klass) => ownIds.has(klass.id));
}

describe("class endpoints", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("gone")]);
    await ClassSyncService.syncClasses();

    FakeCentral.classes([
      centralClass("7b", secondary),
      centralClass("1b"),
      centralClass("1a", { additional_grade_ids: [centralId("grade-2")], additional_grade_names: ["Grade 2"] }),
    ]);
    FakeCentral.assignments([
      // Old email in Central, same person: still the teacher's class.
      centralAssignment("1b", { workforce_member: memberFor("old.address@millennia21.id", "mine", teacher.sub) }),
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(teacher.email, "mine", teacher.sub) }),
      // Same email, another person: not the teacher's class.
      centralAssignment("7b", { subject: testSubject("Art"), workforce_member: memberFor(teacher.email, "other") }),
    ]);
    await ClassSyncService.syncClasses();
  });

  afterEach(async () => {
    await Promise.all([redis.del(CLASSES_LIST_KEY), redis.del(SUBJECTS_LIST_KEY)]);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe.each([CLASSES_URL, SUBJECTS_URL, MINE_URL])("GET %s", (url) => {
    it("returns 401 without a Hub cookie", async () => {
      expect(await get(url)).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
    });

    it("returns 403 without learnspace access", async () => {
      const person = people.create("class-denied");
      FakeCentral.grant(person.sub, { permissions: [] });

      expect((await get(url, await hubCookie(person))).status).toBe(403);
    });
  });

  describe("GET /api/classes", () => {
    it("lists active classes by unit, grade and name", async () => {
      const res = await get<ClassResponse[]>(CLASSES_URL, await signIn(people.create("class-reader")));
      const classes = await ownClasses(res.body.data);

      expect(res.status).toBe(200);
      expect(classes.map((klass) => klass.name)).toEqual(["Class 1a", "Class 1b", "Class 7b"]);
      expect(classes[0]).toMatchObject({
        unit: { name: "Primary" },
        grade: { name: "Grade 1" },
        additional_grades: [{ name: "Grade 2" }],
      });
      expect(classes[2]!.unit?.name).toBe("Secondary");
    });

    it("serves the cached list until a sync changes it", async () => {
      const cookie = await signIn(people.create("class-cache"));
      await get(CLASSES_URL, cookie);
      expect(await redis.exists(CLASSES_LIST_KEY)).toBe(1);

      FakeCentral.classes([centralClass("7b", secondary), centralClass("1b"), centralClass("1a", { class_name: "Class 1a Renamed" })]);
      await ClassSyncService.syncClasses();

      const classes = await ownClasses((await get<ClassResponse[]>(CLASSES_URL, cookie)).body.data);
      expect(classes.map((klass) => klass.name)).toContain("Class 1a Renamed");
    });

    it("does not expose Central ids", async () => {
      const res = await get(CLASSES_URL, await signIn(people.create("class-ids")));
      expect(JSON.stringify(res.body)).not.toContain(centralId("1a"));
    });

    it("filters classes by academic year id", async () => {
      const year = await prismaClient.academicYear.findFirstOrThrow({ where: { central_id: centralId(TEST_YEAR) } });
      const res = await get<ClassResponse[]>(`${CLASSES_URL}?academic_year_id=${year.id}`, await signIn(people.create("class-year")));

      expect(res.status).toBe(200);
      expect((await ownClasses(res.body.data)).map((klass) => klass.academic_year_id)).toEqual([year.id, year.id, year.id, year.id]);
    });

    it("rejects an invalid academic year id and unknown query", async () => {
      const cookie = await signIn(people.create("class-query"));
      expect((await get(`${CLASSES_URL}?academic_year_id=nope`, cookie)).status).toBe(400);
      expect((await get(`${CLASSES_URL}?unknown=value`, cookie)).status).toBe(400);
    });
  });

  describe("GET /api/subjects", () => {
    it("lists subjects by name", async () => {
      const res = await get<SubjectResponse[]>(SUBJECTS_URL, await signIn(people.create("subject-reader")));
      const ownIds = new Set((await findTestSubjects()).map((subject) => subject.id));

      expect(res.status).toBe(200);
      expect(res.body.data!.filter((subject) => ownIds.has(subject.id)).map((subject) => subject.name)).toEqual([
        testSubject("Art"),
        testSubject("Math"),
      ]);
    });
  });

  describe("GET /api/teaching-assignments/me", () => {
    it("lists only the signed-in teacher's classes, matched by person id", async () => {
      const res = await get<TeachingAssignmentResponse[]>(MINE_URL, await signIn(teacher));

      expect(res.status).toBe(200);
      expect(res.body.data!.map((row) => [row.class.name.startsWith("Class 1a"), row.role, row.subject?.name ?? null])).toEqual([
        [true, TeacherRole.HOMEROOM, null],
        [false, TeacherRole.SUBJECT_TEACHER, testSubject("Math")],
      ]);
      expect(res.body.data![1]!.class).toMatchObject({ name: "Class 1b", unit: { name: "Primary" }, grade: { name: "Grade 1" } });
    });

    it("returns an empty list for someone without assignments", async () => {
      const res = await get<TeachingAssignmentResponse[]>(MINE_URL, await signIn(people.create("no-classes")));
      expect(res.body).toEqual({ data: [] });
    });

    it("leaves out inactive classes", async () => {
      const gone = (await findTestClasses()).find((klass) => klass.name === "Class gone")!;
      expect(gone.is_active).toBe(false);
      await prismaClient.teachingAssignment.create({
        data: {
          class_id: gone.id,
          role: TeacherRole.HOMEROOM,
          member_type: WorkforceMemberType.EMPLOYEE,
          member_central_id: centralId("mine"),
          member_person_id: teacher.sub,
          member_email: teacher.email,
          member_name: "Test Teacher",
          synced_at: new Date(),
        },
      });

      const res = await get<TeachingAssignmentResponse[]>(MINE_URL, await signIn(teacher));

      expect(res.body.data!.map((row) => row.class.name)).not.toContain("Class gone");
      expect(res.body.data).toHaveLength(2);
    });
  });
});
