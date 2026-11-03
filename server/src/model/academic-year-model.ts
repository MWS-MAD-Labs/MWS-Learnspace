import type { AcademicYear, Semester } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";

export type SemesterResponse = {
  id: string;
  name: string;
  position: number;
  start_date: string;
  end_date: string;
  half_end_date: string | null;
};

export type AcademicYearResponse = {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  semesters: SemesterResponse[];
};

export function toAcademicYearResponse(year: AcademicYear & { semesters: Semester[] }): AcademicYearResponse {
  return {
    id: year.id,
    name: year.name,
    start_date: formatIsoDate(year.start_date),
    end_date: year.end_date ? formatIsoDate(year.end_date) : null,
    is_active: year.is_active,
    semesters: year.semesters.map((semester) => ({
      id: semester.id,
      name: semester.name,
      position: semester.position,
      start_date: formatIsoDate(semester.start_date),
      end_date: formatIsoDate(semester.end_date),
      half_end_date: semester.half_end_date ? formatIsoDate(semester.half_end_date) : null,
    })),
  };
}
