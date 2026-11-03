import { z } from "zod";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const INVALID_DATE_FORMAT = "Date must be YYYY-MM-DD";

const isRealDate = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

// A calendar date without time, such as "2026-10-30". Stops at the first failed check,
// so a bad date gives one message instead of several.
export const isoDate = (message: string = INVALID_DATE_FORMAT) =>
  z.string().regex(ISO_DATE_PATTERN, { error: message, abort: true }).refine(isRealDate, { error: message, abort: true });
