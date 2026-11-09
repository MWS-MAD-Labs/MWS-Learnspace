import { SupportRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { CentralStudentStatus } from "../validation/central-student-validation";
import { centralId } from "./academic-fixtures";
import { TEST_RUN_ID } from "./test-utils";

export const centralStudent = (label: string, overrides: Record<string, unknown> = {}) => ({
  id: centralId(label),
  person_id: centralId(`${label}-person`),
  nis: "2400001",
  nisn: "0012345678",
  full_name: `Student ${label}`,
  nick_name: label.slice(0, 50),
  email: `${label}@millennia21.id`,
  gender: "FEMALE",
  status: CentralStudentStatus.ACTIVE,
  current_grade_id: centralId("grade-1"),
  current_grade: "Grade 1",
  current_class_id: centralId("a"),
  current_class: "Class a",
  ...overrides,
});

export const centralSpecialEducation = (label: string, overrides: Record<string, unknown> = {}) => {
  const student = centralStudent(label);
  return {
    id: student.id,
    person_id: student.person_id,
    nis: student.nis,
    full_name: student.full_name,
    nick_name: student.nick_name,
    email: student.email,
    current_grade_id: student.current_grade_id,
    current_grade: student.current_grade,
    current_class_id: student.current_class_id,
    current_class: student.current_class,
    need_types: ["LEARNING"],
    learning_support_summary: null,
    accommodations: null,
    updated_at: new Date().toISOString(),
    ...overrides,
  };
};

// A parent or guardian of a student, as Central lists them. label names the guardian.
export const centralGuardian = (studentLabel: string, label = "parent", overrides: Record<string, unknown> = {}) => ({
  id: centralId(`guardian-${studentLabel}-${label}`),
  student_id: centralId(studentLabel),
  full_name: `Guardian ${label}`,
  email: `${label}@parents.example.com`,
  type: "MOTHER",
  is_primary: false,
  ...overrides,
});

export const findTestStudents = () =>
  prismaClient.student.findMany({
    where: { central_id: { startsWith: TEST_RUN_ID } },
    include: { class: true, grade: true },
    orderBy: { central_id: "asc" },
  });

// A special education teacher for one student. label names the teacher.
export const centralSupport = (studentLabel: string, label = "se-teacher", overrides: Record<string, unknown> = {}) => ({
  student_id: centralId(studentLabel),
  student_email: `${studentLabel}@millennia21.id`,
  role: SupportRole.SPECIAL_ED,
  workforce_member: {
    type: WorkforceMemberType.EMPLOYEE,
    id: centralId(label),
    member_id: centralId(label),
    person_id: centralId(`${label}-person`),
    full_name: `Teacher ${label}`,
    email: `${label}@millennia21.id`,
    employee_id: "01.02.003",
  },
  ...overrides,
});

export const findTestSupports = () =>
  prismaClient.studentSupport.findMany({
    where: { student: { central_id: { startsWith: TEST_RUN_ID } } },
    include: { student: true },
    orderBy: [{ student: { central_id: "asc" } }, { member_central_id: "asc" }],
  });
