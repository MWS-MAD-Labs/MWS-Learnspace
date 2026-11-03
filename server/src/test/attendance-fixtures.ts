import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AcademicSyncService } from "../service/academic-sync-service";
import { formatIsoDate, isWeekday, parseIsoDate, todayIn } from "../utils/date";
import { centralYear } from "./academic-fixtures";
import { TEST_YEAR } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";

const MS_PER_DAY = 86_400_000;
const YEAR_HALF_SPAN_DAYS = 120;

export const today = () => todayIn(SCHOOL_TIME_ZONE);
export const addDays = (isoDate: string, days: number) => formatIsoDate(new Date(parseIsoDate(isoDate).getTime() + days * MS_PER_DAY));

// Walks from a date in one direction until the test finds the day it needs.
function walk(from: string, step: number, wanted: (date: string) => boolean) {
  let date = from;
  while (!wanted(date)) date = addDays(date, step);
  return date;
}

export const lastSchoolDay = () => walk(today(), -1, isWeekday);
export const previousSchoolDay = () => walk(addDays(lastSchoolDay(), -1), -1, isWeekday);
export const nextSchoolDay = () => walk(addDays(today(), 1), 1, isWeekday);
export const pastWeekend = () => walk(addDays(today(), -1), -1, (date) => !isWeekday(date));
export const beforeYear = () => walk(addDays(today(), -(YEAR_HALF_SPAN_DAYS + 10)), -1, isWeekday);

// An active year around today, so tests keep working whatever the date.
export async function syncYearAroundToday() {
  FakeCentral.academicYears([
    centralYear(TEST_YEAR, {
      start_date: addDays(today(), -YEAR_HALF_SPAN_DAYS),
      end_date: addDays(today(), YEAR_HALF_SPAN_DAYS),
      semesters: [],
    }),
  ]);
  await AcademicSyncService.syncAcademicYears();
  FakeCentral.resetAcademicYears();
}
