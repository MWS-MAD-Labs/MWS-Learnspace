import { PhotosTodoText } from "#lib/constants/class-report.ts";
import type { ReportOverview } from "#lib/validation/class-report.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";

// One kind of photo of a class and who still has none: the card says how many have it and lists the others.
export type PhotoTodo = { key: string; label: string; have: number; total: number; missing: { id: string; name: string }[] };

const todo = (key: string, label: string, students: readonly { id: string; full_name: string }[], has: (id: string) => boolean): PhotoTodo => {
  const missing = students.filter((student) => !has(student.id)).map((student) => ({ id: student.id, name: student.full_name }));
  return { key, label, have: students.length - missing.length, total: students.length, missing };
};

// The homeroom teacher adds the photos of the highlights; nobody else is asked for one.
export function monthlyPhotosTodo(overview: ReportOverview): PhotoTodo[] {
  if (!overview.can_add_photos || overview.students.length === 0) return [];
  const photos = new Map(overview.students.map((student) => [student.id, student.photos]));
  return [todo("highlights", PhotosTodoText.HIGHLIGHTS, overview.students, (id) => (photos.get(id) ?? 0) > 0)];
}

// The homeroom teacher adds the formal and the signature photo and the Galleries of the events; the teacher of an activity adds its Gallery, so each is asked only for their own.
export function periodPhotosTodo(overview: MidOverview, mine: ReadonlySet<string>): PhotoTodo[] {
  const photos = new Map(overview.students.map((student) => [student.id, student.photos]));
  const rows: PhotoTodo[] = [];
  if (overview.can_add_photos) {
    rows.push(todo("formal", PhotosTodoText.FORMAL, overview.students, (id) => photos.get(id)?.formal ?? false));
    rows.push(todo("signature", PhotosTodoText.SIGNATURE, overview.students, (id) => photos.get(id)?.signature ?? false));
    // The Gallery of each event of Excellence is the homeroom teacher's too.
    for (const event of overview.events) rows.push(todo(`event-${event.id}`, `${event.title} ${PhotosTodoText.GALLERY}`, overview.students, (id) => (photos.get(id)?.gallery[event.id] ?? 0) > 0));
  }
  for (const activity of overview.activities.filter((item) => mine.has(item.id))) {
    rows.push(todo(`gallery-${activity.id}`, `${activity.name} ${PhotosTodoText.GALLERY}`, overview.students, (id) => (photos.get(id)?.gallery[activity.id] ?? 0) > 0));
  }
  return rows.filter((row) => row.total > 0);
}

export const photosLeft = (rows: readonly PhotoTodo[]): number => rows.reduce((sum, row) => sum + row.missing.length, 0);
