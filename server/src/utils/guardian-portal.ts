import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { PortalDay } from "../generated/prisma/client";
import { parseIsoDate, todayIn } from "./date";

export type PortalRule = { is_open: boolean; open_minute: number; close_minute: number; days: PortalDay[] };

const WEEK: PortalDay[] = [PortalDay.SUNDAY, PortalDay.MONDAY, PortalDay.TUESDAY, PortalDay.WEDNESDAY, PortalDay.THURSDAY, PortalDay.FRIDAY, PortalDay.SATURDAY];
const MINUTES_PER_HOUR = 60;
const DAY_NAME: Record<PortalDay, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
  SUNDAY: "Sunday",
};

// The weekday and the minute of the day at school, at a given moment.
export function schoolClock(now: Date): { day: PortalDay; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)!.value);
  return { day: WEEK[parseIsoDate(todayIn(SCHOOL_TIME_ZONE, now)).getUTCDay()]!, minute: part("hour") * MINUTES_PER_HOUR + part("minute") };
}

// Open on a day it names, from the opening minute to the end of the closing minute.
export function portalIsOpen(rule: PortalRule, now: Date): boolean {
  if (!rule.is_open) return false;
  const { day, minute } = schoolClock(now);
  return rule.days.includes(day) && minute >= rule.open_minute && minute <= rule.close_minute;
}

export const formatMinute = (minute: number) => `${String(Math.floor(minute / MINUTES_PER_HOUR)).padStart(2, "0")}:${String(minute % MINUTES_PER_HOUR).padStart(2, "0")}`;

// "Monday to Saturday", or "Monday, Wednesday and Friday" when the days are not one run.
export function describeDays(days: PortalDay[]): string {
  const order = [PortalDay.MONDAY, PortalDay.TUESDAY, PortalDay.WEDNESDAY, PortalDay.THURSDAY, PortalDay.FRIDAY, PortalDay.SATURDAY, PortalDay.SUNDAY];
  const picked = order.filter((day) => days.includes(day));
  if (picked.length === order.length) return "every day";
  const first = order.indexOf(picked[0]!);
  const run = picked.length > 2 && picked.every((day, index) => order.indexOf(day) === first + index);
  if (run) return `${DAY_NAME[picked[0]!]} to ${DAY_NAME[picked[picked.length - 1]!]}`;
  const names = picked.map((day) => DAY_NAME[day]);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// "Monday to Saturday, 06:00 to 21:00".
export const describeSchedule = (rule: PortalRule) => `${describeDays(rule.days)}, ${formatMinute(rule.open_minute)} to ${formatMinute(rule.close_minute)}`;
