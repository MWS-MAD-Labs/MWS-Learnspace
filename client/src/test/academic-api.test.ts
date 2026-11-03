import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, classStudentsPath } from "#lib/constants/api.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { CLASS_ID, mockApi, ok, validAssignment, validClass, validStudent, validSupportedStudent } from "./academic-fixtures.ts";
import { mockLocation, refreshCalls } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { fetchClasses, fetchClassStudents, fetchMyAssignments, fetchMySupportStudents } = await import("#lib/api/academic-api.ts");

const STUDENTS_PATH = classStudentsPath(CLASS_ID);

describe("academic api", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads my assignments, classes and students", async () => {
    mockApi({
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])],
      [ApiPath.CLASSES]: [ok([validClass()])],
      [STUDENTS_PATH]: [ok([validStudent(), validStudent({ id: "5d2c0000-0000-4000-8000-000000000002", nis: null })])],
    });

    expect(await fetchMyAssignments()).toEqual({ status: LoadStatus.OK, data: [validAssignment()] });
    expect(await fetchClasses()).toEqual({ status: LoadStatus.OK, data: [validClass()] });
    expect(await fetchClassStudents(CLASS_ID)).toMatchObject({ status: LoadStatus.OK, data: [{ nis: "2400123" }, { nis: null }] });
  });

  it("loads the students I support", async () => {
    mockApi({ [ApiPath.MY_SUPPORT_STUDENTS]: [ok([validSupportedStudent(), validSupportedStudent({ id: "5d2c0000-0000-4000-8000-000000000008", class: null })])] });
    expect(await fetchMySupportStudents()).toMatchObject({ status: LoadStatus.OK, data: [{ class: { name: "Grade 1 Alpha" } }, { class: null }] });
  });

  it("treats supported students with a class name over the limit as unavailable", async () => {
    mockApi({ [ApiPath.MY_SUPPORT_STUDENTS]: [ok([validSupportedStudent({ class: { id: CLASS_ID, name: "C".repeat(LIMITS.CLASS_NAME_MAX + 1) } })])] });
    expect(await fetchMySupportStudents()).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  it("builds the students path from the class id", () => {
    expect(classStudentsPath("a/b")).toBe("/api/classes/a%2Fb/students");
  });

  describe("invalid 200 answers are treated as unavailable", () => {
    it.each([
      ["missing data", {}],
      ["a class name over the limit", { data: [validClass({ name: "C".repeat(LIMITS.CLASS_NAME_MAX + 1) })] }],
      ["a unit name over the limit", { data: [validClass({ unit: { id: validClass().unit!.id, name: "U".repeat(LIMITS.UNIT_NAME_MAX + 1) } })] }],
      ["a grade name over the limit", { data: [validClass({ grade: { id: validClass().grade.id, name: "G".repeat(LIMITS.GRADE_NAME_MAX + 1) } })] }],
      ["a class id that is not a uuid", { data: [validClass({ id: "abc" })] }],
    ])("classes with %s", async (_, body) => {
      mockApi({ [ApiPath.CLASSES]: [{ status: 200, body }] });
      expect(await fetchClasses()).toEqual({ status: LoadStatus.UNAVAILABLE });
    });

    it.each([
      ["an unknown role", { data: [{ ...validAssignment(), role: "PRINCIPAL" }] }],
      ["a subject over the limit", { data: [validAssignment({ subject: { id: validAssignment().subject!.id, name: "S".repeat(LIMITS.SUBJECT_NAME_MAX + 1) } })] }],
    ])("assignments with %s", async (_, body) => {
      mockApi({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [{ status: 200, body }] });
      expect(await fetchMyAssignments()).toEqual({ status: LoadStatus.UNAVAILABLE });
    });

    it.each([
      ["a name over the limit", validStudent({ full_name: "N".repeat(LIMITS.STUDENT_NAME_MAX + 1) })],
      ["a nick name over the limit", validStudent({ nick_name: "N".repeat(LIMITS.STUDENT_NICK_NAME_MAX + 1) })],
      ["a NIS over the limit", validStudent({ nis: "1".repeat(LIMITS.NIS_MAX + 1) })],
      ["an empty name", validStudent({ full_name: "" })],
      ["an invalid email", validStudent({ email: "nope" })],
      ["an email over the limit", validStudent({ email: `${"a".repeat(LIMITS.EMAIL_MAX)}@x.id` })],
      ["an unknown gender", { ...validStudent(), gender: "OTHER" }],
      ["an SE teacher name over the limit", validStudent({ support_teachers: [{ name: "N".repeat(LIMITS.MEMBER_NAME_MAX + 1) }] })],
    ])("students with %s", async (_, student) => {
      mockApi({ [STUDENTS_PATH]: [ok([student])] });
      expect(await fetchClassStudents(CLASS_ID)).toEqual({ status: LoadStatus.UNAVAILABLE });
    });
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [404, LoadStatus.NOT_FOUND],
    [503, LoadStatus.UNAVAILABLE],
    [429, LoadStatus.UNAVAILABLE],
  ])("maps %d to %s", async (status, expected) => {
    mockApi({ [STUDENTS_PATH]: [{ status, body: { errors: "x" } }] });
    expect(await fetchClassStudents(CLASS_ID)).toEqual({ status: expected });
  });

  it("treats a network error as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await fetchClasses()).toEqual({ status: LoadStatus.UNAVAILABLE });
  });

  describe("expired Hub token", () => {
    it("renews it in the background and retries once", async () => {
      const fetch = mockApi({ [ApiPath.CLASSES]: [{ status: 401 }, ok([validClass()])], "/auth/refresh": [{ status: 200 }] });

      expect(await fetchClasses()).toEqual({ status: LoadStatus.OK, data: [validClass()] });
      expect(refreshCalls(fetch)).toHaveLength(1);
    });

    it("sends the browser to sign in when the Hub refuses to renew", async () => {
      mockApi({ [ApiPath.CLASSES]: [{ status: 401 }], "/auth/refresh": [{ status: 401 }] });
      const assign = mockLocation("/classes", "");

      expect(await fetchClasses()).toEqual({ status: LoadStatus.REDIRECTING });
      expect(assign).toHaveBeenCalledOnce();
    });
  });
});
