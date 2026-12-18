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

const ofRun = (run: string) => ({ central_id: { startsWith: run } });
const ownCentralId = ofRun(TEST_RUN_ID);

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
export const deleteTestHolidays = (run = TEST_RUN_ID) => prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: run } } });

// Observations hold users and students, so they go first. Only the instruments named with this run id.
export async function deleteTestObservationData(run = TEST_RUN_ID) {
  await prismaClient.fedcObservation.deleteMany({ where: { assignment: { student: ofRun(run) } } });
  await prismaClient.observationAssignment.deleteMany({ where: { student: ofRun(run) } });
  await prismaClient.observationDefinition.deleteMany({ where: { key: { startsWith: run } } });
}

// MTSS cases hold users and students, so they go first, and the strategies of this run (named with its id) with them.
export async function deleteTestMtssData(run = TEST_RUN_ID) {
  await prismaClient.mtssIntervention.deleteMany({ where: { student: ofRun(run) } });
  await prismaClient.mtssCase.deleteMany({ where: { student: ofRun(run) } });
  await prismaClient.mtssStrategy.deleteMany({ where: { name: { startsWith: run } } });
}

// School hours belong to a unit and to the user who made them, so they go before both. Only the units of this run.
export const deleteTestSchoolHours = (run = TEST_RUN_ID) => prismaClient.schoolHour.deleteMany({ where: { unit: ofRun(run) } });

export async function deleteTestClassData(run = TEST_RUN_ID) {
  await prismaClient.pcRoom.deleteMany({ where: ofRun(run) });
  // The reports first: their photos hold the events of the narratives they are in the Gallery of.
  await prismaClient.classReport.deleteMany({ where: { class: ofRun(run) } });
  await prismaClient.classNarrative.deleteMany({ where: { class: ofRun(run) } });
  await prismaClient.attendanceRecord.deleteMany({ where: { class: ofRun(run) } });
  await prismaClient.guardian.deleteMany({ where: { student: ofRun(run) } });
  await prismaClient.student.deleteMany({ where: ofRun(run) });
  await prismaClient.teachingAssignment.deleteMany({ where: { class: ofRun(run) } });
  await prismaClient.class.deleteMany({ where: ofRun(run) });
  // The subjects of the report sections of the grades of this run carry no run id.
  await prismaClient.subject.deleteMany({ where: { own: true, report_section: { grade: ofRun(run) } } });
  await prismaClient.grade.deleteMany({ where: ofRun(run) });
  await prismaClient.unit.deleteMany({ where: ofRun(run) });
  await prismaClient.subject.deleteMany({ where: { name_key: { startsWith: run } } });
}

// The data of an earlier run that stopped before it cleaned up: a run id starts with the time it began, and one older than an hour is not running.
const STALE_RUN_MS = 60 * 60 * 1000;
const runOf = (centralId: string | null) => /^(t[0-9a-z]{8})[0-9a-z]{4}-/.exec(centralId ?? "");

export async function deleteStaleTestRuns() {
  if (!/test/.test(new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname)) return;
  const ids = [...(await prismaClient.academicYear.findMany({ select: { central_id: true } })), ...(await prismaClient.class.findMany({ select: { central_id: true } })), ...(await prismaClient.unit.findMany({ select: { central_id: true } }))];
  const runs = new Set<string>();
  for (const row of ids) {
    const match = runOf(row.central_id);
    if (match && Date.now() - parseInt(match[1]!.slice(1), 36) > STALE_RUN_MS) runs.add(row.central_id!.slice(0, match[0].length - 1));
  }
  for (const run of runs) {
    // What an IEP test kept of its students goes first, as it holds the students and the year. A run that cannot be cleared is left for a person to look at.
    const students = { student: ofRun(run) };
    try {
      await prismaClient.iepProgram.deleteMany({ where: students });
      await prismaClient.iepReportPublication.deleteMany({ where: { report: students } });
      await prismaClient.iepReport.deleteMany({ where: students });
      await prismaClient.iepWeeklyEvidence.deleteMany({ where: students });
      await prismaClient.iepPlan.deleteMany({ where: { OR: [students, { academic_year: ofRun(run) }] } });
      await deleteStaleRun(run);
    } catch {
      continue;
    }
  }
}

async function deleteStaleRun(run: string) {
  await deleteTestMtssData(run);
  await deleteTestObservationData(run);
  await deleteTestHolidays(run);
  await deleteTestSchoolHours(run);
  await deleteTestClassData(run);
  await deleteTestYears(run);
}

export async function deleteAllTestData() {
  await deleteStaleTestRuns();
  await deleteTestMtssData();
  await deleteTestObservationData();
  await deleteTestHolidays();
  await deleteTestSchoolHours();
  await deleteTestClassData();
  await deleteTestYears();
}
