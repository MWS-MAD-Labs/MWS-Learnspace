import { vi } from "vitest";
import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import type { AcademicYear, SchoolClass, Semester, Student, SupportedStudent, TeachingAssignment } from "#lib/validation/academic.ts";

export const CLASS_ID = "7c1e0000-0000-4000-8000-000000000001";
export const OTHER_CLASS_ID = "7c1e0000-0000-4000-8000-000000000002";
export const UNIT = { id: "b2c40000-0000-4000-8000-000000000001", name: "Elementary" };
export const GRADE = { id: "d9e00000-0000-4000-8000-000000000001", name: "Grade 1" };

export const validClass = (overrides: Partial<SchoolClass> = {}): SchoolClass => ({
  id: CLASS_ID,
  name: "Grade 1 Alpha",
  academic_year_id: "3f8a0000-0000-4000-8000-000000000001",
  unit: UNIT,
  grade: GRADE,
  additional_grades: [],
  student_count: 0,
  homeroom: [],
  ...overrides,
});

export const validAssignment = (overrides: Partial<TeachingAssignment> = {}): TeachingAssignment => ({
  role: TeacherRole.SUBJECT_TEACHER,
  subject: { id: "a7b80000-0000-4000-8000-000000000001", name: "Mathematics" },
  class: { id: CLASS_ID, name: "Grade 1 Alpha", unit: UNIT, grade: GRADE },
  ...overrides,
});

export const validStudent = (overrides: Partial<Student> = {}): Student => ({
  id: "5d2c0000-0000-4000-8000-000000000001",
  nis: "2400123",
  full_name: "Alya Putri",
  nick_name: "Alya",
  email: "alya@millennia21.id",
  gender: Gender.FEMALE,
  grade: GRADE,
  support_teachers: [],
  ...overrides,
});

export const validSupportedStudent = (overrides: Partial<SupportedStudent> = {}): SupportedStudent => ({
  id: "5d2c0000-0000-4000-8000-000000000009",
  nis: "2400999",
  full_name: "Raka Pratama",
  nick_name: "Raka",
  email: "raka@millennia21.id",
  gender: Gender.MALE,
  grade: GRADE,
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  ...overrides,
});

export const YEAR_START = "2026-07-01";

export const validSemester = (overrides: Partial<Semester> = {}): Semester => ({
  id: "5e3a0000-0000-4000-8000-000000000001",
  name: "Semester 1",
  position: 1,
  start_date: "2026-07-01",
  end_date: "2026-12-30",
  half_end_date: "2026-09-30",
  ...overrides,
});

export const validAcademicYear = (overrides: Partial<AcademicYear> = {}): AcademicYear => ({
  id: "8a1b0000-0000-4000-8000-000000000001",
  name: "2026/2027",
  start_date: YEAR_START,
  end_date: "2027-06-30",
  is_active: true,
  semesters: [
    validSemester(),
    validSemester({ id: "5e3a0000-0000-4000-8000-000000000002", name: "Semester 2", position: 2, start_date: "2026-12-31", end_date: "2027-06-30", half_end_date: "2027-03-31" }),
  ],
  ...overrides,
});

export type FakeReply = { status: number; body?: unknown };

// Answers each API path (and the Hub refresh) from its own queue. The last reply repeats.
// Paths without a reply never answer, like a request still in flight.
export function mockApi(routes: Record<string, FakeReply[]>) {
  const queues = new Map(Object.entries(routes).map(([path, replies]) => [path, [...replies]]));
  const fn = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    // A path with no query also answers the same path asked with one, such as the week of a design.
    const queue = ([...queues.entries()].find(([path]) => url.endsWith(path)) ?? [...queues.entries()].find(([path]) => url.split("?")[0]!.endsWith(path)))?.[1];
    if (!queue) return new Promise<Response>(() => {});
    const reply = queue.length > 1 ? queue.shift()! : queue[0]!;
    return Promise.resolve(new Response(JSON.stringify(reply.body ?? {}), { status: reply.status }));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

export const ok = (data: unknown): FakeReply => ({ status: 200, body: { data } });
