import { LIMITS } from "#lib/constants/limits.ts";
import type { IepWeekPhoto } from "#lib/validation/iep.ts";

type Person = { id: string; full_name: string; locked: boolean };

// The students that can still take a photo: the week of a student that was sent is closed.
export const openStudents = (students: readonly Person[]): Person[] => students.filter((student) => !student.locked);

// How many photos each student has.
export function photoCounts(photos: readonly IepWeekPhoto[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const photo of photos) for (const entry of photo.students) counts.set(entry.student_id, (counts.get(entry.student_id) ?? 0) + 1);
  return counts;
}

// The students of the week with no photo yet: each needs one before the week can be sent.
export const withoutPhoto = (students: readonly Person[], photos: readonly IepWeekPhoto[]): Person[] => {
  const counts = photoCounts(photos);
  return students.filter((student) => !counts.has(student.id));
};

// The students who cannot take another photo.
export const fullStudents = (students: readonly Person[], photos: readonly IepWeekPhoto[]): Person[] => {
  const counts = photoCounts(photos);
  return students.filter((student) => (counts.get(student.id) ?? 0) >= LIMITS.IEP_ATTACHMENTS_MAX);
};

export const studentIdsOf = (photo: IepWeekPhoto): string[] => photo.students.map((entry) => entry.student_id);
