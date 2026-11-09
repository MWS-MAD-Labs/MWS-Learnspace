// Dates without time ("YYYY-MM-DD") are stored as UTC midnight.
export const parseIsoDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

export const formatIsoDate = (value: Date) => value.toISOString().slice(0, 10);

// Today's calendar date ("YYYY-MM-DD") in the given time zone; en-CA prints ISO order.
export const todayIn = (timeZone: string, now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

const SATURDAY = 6;
const SUNDAY = 0;

export const isWeekday = (isoDate: string) => {
  const day = parseIsoDate(isoDate).getUTCDay();
  return day !== SATURDAY && day !== SUNDAY;
};

const MS_PER_DAY = 86_400_000;

export const addDays = (isoDate: string, days: number) => formatIsoDate(new Date(parseIsoDate(isoDate).getTime() + days * 86_400_000));

// The Monday of the week a date falls in.
export const mondayOf = (isoDate: string) => addDays(isoDate, -((parseIsoDate(isoDate).getUTCDay() + 6) % 7));

export const daysBetween = (from: string, to: string) => Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / MS_PER_DAY);

export function addCalendarMonthsClamped(isoDate: string, months: number): string {
  const date = parseIsoDate(isoDate);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return formatIsoDate(new Date(Date.UTC(year, month, Math.min(day, lastDay))));
}

export const isWithinCalendarMonths = (from: string, to: string, months: number) => to <= addCalendarMonthsClamped(from, months);

// Every Monday to Friday from "from" to "to", both included, leaving out the days of any holiday given.
export function schoolDaysBetween(from: string, to: string, holidays: readonly { start_date: string; end_date: string }[] = []): string[] {
  const days: string[] = [];
  for (let time = parseIsoDate(from).getTime(); time <= parseIsoDate(to).getTime(); time += MS_PER_DAY) {
    const date = formatIsoDate(new Date(time));
    if (isWeekday(date) && !holidays.some((holiday) => holiday.start_date <= date && date <= holiday.end_date)) days.push(date);
  }
  return days;
}

// The Monday of the week a date is in. Weeks run Monday to Sunday.
export const weekStartOf = (isoDate: string) => addDays(isoDate, -((parseIsoDate(isoDate).getUTCDay() + 6) % 7));
