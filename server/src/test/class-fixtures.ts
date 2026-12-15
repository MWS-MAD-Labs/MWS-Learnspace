import { TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { AcademicSyncService } from "../service/academic-sync-service";
import { centralId, centralYear, deleteTestYears } from "./academic-fixtures";
import { FakeCentral } from "./fake-hub";
import { TEST_RUN_ID, testLabel } from "./test-utils";

export const TEST_YEAR = "class-year";

// Classes need their academic year in the database first.
export async function syncTestYear() {
  FakeCentral.academicYears([centralYear(TEST_YEAR)]);
  await AcademicSyncService.syncAcademicYears();
  FakeCentral.resetAcademicYears();
}

export const centralClass = (label: string, overrides: Record<string, unknown> = {}) => ({
  class_id: centralId(label),
  class_name: `Class ${label}`.slice(0, 30),
  grade_id: centralId("grade-1"),
  grade_name: "Grade 1",
  additional_grade_ids: [],
  additional_grade_names: [],
  unit_id: centralId("primary"),
  unit_name: "Primary",
  academic_year_id: centralId(TEST_YEAR),
  academic_year: "2026/2027",
  ...overrides,
});

// Subject names carry the run id so subjects from other runs never match.
export const testSubject = (name: string) => testLabel(name);

export const centralAssignment = (classLabel: string, overrides: Record<string, unknown> = {}) => ({
  class_id: centralId(classLabel),
  role: TeacherRole.SUBJECT_TEACHER,
  subject: testSubject("Math"),
  workforce_member: {
    type: WorkforceMemberType.EMPLOYEE,
    id: centralId("teacher"),
    person_id: centralId("teacher-person"),
    email: `${testLabel("teacher")}@millennia21.id`,
    full_name: "Test Teacher",
  },
  ...overrides,
});

export const memberFor = (email: string, label = "member", personId = centralId(`${label}-person`), jobPosition: string | null = null) => ({
  type: WorkforceMemberType.EMPLOYEE,
  id: centralId(label),
  person_id: personId,
  email,
  full_name: "Test Teacher",
  job_position: jobPosition,
});

const ownCentralId = { central_id: { startsWith: TEST_RUN_ID } };

export const findTestUnits = () => prismaClient.unit.findMany({ where: ownCentralId, orderBy: { central_id: "asc" } });

export const findTestGrades = () =>
  prismaClient.grade.findMany({ where: ownCentralId, include: { unit: true }, orderBy: { central_id: "asc" } });

export const findTestClasses = () =>
  prismaClient.class.findMany({
    where: ownCentralId,
    include: { grade: true, additional_grades: { include: { grade: true } } },
    orderBy: { central_id: "asc" },
  });

export const findTestSubjects = () =>
  prismaClient.subject.findMany({ where: { name_key: { startsWith: TEST_RUN_ID } }, orderBy: { name_key: "asc" } });

export const findTestAssignments = () =>
  prismaClient.teachingAssignment.findMany({
    where: { class: ownCentralId },
    include: { class: true, subject: true },
    orderBy: [{ class: { central_id: "asc" } }, { member_central_id: "asc" }],
  });

// Children first, because grades, subjects and years are restricted while referenced.
// Holidays belong to the user who made them, so they go before the users do. Only the ones a test named with its run id.
export const deleteTestHolidays = () => prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });

// Observations hold users and students, so they go first. Only the instruments named with this run id.
export async function deleteTestObservationData() {
  await prismaClient.fedcObservation.deleteMany({ where: { assignment: { student: ownCentralId } } });
  await prismaClient.observationAssignment.deleteMany({ where: { student: ownCentralId } });
  await prismaClient.observationDefinition.deleteMany({ where: { key: { startsWith: TEST_RUN_ID } } });
}

// MTSS cases hold users and students, so they go first, and the strategies of this run (named with its id) with them.
export async function deleteTestMtssData() {
  await prismaClient.mtssIntervention.deleteMany({ where: { student: ownCentralId } });
  await prismaClient.mtssCase.deleteMany({ where: { student: ownCentralId } });
  await prismaClient.mtssStrategy.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
}

// School hours belong to a unit and to the user who made them, so they go before both. Only the units of this run.
export const deleteTestSchoolHours = () => prismaClient.schoolHour.deleteMany({ where: { unit: ownCentralId } });

export async function deleteTestClassData() {
  await prismaClient.pcRoom.deleteMany({ where: ownCentralId });
  // The reports first: their photos hold the events of the narratives they are in the Gallery of.
  await prismaClient.classReport.deleteMany({ where: { class: ownCentralId } });
  await prismaClient.classNarrative.deleteMany({ where: { class: ownCentralId } });
  await prismaClient.attendanceRecord.deleteMany({ where: { class: ownCentralId } });
  await prismaClient.guardian.deleteMany({ where: { student: ownCentralId } });
  await prismaClient.student.deleteMany({ where: ownCentralId });
  await prismaClient.teachingAssignment.deleteMany({ where: { class: ownCentralId } });
  await prismaClient.class.deleteMany({ where: ownCentralId });
  await prismaClient.grade.deleteMany({ where: ownCentralId });
  await prismaClient.unit.deleteMany({ where: ownCentralId });
  await prismaClient.subject.deleteMany({ where: { name_key: { startsWith: TEST_RUN_ID } } });
}

export async function deleteAllTestData() {
  await deleteTestMtssData();
  await deleteTestObservationData();
  await deleteTestHolidays();
  await deleteTestSchoolHours();
  await deleteTestClassData();
  await deleteTestYears();
}
