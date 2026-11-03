import { AttendanceProgressTone } from "#lib/constants/attendance.ts";
import { AttendanceText, attendanceProgressCopy } from "#lib/constants/copy.ts";

export type AttendanceProgress = { title: AttendanceText; message: string; tone: AttendanceProgressTone };

export type ProgressCounts = {
  total: number;
  submitted: number;
  // Unsubmitted rows this user may still record.
  editable: number;
  // Rows with a status picked but not submitted yet.
  ready: number;
};

// The compact notice above the table: how far the day is from fully submitted.
export function attendanceProgress({ total, submitted, editable, ready }: ProgressCounts): AttendanceProgress | null {
  if (total === 0) return null;
  const unsubmitted = total - submitted;
  if (unsubmitted === 0) {
    return { title: AttendanceText.PROGRESS_COMPLETE, message: attendanceProgressCopy.complete(total), tone: AttendanceProgressTone.SUCCESS };
  }
  if (editable === 0) {
    return {
      title: AttendanceText.PROGRESS_INCOMPLETE,
      message: attendanceProgressCopy.incomplete(submitted, total, unsubmitted),
      tone: AttendanceProgressTone.DANGER,
    };
  }
  if (submitted === 0) {
    return {
      title: AttendanceText.PROGRESS_NOT_STARTED,
      message: attendanceProgressCopy.notStarted(unsubmitted, ready),
      tone: AttendanceProgressTone.WARNING,
    };
  }
  return {
    title: AttendanceText.PROGRESS_IN_PROGRESS,
    message: attendanceProgressCopy.inProgress(submitted, total, unsubmitted, editable),
    tone: AttendanceProgressTone.INFO,
  };
}
