import { prismaClient } from "../lib/prisma";
import { TEST_RUN_ID } from "./test-utils";

// Every Central id a test sends starts with the run id, so cleanup and
// assertions never touch other rows in the database.
export const centralId = (label: string) => `${TEST_RUN_ID}-${label}`;

export const centralSemester = (label: string, position: number, overrides: Record<string, unknown> = {}) => ({
  semester_id: centralId(label),
  name: `Semester ${position}`,
  position,
  start_date: position === 1 ? "2026-07-13" : "2027-01-04",
  end_date: position === 1 ? "2026-12-18" : "2027-06-25",
  half_end_date: position === 1 ? "2026-09-30" : "2027-03-31",
  ...overrides,
});

export const centralYear = (label: string, overrides: Record<string, unknown> = {}) => ({
  academic_year_id: centralId(label),
  academic_year: "2026/2027",
  start_date: "2026-07-13",
  end_date: "2027-06-25",
  semesters: [centralSemester(`${label}-s1`, 1), centralSemester(`${label}-s2`, 2)],
  ...overrides,
});

export const findTestYears = () =>
  prismaClient.academicYear.findMany({
    where: { central_id: { startsWith: TEST_RUN_ID } },
    include: { semesters: { orderBy: { position: "asc" } } },
    orderBy: { central_id: "asc" },
  });

export const deleteTestYears = (run = TEST_RUN_ID) =>
  prismaClient.academicYear.deleteMany({ where: { central_id: { startsWith: run } } });
