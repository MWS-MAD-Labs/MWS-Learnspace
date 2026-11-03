export enum HolidayErrorMessage {
  INVALID_ID = "Invalid holiday id",
  NOT_FOUND = "Holiday not found",
  RANGE_ORDER = "The start date must not be after the end date",
  TOO_LONG = "A holiday can be at most 120 days",
  NO_SCHOOL_DAY = "A holiday must include at least one school day",
  OVERLAPS = "This holiday overlaps another holiday",
  HAS_ATTENDANCE = "Attendance was already recorded on a day in this range",
  CHANGED = "Holidays were changed by someone else. Try again.",
}
