import type { SchoolHour, Unit } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";

export type SchoolHourResponse = {
  id: string;
  name: string;
  unit: { id: string; name: string };
  start_time: string;
  end_time: string;
  days: SchoolHour["days"];
  start_date: string | null;
  end_date: string | null;
};

export const SCHOOL_HOUR_INCLUDE = { unit: { select: { id: true, name: true } } } as const;

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const toSchoolHourResponse = (row: SchoolHour & { unit: Pick<Unit, "id" | "name"> }): SchoolHourResponse => ({
  id: row.id,
  name: row.name,
  unit: row.unit,
  start_time: clock(row.start_minute),
  end_time: clock(row.end_minute),
  days: row.days,
  start_date: row.start_date ? formatIsoDate(row.start_date) : null,
  end_date: row.end_date ? formatIsoDate(row.end_date) : null,
});
