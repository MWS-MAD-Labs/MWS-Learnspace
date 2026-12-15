import { type ReportScale, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";

// The names of the levels of the scale of a subject, lowest first: those the server sent, else the default ones of the scale (a copy kept before a unit
// could name them). None for an activity without a scale.
export const levelNamesOf = (row: { scale: ReportScale | null; level_names?: readonly string[] | null }): readonly string[] => row.level_names ?? (row.scale ? SCALE_LEVEL_NAMES[row.scale] : []);

// The levels 1 to n of a scale of n names.
export const levelNumbers = (names: readonly string[]) => names.map((_, index) => index + 1);
