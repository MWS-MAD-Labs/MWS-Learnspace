// Why a student is on the list of the Overview of a class that needs a look.
export enum AttentionKind {
  LOW_LEVEL = "LOW_LEVEL",
  ABSENCE = "ABSENCE",
  MTSS = "MTSS",
}

// The first rules: a student is on the list for absences with this many unexcused ones in this many days, and for the levels by the rule of the monthly report
// (ATTENTION_MIN_SUBJECTS subjects at the first level). Changed here when the school has its own.
export const ATTENDANCE_ATTENTION_DAYS = 3;
export const ATTENDANCE_ATTENTION_WINDOW_DAYS = 30;
